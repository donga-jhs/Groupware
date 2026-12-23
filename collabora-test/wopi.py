#!/usr/bin/env python3
"""
Collabora Online 을 붙여보기 위한 최소 WOPI 호스트.

Collabora 는 파일을 직접 읽지 않는다. 호스트(우리 시스템)에게
"그 파일 정보 줘 / 내용 줘 / 저장해줘" 라고 물어본다. 그 규약이 WOPI 다.
실제 그룹웨어에서도 이 세 개를 구현하면 된다.

  GET  /wopi/files/<id>            → 파일 정보 (CheckFileInfo)
  GET  /wopi/files/<id>/contents   → 파일 내용 (GetFile)
  POST /wopi/files/<id>/contents   → 저장 (PutFile)
"""
import json
import os
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DOCS_DIR = "/opt/wopi/docs"
# 컨테이너에서 이 서버를 부를 때 쓰는 주소 (docker 브리지 게이트웨이)
HOST_FOR_COLLABORA = os.environ.get("WOPI_HOST", "172.17.0.1:8080")
COLLABORA = os.environ.get("COLLABORA", "http://localhost:9980")


def editor_url():
    """
    Collabora 는 /hosting/discovery 로 '편집기를 어느 주소에서 불러라' 를 알려준다.
    주소 안의 해시는 버전마다 바뀌므로 코드에 박지 않고 읽어서 쓴다.
    실제 그룹웨어에서도 이걸 한 번 읽어 캐시해 두면 된다.
    """
    import re
    import urllib.request
    try:
        with urllib.request.urlopen(COLLABORA + "/hosting/discovery", timeout=10) as r:
            xml = r.read().decode("utf-8", "replace")
        m = re.search(r'urlsrc="[^"]*?/browser/([0-9a-f]+)/', xml)
        if m:
            return "%s/browser/%s/cool.html" % (COLLABORA, m.group(1))
    except Exception as e:
        sys.stderr.write("[wopi] discovery 실패: %s\n" % e)
    return COLLABORA + "/browser/dist/cool.html"


EDITOR = None


def docs():
    if not os.path.isdir(DOCS_DIR):
        return []
    return sorted(f for f in os.listdir(DOCS_DIR) if not f.startswith("."))


def path_of(file_id):
    name = urllib.parse.unquote(file_id)
    full = os.path.join(DOCS_DIR, os.path.basename(name))
    return full if os.path.isfile(full) else None


INDEX = """<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Collabora Online 확인</title>
<style>
 body{{margin:0;font-family:"Malgun Gothic",system-ui,sans-serif;background:#f4f6f9}}
 header{{background:#1b4ea8;color:#fff;padding:12px 3vw}}
 header h1{{margin:0;font-size:17px}}
 header p{{margin:3px 0 0;font-size:12.5px;opacity:.85}}
 main{{padding:14px 3vw 24px}}
 .files{{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}}
 .files a{{background:#fff;border:1px solid #dfe3ea;border-radius:6px;
          padding:8px 14px;text-decoration:none;color:#222;font-size:13.5px}}
 .files a:hover{{background:#eef2f8}}
 .files a.on{{background:#1b4ea8;border-color:#1b4ea8;color:#fff}}
 iframe{{width:100%;height:78vh;border:1px solid #dfe3ea;border-radius:8px;background:#fff}}
 .empty{{background:#fff;border:1px solid #dfe3ea;border-radius:8px;padding:30px;color:#6d7682}}
</style></head><body>
<header>
  <h1>Collabora Online — 브라우저에서 Word · Excel 열기</h1>
  <p>파일은 우리 서버에 있고, Collabora 는 WOPI 로 받아다 화면만 그린다</p>
</header>
<main>
  <div class="files">{links}</div>
  {viewer}
</main>
</body></html>"""


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        sys.stderr.write("[wopi] " + (fmt % args) + "\n")

    def send_json(self, obj):
        body = json.dumps(obj).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_html(self, html):
        body = html.encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        parts = [p for p in parsed.path.split("/") if p]

        if parsed.path == "/" or parsed.path == "/index.html":
            return self.index(parsed)

        # /wopi/files/<id>/contents
        if len(parts) == 4 and parts[0] == "wopi" and parts[3] == "contents":
            full = path_of(parts[2])
            if not full:
                self.send_error(404)
                return
            data = open(full, "rb").read()
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        # /wopi/files/<id>
        if len(parts) == 3 and parts[0] == "wopi":
            full = path_of(parts[2])
            if not full:
                self.send_error(404)
                return
            st = os.stat(full)
            return self.send_json({
                "BaseFileName": os.path.basename(full),
                "Size": st.st_size,
                "Version": str(int(st.st_mtime)),
                "OwnerId": "donga",
                "UserId": "tester",
                "UserFriendlyName": "확인용 사용자",
                "UserCanWrite": True,
                "UserCanNotWriteRelative": True,
                "SupportsUpdate": True,
                "SupportsLocks": False,
            })

        self.send_error(404)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        parts = [p for p in parsed.path.split("/") if p]
        if len(parts) == 4 and parts[0] == "wopi" and parts[3] == "contents":
            full = path_of(parts[2])
            if not full:
                self.send_error(404)
                return
            n = int(self.headers.get("Content-Length", "0"))
            data = self.rfile.read(n)
            with open(full, "wb") as f:
                f.write(data)
            self.log_message("저장됨 %s (%d bytes)", os.path.basename(full), len(data))
            return self.send_json({"Status": "Ok"})
        self.send_error(404)

    def index(self, parsed):
        q = urllib.parse.parse_qs(parsed.query)
        picked = q.get("f", [None])[0]
        names = docs()
        if not names:
            return self.send_html(INDEX.format(
                links="", viewer='<div class="empty">/opt/wopi/docs 에 파일이 없습니다.</div>'))

        links = "".join(
            '<a class="{on}" href="/?f={q}">{n}</a>'.format(
                on="on" if n == picked else "", q=urllib.parse.quote(n), n=n)
            for n in names)

        if not picked:
            viewer = '<div class="empty">위에서 파일을 고르세요.</div>'
        else:
            wopi_src = "http://{h}/wopi/files/{f}".format(
                h=HOST_FOR_COLLABORA, f=urllib.parse.quote(picked))
            url = "{e}?WOPISrc={s}&lang=ko".format(
                e=EDITOR, s=urllib.parse.quote(wopi_src, safe=""))
            viewer = '<iframe src="{u}" allow="clipboard-read; clipboard-write"></iframe>'.format(u=url)

        self.send_html(INDEX.format(links=links, viewer=viewer))


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    EDITOR = editor_url()
    print("WOPI host on :%d   docs=%s" % (port, DOCS_DIR))
    print("editor = %s" % EDITOR)
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
