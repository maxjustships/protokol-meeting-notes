"use client";

import type { RefObject } from "react";

import { AlertIcon, CopyIcon, DocumentMark, DownloadIcon, ShareIcon } from "./Icons";
import type { SummarizeSuccess } from "@/lib/types";

export type ProtocolStatus = "idle" | "loading" | "success" | "error";

type ProtocolPanelProps = {
  status: ProtocolStatus;
  result: SummarizeSuccess | null;
  isStale: boolean;
  error: { message: string } | null;
  onRetry: () => void;
  onUpdate: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onShare: () => void;
  panelRef: RefObject<HTMLElement | null>;
  errorRef: RefObject<HTMLDivElement | null>;
};

function avatarInitial(name: string): string {
  const cleaned = name.trim().replace(/^["'«]+/, "");
  return cleaned.charAt(0).toUpperCase() || "•";
}

// Keep one-letter Russian prepositions and conjunctions on the same line as the next word.
function tidyTypography(text: string): string {
  return text.replace(
    /(^|[\s(—–-])([а-яё])\s+(?=\S)/g,
    (_match: string, before: string, letter: string) => `${before}${letter}\u00A0`,
  );
}

export default function ProtocolPanel({
  status,
  result,
  isStale,
  error,
  onRetry,
  onUpdate,
  onCopy,
  onDownload,
  onShare,
  panelRef,
  errorRef,
}: ProtocolPanelProps) {
  const showSuccess = status === "success" && result !== null;
  const showError = status === "error" && error !== null;

  return (
    <section
      className="protocol-pane"
      aria-label="Протокол встречи"
      ref={panelRef}
      aria-busy={status === "loading"}
    >
      {status === "idle" && !result ? (
        <div className="empty-state">
          <DocumentMark className="empty-illustration" />
          <h2 className="empty-title">Здесь появится протокол</h2>
        </div>
      ) : null}

      {status === "loading" ? (
        <div className="loading-state" role="status" aria-live="polite">
          <span className="loading-bar" aria-hidden="true" />
          <p className="loading-text">Составляем протокол…</p>
        </div>
      ) : null}

      {showSuccess && result ? (
        <>
          <div className="doc-head">
            <h2 className="pane-title">Протокол встречи</h2>
            {!isStale ? (
              <div className="doc-actions">
                <button type="button" className="action-button" onClick={onCopy}>
                  <CopyIcon size={15} />
                  Копировать
                </button>
                <button
                  type="button"
                  className="action-button"
                  onClick={onDownload}
                  title="Скачать в Markdown (.md)"
                >
                  <DownloadIcon size={15} />
                  Скачать
                </button>
                <button type="button" className="action-button" onClick={onShare}>
                  <ShareIcon size={15} />
                  Поделиться
                </button>
              </div>
            ) : null}
          </div>

          <div className="protocol-doc">
            {isStale ? (
              <div className="stale-banner" role="status">
                <span>Текст встречи изменился</span>
                <button type="button" onClick={onUpdate}>
                  Обновить
                </button>
              </div>
            ) : null}

            <div className="doc-section">
              <h3 className="doc-label">Резюме встречи</h3>
              <p className="summary-text">{tidyTypography(result.summary)}</p>
            </div>

            <hr className="doc-rule" />

            <div className="doc-section">
              <h3 className="doc-label">Задачи</h3>
              {result.tasks.length === 0 ? (
                <p className="no-tasks">На встрече не обсуждали задачи.</p>
              ) : (
                <ul className="task-list">
                  {result.tasks.map((task, index) => (
                    <li className="task-item" key={`${index}-${task.task}`}>
                      <span className="task-check" aria-hidden="true" />
                      <p className="task-title">{tidyTypography(task.task)}</p>
                      {task.assignee || task.due ? (
                        <p className="task-meta">
                          {task.assignee ? (
                            <span className="meta-person">
                              <span className="meta-avatar" aria-hidden="true">
                                {avatarInitial(task.assignee)}
                              </span>
                              {task.assignee}
                            </span>
                          ) : null}
                          {task.due ? <span className="meta-due">{task.due}</span> : null}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      ) : null}

      {showError && error ? (
        <div className="error-state" role="alert" tabIndex={-1} ref={errorRef}>
          <span className="error-icon" aria-hidden="true">
            <AlertIcon size={20} />
          </span>
          <h3 className="error-title">Не получилось составить протокол</h3>
          <p className="error-message">{error.message}</p>
          <button type="button" className="retry-button" onClick={onRetry}>
            Повторить
          </button>
        </div>
      ) : null}
    </section>
  );
}
