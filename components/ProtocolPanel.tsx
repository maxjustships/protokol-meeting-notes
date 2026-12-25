"use client";

import type { RefObject } from "react";

import CopyMenu from "./CopyMenu";
import {
  AlertIcon,
  ClockIcon,
  CopyIcon,
  RetryIcon,
  SparkIcon,
  UserIcon,
} from "./Icons";
import { formatDuration } from "@/lib/format";
import type { SummarizeSuccess } from "@/lib/types";

export type ProtocolStatus = "idle" | "loading" | "success" | "error";

type ProtocolPanelProps = {
  status: ProtocolStatus;
  result: SummarizeSuccess | null;
  isStale: boolean;
  error: { message: string } | null;
  loadingStep: number;
  onRetry: () => void;
  onUpdate: () => void;
  onCopy: () => void;
  onCopyTasks: () => void;
  onDownload: () => void;
  onShare: () => void;
  panelRef: RefObject<HTMLElement | null>;
  errorRef: RefObject<HTMLDivElement | null>;
};

const LOADING_STEPS = [
  "Читаем расшифровку…",
  "Выделяем договорённости…",
  "Собираем задачи…",
];

export default function ProtocolPanel({
  status,
  result,
  isStale,
  error,
  loadingStep,
  onRetry,
  onUpdate,
  onCopy,
  onCopyTasks,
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
      aria-labelledby="protocol-title"
      ref={panelRef}
      aria-busy={status === "loading"}
    >
      <div className="pane-head">
        <h2 className="section-label" id="protocol-title">
          <span className="section-index">02</span>
          Итоги встречи
        </h2>

        {showSuccess && !isStale ? (
          <div className="doc-actions">
            <button type="button" className="copy-button" onClick={onCopy}>
              <CopyIcon size={15} />
              Скопировать
            </button>
            <CopyMenu onCopyTasks={onCopyTasks} onDownload={onDownload} onShare={onShare} />
          </div>
        ) : null}
      </div>

      {status === "idle" && !result ? (
        <div className="empty-state">
          <div className="empty-rule" aria-hidden="true">
            <span />
          </div>
          <h3 className="empty-title">Здесь появится протокол</h3>
          <p className="empty-lead">
            Коротко о главном и список задач — без пересказа всей встречи.
          </p>

          <div className="specimen" aria-label="Пример результата">
            <p className="specimen-label">Пример результата</p>
            <p className="specimen-summary">
              Команда договорилась выпустить первую версию в пятницу.
            </p>
            <div className="specimen-divider" />
            <p className="specimen-task">
              <span className="specimen-num">01</span>
              <span>
                <strong>Подготовить макет</strong> — Аня
              </span>
            </p>
            <p className="specimen-task">
              <span className="specimen-num">02</span>
              <span>
                <strong>Проверить форму</strong> — Борис
              </span>
            </p>
          </div>

          <p className="empty-note">
            Пятница осталась датой релиза в резюме, а не сроком задач. Ответственные и сроки —
            только если их назвали.
          </p>
        </div>
      ) : null}

      {status === "loading" ? (
        <div className="loading-state" role="status" aria-live="polite">
          <div className="loading-head">
            <span className="loading-spark" aria-hidden="true">
              <SparkIcon size={20} />
            </span>
            <div>
              <h3 className="loading-title">Составляем протокол</h3>
              <p className="loading-step">{LOADING_STEPS[loadingStep % LOADING_STEPS.length]}</p>
            </div>
          </div>

          <div className="skeleton" aria-hidden="true">
            <div className="sk-label" />
            <div className="sk-line" style={{ width: "94%" }} />
            <div className="sk-line" style={{ width: "100%" }} />
            <div className="sk-line" style={{ width: "68%" }} />
            <div className="sk-rule" />
            <div className="sk-task">
              <span className="sk-num" />
              <div>
                <div className="sk-line sk-task-line" style={{ width: "76%" }} />
                <div className="sk-meta" style={{ width: "28%" }} />
              </div>
            </div>
            <div className="sk-task">
              <span className="sk-num" />
              <div>
                <div className="sk-line sk-task-line" style={{ width: "58%" }} />
                <div className="sk-meta" style={{ width: "22%" }} />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {showSuccess && result ? (
        <div className="protocol-doc">
          {isStale ? (
            <div className="stale-banner" role="status">
              <span>Текст встречи изменился — итоги ниже относятся к прежней версии.</span>
              <button type="button" onClick={onUpdate}>
                Обновить
              </button>
            </div>
          ) : null}

          <div className="doc-block">
            <div className="doc-section-head">
              <h3>Резюме встречи</h3>
            </div>
            <p className="summary-text">{result.summary}</p>
          </div>

          <hr className="doc-rule" />

          <div className="doc-block">
            <div className="doc-section-head">
              <h3>Задачи</h3>
              <span className={`task-count${result.tasks.length === 0 ? " is-zero" : ""}`}>
                {result.tasks.length}
              </span>
            </div>

            {result.tasks.length === 0 ? (
              <div className="no-tasks">
                <strong>На встрече не обсуждали задачи</strong>
                <p>
                  Договорённости и решения — в резюме. Конкретных поручений не прозвучало.
                </p>
              </div>
            ) : (
              <ol className="task-list">
                {result.tasks.map((task, index) => (
                  <li className="task-item" key={`${index}-${task.task}`}>
                    <span className="task-num" aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div className="task-body">
                      <p className="task-title">{task.task}</p>
                      {task.assignee || task.due ? (
                        <p className="task-meta">
                          {task.assignee ? (
                            <span className="meta-person">
                              <UserIcon size={13} />
                              {task.assignee}
                            </span>
                          ) : null}
                          {task.due ? (
                            <span className="meta-due">
                              <ClockIcon size={13} />
                              {task.due}
                            </span>
                          ) : null}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="doc-foot">
            <p>Исполнители и сроки — только там, где их назвали.</p>
            <p className="doc-stamp">
              Готово за {formatDuration(result.meta.durationMs)} · {result.meta.model}
            </p>
          </div>
        </div>
      ) : null}

      {showError && error ? (
        <div className="error-state" role="alert" tabIndex={-1} ref={errorRef}>
          <div className="error-mark" aria-hidden="true">
            <AlertIcon size={22} />
          </div>
          <h3>Не получилось составить протокол</h3>
          <p className="error-message">{error.message}</p>
          <p className="error-note">Текст сохранён — можно поправить его или повторить запрос.</p>
          <button type="button" className="retry-button" onClick={onRetry}>
            <RetryIcon size={17} />
            Повторить
          </button>
        </div>
      ) : null}
    </section>
  );
}
