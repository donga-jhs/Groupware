import { createPortal } from 'react-dom';
import { useState } from "react";
import AiCompare from "./AiCompare";

/** 메인 오른쪽 아래 「G」 단추. 누르면 AI 작성 창이 열린다. */
export default function DraftAssistant() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" title="AI 작성" aria-label="AI 작성"
        onClick={() => setOpen(true)}>G</button>
      {open && createPortal(<AiCompare onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}
