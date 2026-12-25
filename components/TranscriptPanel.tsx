"use client";

import type { RefObject } from "react";

import { MAX_TRANSCRIPT_CHARS } from "@/lib/transcript";

type TranscriptPanelProps = {
  text: string;
  onTextChange: (value: string) => void;
  onSubmit: () => void;
  onClear: () => void;
  loading: boolean;
  fieldError: string | null;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
};

const formatCount = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

export default function TranscriptPanel({
  text,
  onTextChange,
  onSubmit,
  onClear,
  loading,
  fieldError,
  textareaRef,
}: TranscriptPanelProps) {
  const overLimit = text.length > MAX_TRANSCRIPT_CHARS;

  return (
    <form
      className="input-pane"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      noValidate
    >
      <div className="pane-head">
        <h2 className="pane-title">Расшифровка</h2>
        {text.length > 0 && !loading ? (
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
              if (!loading) onSubmit();
            }
          }}
          placeholder="Вставьте текст встречи…"
          readOnly={loading}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? "transcript-error transcript-meta" : "transcript-meta"}
          lang="ru"
          spellCheck
        />
      </div>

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
          <span className="kbd-hint" aria-hidden="true">
            Ctrl/⌘ + Enter
          </span>
          <button type="submit" className="primary-button" disabled={loading}>
            {loading ? (
              <>
                <span className="button-spinner" aria-hidden="true" />
                Составляем…
              </>
            ) : (
              "Составить протокол"
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
