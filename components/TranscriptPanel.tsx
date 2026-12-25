"use client";

import type { RefObject } from "react";

import { ArrowRightIcon, CloseIcon, SparkIcon } from "./Icons";
import type { Sample } from "@/lib/samples";
import { MAX_TRANSCRIPT_CHARS } from "@/lib/transcript";

type TranscriptPanelProps = {
  text: string;
  onTextChange: (value: string) => void;
  onSubmit: () => void;
  onSample: (sample: Sample) => void;
  onClear: () => void;
  loading: boolean;
  fieldError: string | null;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  samples: Sample[];
  activeSample: Sample | null;
};

const formatCount = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

export default function TranscriptPanel({
  text,
  onTextChange,
  onSubmit,
  onSample,
  onClear,
  loading,
  fieldError,
  textareaRef,
  samples,
  activeSample,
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
        <h2 className="section-label" id="transcript-title">
          <span className="section-index">01</span>
          Расшифровка
        </h2>
        {text.length > 0 && !loading ? (
          <button type="button" className="clear-button" onClick={onClear}>
            <CloseIcon size={13} />
            Очистить
          </button>
        ) : null}
      </div>

      <div className="samples" role="group" aria-label="Примеры текста встречи">
        <span className="samples-label">Примеры</span>
        {samples.map((sample) => {
          const active = activeSample?.id === sample.id;
          return (
            <button
              key={sample.id}
              type="button"
              className={`sample-button${active ? " is-active" : ""}`}
              onClick={() => onSample(sample)}
              disabled={loading}
              title={sample.hint}
              aria-pressed={active}
            >
              {sample.label}
            </button>
          );
        })}
      </div>
      <p className="sample-hint" aria-live="polite">
        {activeSample ? activeSample.hint : "Нажмите на пример — текст появится в поле."}
      </p>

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
          placeholder="Вставьте расшифровку встречи. Например: «Выпустим версию в пятницу. Аня сделает макет, Борис проверит форму»."
          readOnly={loading}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? "transcript-error transcript-meta" : "transcript-meta"}
          lang="ru"
          spellCheck
        />
      </div>

      <div className="input-footer">
        <div className="input-meta" id="transcript-meta">
          <span className={`char-counter${overLimit ? " is-over" : ""}`}>
            {formatCount(text.length)} / {formatCount(MAX_TRANSCRIPT_CHARS)}
          </span>
          <span className="kbd-hint" aria-hidden="true">
            <kbd>Ctrl/⌘</kbd>
            <span>+</span>
            <kbd>Enter</kbd>
          </span>
        </div>

        {fieldError ? (
          <p id="transcript-error" className="field-error" role="alert">
            {fieldError}
          </p>
        ) : null}

        <button type="submit" className="primary-button" disabled={loading}>
          <span className="primary-button-label">
            {loading ? (
              <>
                <span className="button-spinner" aria-hidden="true" />
                Составляем протокол…
              </>
            ) : (
              "Составить протокол"
            )}
          </span>
          <span className="primary-button-arrow" aria-hidden="true">
            {loading ? <SparkIcon size={17} className="button-spark" /> : <ArrowRightIcon size={17} />}
          </span>
        </button>
        <p className="privacy-note">Текст уходит только в модель — мы его не сохраняем.</p>
      </div>
    </form>
  );
}
