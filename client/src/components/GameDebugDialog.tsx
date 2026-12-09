import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Bug } from "lucide-react";
import type { GameDebugLog } from "../gameDebug";

type GameDebugButtonProps = {
  gameTitle: string;
  log: GameDebugLog;
};

async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) throw new Error("copy failed");
}

function GameDebugWindow({ gameTitle, log, onClose }: GameDebugButtonProps & { onClose: () => void }) {
  const titleID = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const contents = useSyncExternalStore(log.subscribe, log.getSnapshot, log.getSnapshot);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusFrame = window.requestAnimationFrame(() => closeButtonRef.current?.focus());

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)");
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [onClose]);

  async function handleCopy() {
    try {
      await copyText(contents || "Журнал пуст");
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
  }

  return createPortal(
    <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div aria-labelledby={titleID} aria-modal="true" className="dialog-card game-debug-dialog" ref={dialogRef} role="dialog">
        <p className="eyebrow">Диагностика игры</p>
        <h2 id={titleID}>{gameTitle}</h2>
        <p className="game-debug-hint">Журнал собирается постоянно и сохраняется в этой вкладке после перезагрузки.</p>
        <pre aria-label="Журнал отладки игры" className="game-debug-log">{contents || "Журнал пуст"}</pre>
        <div className="dialog-actions game-debug-actions">
          <button className="button secondary" onClick={log.clear} type="button">Очистить</button>
          <button className="button secondary" onClick={() => void handleCopy()} type="button">
            {copyStatus === "copied" ? "Скопировано" : copyStatus === "error" ? "Не скопировано" : "Копировать"}
          </button>
          <button className="button primary" onClick={onClose} ref={closeButtonRef} type="button">Закрыть</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function GameDebugButton({ gameTitle, log }: GameDebugButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button aria-label="Отладка" className="button secondary game-debug-button" onClick={() => setOpen(true)} title="Отладка" type="button">
        <Bug aria-hidden="true" size={20} />
      </button>
      {open && <GameDebugWindow gameTitle={gameTitle} log={log} onClose={() => setOpen(false)} />}
    </>
  );
}
