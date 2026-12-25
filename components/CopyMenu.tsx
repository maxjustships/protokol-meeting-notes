"use client";

import { useEffect, useRef, useState } from "react";

import { CopyIcon, DownloadIcon, MoreIcon, ShareIcon } from "./Icons";

type CopyMenuProps = {
  onCopyTasks: () => void;
  onDownload: () => void;
  onShare: () => void;
};

export default function CopyMenu({ onCopyTasks, onDownload, onShare }: CopyMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const runAndClose = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <div className="menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className="icon-button"
        aria-label="Другие способы сохранить протокол"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="protocol-actions-menu"
        title="Другие действия"
        onClick={() => setOpen((value) => !value)}
      >
        <MoreIcon size={18} />
      </button>

      {open ? (
        <div className="menu" id="protocol-actions-menu" role="menu" aria-label="Другие действия с протоколом">
          <button type="button" role="menuitem" onClick={() => runAndClose(onCopyTasks)}>
            <CopyIcon size={15} />
            Скопировать только задачи
          </button>
          <button type="button" role="menuitem" onClick={() => runAndClose(onDownload)}>
            <DownloadIcon size={15} />
            Скачать .md
          </button>
          <button type="button" role="menuitem" onClick={() => runAndClose(onShare)}>
            <ShareIcon size={15} />
            Поделиться
          </button>
        </div>
      ) : null}
    </div>
  );
}
