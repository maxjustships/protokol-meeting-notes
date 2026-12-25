"use client";

import type { RefObject } from "react";

import { AlertIcon } from "./Icons";
import { MAX_TRANSCRIPT_CHARS } from "@/lib/transcript";

type TranscriptPanelProps = {
  text: string;
  onTextChange: (value: string) => void;
  onSubmit: () => void;
  onClear: () => void;
  locked: boolean;
  submitting: boolean;
  fieldError: string | null;
  requestError: { message: string } | null;
  insufficientNotice: string | null;
  onRetry: () => void;
  primaryLabel: string;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  titleRef: RefObject<HTMLHeadingElement | null>;
  errorRef: RefObject<HTMLDivElement | null>;
};

const formatCount = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

export default function TranscriptPanel({
  text,
  onTextChange,
  onSubmit,
  onClear,
  locked,
  submitting,
  fieldError,
  requestError,
  insufficientNotice,
  onRetry,
  primaryLabel,
  textareaRef,
  titleRef,
  errorRef,
}: TranscriptPanelProps) {
  const overLimit = text.length > MAX_TRANSCRIPT_CHARS;

  const describedBy = [
    fieldError ? "transcript-error" : null,
    insufficientNotice ? "transcript-notice" : null,
    "transcript-meta",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <form
      className="transcript-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      noValidate
      aria-busy={submitting ? true : undefined}
    >
      <div className="front-head">
        <h2 className="pane-title" ref={titleRef} tabIndex={-1}>
          Расшифровка
        </h2>
        {text.length > 0 && !locked ? (
          <button type="button" className="clear-button" onClick={onClear}>
            Очистить
          </button>
        ) : null}
      </div>

      <div className="textarea-wrap">
        <label htmlFor="transcript-input" className="sr-only">
          Текст встречи
        </label>
        <textarea
          ref={textareaRef}
          id="transcript-input"
          name="transcript"
          className="transcript-input"
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              (event.metaKey || event.ctrlKey) &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              if (!locked) onSubmit();
            }
          }}
          placeholder=""
          readOnly={locked}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={describedBy}
          lang="ru"
          spellCheck
        />
        {text.length === 0 && !locked ? (
          <div className="compose-empty" aria-hidden="true">
            <span className="compose-rule" />
            <p className="compose-title">Вставьте расшифровку встречи</p>
            <p className="compose-sub">или начните печатать</p>
          </div>
        ) : null}
      </div>

      {requestError ? (
        <div className="request-error" role="alert" tabIndex={-1} ref={errorRef}>
          <span className="request-error-icon" aria-hidden="true">
            <AlertIcon size={17} />
          </span>
          <p className="request-error-text">{requestError.message}</p>
          <button type="button" className="retry-button" onClick={onRetry} disabled={locked}>
            Повторить
          </button>
        </div>
      ) : null}

      {insufficientNotice ? (
        <p
          id="transcript-notice"
          className="front-notice"
          role="status"
          data-notice="insufficient"
        >
          {insufficientNotice}
        </p>
      ) : null}

      {fieldError ? (
        <p id="transcript-error" className="field-error" role="alert">
          {fieldError}
        </p>
      ) : null}

      <div className="input-footer">
        <div className="input-meta" id="transcript-meta">
          <span className={`char-counter${overLimit ? " is-over" : ""}`}>
            {formatCount(text.length)} / {formatCount(MAX_TRANSCRIPT_CHARS)}
          </span>
        </div>

        <div className="input-actions">
          <kbd className="kbd-hint" aria-hidden="true">
            Ctrl/⌘ + Enter
          </kbd>
          <button
            type="submit"
            className={`primary-button${
              text.trim().length === 0 && primaryLabel !== "Показать протокол" ? " is-idle" : ""
            }`}
            disabled={locked}
          >
            {submitting ? (
              <>
                <span className="button-spinner" aria-hidden="true" />
                Составляем…
              </>
            ) : (
              primaryLabel
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
