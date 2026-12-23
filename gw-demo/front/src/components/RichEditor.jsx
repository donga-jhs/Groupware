import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import { useEffect } from "react";

/**
 * 본문 편집기. TipTap (MIT).
 *
 * 전에는 브라우저 contenteditable 을 그대로 썼다. 표를 넣고 지우는 동작이
 * 브라우저마다 달라서 결재 본문에 쓰기 어렵다. TipTap 은 문서 구조를 직접 들고 있어
 * 어느 브라우저에서나 같은 HTML 이 나온다.
 */
export default function RichEditor({ value, onChange, minHeight, variant }) {
  const editor = useEditor({
    extensions: [
      StarterKit,
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      Underline,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TableCell,
    ],
    content: value || "<p></p>",
    onUpdate: ({ editor }) => onChange && onChange(editor.getHTML()),
  });

  useEffect(() => {
    if (editor && value !== undefined && value !== editor.getHTML()) {
      editor.commands.setContent(value || "<p></p>", false);
    }
    // 바깥에서 글을 통째로 갈아 끼울 때만 (새 글쓰기 등)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value === "" || value === "<p></p>"]);

  if (!editor) {
    return <div className="ed" style={{ minHeight: minHeight || 190 }} />;
  }

  const B = ({ cmd, on, children, title }) => (
    <button type="button" title={title} className={on ? "on" : ""} onClick={cmd}>
      {children}
    </button>
  );

  return (
    <div className={variant === "document" ? "approval-rich-editor" : undefined}>
      <div className="edbar">
        <B cmd={() => editor.chain().focus().toggleBold().run()} on={editor.isActive("bold")} title="굵게">
          <b>B</b>
        </B>
        <B cmd={() => editor.chain().focus().toggleItalic().run()} on={editor.isActive("italic")} title="기울임">
          <i>I</i>
        </B>
        <B cmd={() => editor.chain().focus().toggleStrike().run()} on={editor.isActive("strike")} title="취소선">
          <s>S</s>
        </B>
        <B
          cmd={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          on={editor.isActive("heading", { level: 3 })}
          title="제목"
        >
          제목
        </B>
        <B cmd={() => editor.chain().focus().toggleBulletList().run()} on={editor.isActive("bulletList")}>
          목록
        </B>
        <B cmd={() => editor.chain().focus().toggleOrderedList().run()} on={editor.isActive("orderedList")}>
          번호
        </B>
        <B cmd={() => editor.chain().focus().toggleBlockquote().run()} on={editor.isActive("blockquote")}>
          인용
        </B>
        <B
          cmd={() =>
            editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
          }
          title="표 넣기"
        >
          표
        </B>
        <B cmd={() => editor.chain().focus().addRowAfter().run()} title="줄 추가">
          +줄
        </B>
        <B cmd={() => editor.chain().focus().addColumnAfter().run()} title="칸 추가">
          +칸
        </B>
        <B cmd={() => editor.chain().focus().deleteTable().run()} title="표 지우기">
          표 지우기
        </B>
        <B cmd={() => editor.chain().focus().unsetAllMarks().clearNodes().run()} title="서식 지우기">
          서식 지우기
        </B>
        {variant === "document" && <>
          <B cmd={() => editor.chain().focus().toggleUnderline().run()} on={editor.isActive("underline")} title="밑줄"><u>U</u></B>
          {[["left", "왼쪽"], ["center", "가운데"], ["right", "오른쪽"]].map(([align, label]) =>
            <B key={align} cmd={() => editor.chain().focus().setTextAlign(align).run()} on={editor.isActive({ textAlign: align })}
              title={label + " 정렬"}>{label}</B>)}
          <B cmd={() => editor.chain().focus().setHorizontalRule().run()} title="가로선">―</B>
          <B cmd={() => editor.chain().focus().undo().run()} title="실행 취소">↶</B>
          <B cmd={() => editor.chain().focus().redo().run()} title="다시 실행">↷</B>
        </>}
      </div>
      <div className="ed" style={{ minHeight: minHeight || 190 }}>
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
