#!/usr/bin/env bash
# 사주 라이브러리를 실제로 돌려 본다
cd /opt/gw/saju || exit 1

echo "════ 1. 도구가 받는 값 (스키마) ════"
node -e "
import('./dist/core/tool-definitions.js').then(m => {
  const list = m.toolDefinitions || m.default || Object.values(m)[0];
  for (const t of (Array.isArray(list) ? list : [])) {
    const props = Object.keys(t.inputSchema?.properties ?? {});
    console.log('   %s', t.name);
    console.log('     받는 값 : %s', props.join(', '));
    console.log('     필수    : %s', (t.inputSchema?.required ?? []).join(', '));
  }
}).catch(e => console.log('   읽기 실패:', e.message));
" 2>&1 | head -40

echo
echo "════ 2. 오늘 운세 돌려 보기 (1990-03-15 09:00 남) ════"
node dist/cli.js get_daily_fortune '{"birthDate":"1990-03-15","birthTime":"09:00","gender":"male","calendar":"solar","targetDate":"2026-12-01"}' 2>&1 | head -40

echo
echo "════ 3. 사주팔자 ════"
node dist/cli.js analyze_saju '{"birthDate":"1990-03-15","birthTime":"09:00","gender":"male","calendar":"solar"}' 2>&1 | head -30
