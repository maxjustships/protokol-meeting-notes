"use client";

import type { RefObject } from "react";

import { formatDueDate, shouldShowResolvedDate } from "@/lib/due-date";
import { ArrowLeftIcon, CopyIcon, DownloadIcon, ShareIcon } from "./Icons";
import type { SummarizeSuccess } from "@/lib/types";

type ProtocolPanelProps = {
  result: SummarizeSuccess;
  onBack: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onShare: () => void;
  headingRef: RefObject<HTMLHeadingElement | null>;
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
  result,
  onBack,
  onCopy,
  onDownload,
  onShare,
  headingRef,
}: ProtocolPanelProps) {
  const incompleteCount = result.tasks.filter((task) => !task.assignee || !task.due).length;

  return (
    <>
      <div className="protocol-toolbar">
        <button type="button" className="back-button" onClick={onBack}>
          <ArrowLeftIcon size={16} />
          К расшифровке
        </button>

        <div className="doc-actions" role="group" aria-label="Действия с протоколом">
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
      </div>

      <h2 className="doc-title" tabIndex={-1} ref={headingRef}>
        Протокол встречи
      </h2>

      <div className="doc-section">
        <h3 className="doc-label">Резюме встречи</h3>
        <p className="summary-text">{tidyTypography(result.summary)}</p>
      </div>

      <hr className="doc-rule" />

      <div className="doc-section">
        <div className="task-heading">
          <h3 className="doc-label">Задачи</h3>
          {incompleteCount > 0 ? (
            <span className="task-gap-summary">
              <span className="meta-warning-mark" aria-hidden="true">
                !
              </span>
              {incompleteCount} из {result.tasks.length} задач без ответственного или срока
            </span>
          ) : null}
        </div>
        {result.tasks.length === 0 ? (
          <p className="no-tasks">Поручений не зафиксировано.</p>
        ) : (
          <ul className="task-list">
            {result.tasks.map((task, index) => (
              <li className="task-item" key={`${index}-${task.task}`}>
                <span className="task-check" aria-hidden="true" />
                <p className="task-title">{tidyTypography(task.task)}</p>
                <p className="task-meta">
                  {task.assignee ? (
                    <span className="meta-person">
                      <span className="meta-avatar" aria-hidden="true">
                        {avatarInitial(task.assignee)}
                      </span>
                      {task.assignee}
                    </span>
                  ) : (
                    <span className="meta-missing">
                      <span className="meta-warning-mark" aria-hidden="true">
                        !
                      </span>
                      Без ответственного
                    </span>
                  )}
                  {task.due ? (
                    <span className="meta-due">
                      {task.due}
                      {task.dueDate && shouldShowResolvedDate(task.due, task.dueDate) ? (
                        <>
                          <span className="meta-date-sep" aria-hidden="true">
                            {" "}
                            ·{" "}
                          </span>
                          <time className="meta-date" dateTime={task.dueDate}>
                            {formatDueDate(task.dueDate)}
                          </time>
                        </>
                      ) : null}
                    </span>
                  ) : (
                    <span className="meta-missing">
                      <span className="meta-warning-mark" aria-hidden="true">
                        !
                      </span>
                      Без срока
                    </span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
