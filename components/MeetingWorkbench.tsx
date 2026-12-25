"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { ArrowUpRightIcon, LogoMark } from "./Icons";
import ProtocolPanel, { type ProtocolStatus } from "./ProtocolPanel";
import Toast, { type ToastState } from "./Toast";
import TranscriptPanel from "./TranscriptPanel";
import {
  formatOnlyTasksText,
  formatProtocolMarkdown,
  formatProtocolText,
  makeDownloadFilename,
} from "@/lib/format";
import { SAMPLES, type Sample } from "@/lib/samples";
import { validateTranscript } from "@/lib/transcript";
import type { ApiErrorBody, SummarizeSuccess } from "@/lib/types";

const REPO_URL = "https://github.com/maxjustships/protokol-meeting-notes";

type ResultState = {
  data: SummarizeSuccess;
  sourceText: string;
};

type ErrorState = {
  message: string;
  code?: string;
};

function isApiError(value: unknown): value is ApiErrorBody {
  if (!value || typeof value !== "object" || !("error" in value)) return false;
  const error = (value as { error?: unknown }).error;
  return (
    !!error &&
    typeof error === "object" &&
    typeof (error as { message?: unknown }).message === "string" &&
    typeof (error as { code?: unknown }).code === "string"
  );
}

function isSummarizeSuccess(value: unknown): value is SummarizeSuccess {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<SummarizeSuccess>;
  if (typeof data.summary !== "string" || data.summary.trim().length === 0) return false;
  if (!Array.isArray(data.tasks)) return false;
  if (
    !data.tasks.every(
      (task) =>
        task &&
        typeof task.task === "string" &&
        (task.assignee === null || typeof task.assignee === "string") &&
        (task.due === null || typeof task.due === "string"),
    )
  ) {
    return false;
  }
  return (
    !!data.meta &&
    typeof data.meta.model === "string" &&
    typeof data.meta.durationMs === "number"
  );
}

async function writeClipboard(value: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // ниже пробуем запасной способ
    }
  }

  if (typeof document === "undefined") return false;

  try {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function MeetingWorkbench() {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<ProtocolStatus>("idle");
  const [result, setResult] = useState<ResultState | null>(null);
  const [error, setError] = useState<ErrorState | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [loadingStep, setLoadingStep] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const inFlightRef = useRef(false);
  const requestIdRef = useRef(0);
  const toastIdRef = useRef(0);

  const showToast = useCallback((input: Omit<ToastState, "id">) => {
    toastIdRef.current += 1;
    setToast({ ...input, id: toastIdRef.current });
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToast((current) => (current?.id === id ? null : current));
  }, []);

  const activeSample = useMemo(
    () => SAMPLES.find((sample) => sample.text === text) ?? null,
    [text],
  );

  const isStale = result !== null && text !== result.sourceText;

  async function runSummarize(sourceText: string) {
    if (inFlightRef.current) return;

    const validation = validateTranscript(sourceText);
    if (!validation.ok) {
      setFieldError(validation.message);
      textareaRef.current?.focus();
      return;
    }

    inFlightRef.current = true;
    const requestId = ++requestIdRef.current;

    setToast(null);
    setFieldError(null);
    setError(null);
    setResult(null);
    setLoadingStep(0);
    setStatus("loading");

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 60_000);

    try {
      const response = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: sourceText }),
        signal: controller.signal,
      });

      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        // ответ не JSON — ниже покажем понятную ошибку
      }

      if (requestId !== requestIdRef.current) return;

      if (!response.ok) {
        const apiError = isApiError(payload) ? payload.error : null;
        setError({
          message:
            apiError?.message ??
            "Не получилось составить протокол. Текст сохранён — попробуйте ещё раз.",
          code: apiError?.code,
        });
        setStatus("error");
        return;
      }

      if (!isSummarizeSuccess(payload)) {
        setError({
          message: "Сервер вернул неожиданный ответ. Текст сохранён — попробуйте ещё раз.",
        });
        setStatus("error");
        return;
      }

      setResult({ data: payload, sourceText });
      setStatus("success");
    } catch (requestError) {
      if (requestId !== requestIdRef.current) return;

      const isAbort =
        requestError instanceof DOMException && requestError.name === "AbortError";
      setError({
        message: isAbort
          ? "Сервер слишком долго не отвечает. Текст сохранён — попробуйте ещё раз."
          : "Не получилось связаться с сервером. Проверьте интернет — текст сохранён в поле.",
      });
      setStatus("error");
    } finally {
      window.clearTimeout(timeout);
      if (requestId === requestIdRef.current) {
        inFlightRef.current = false;
      }
    }
  }

  useEffect(() => {
    if (status !== "loading") return;
    const timer = window.setInterval(() => {
      setLoadingStep((step) => (step + 1) % 3);
    }, 1600);
    return () => window.clearInterval(timer);
  }, [status]);

  useEffect(() => {
    if (status !== "loading" && status !== "error") return;
    if (!window.matchMedia("(max-width: 960px)").matches) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const node = panelRef.current;
    if (node) {
      const top = node.getBoundingClientRect().top + window.scrollY - 10;
      window.scrollTo({ top, behavior: reduceMotion ? "auto" : "smooth" });
    }

    if (status === "error") {
      const frame = window.requestAnimationFrame(() => {
        errorRef.current?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(frame);
    }
  }, [status]);

  const handleTextChange = (value: string) => {
    setText(value);
    if (fieldError) setFieldError(null);
  };

  const handleSample = (sample: Sample) => {
    if (inFlightRef.current) return;
    const previous = text;
    if (previous === sample.text) return;

    const replacesText = previous.trim().length > 0;
    setText(sample.text);
    setFieldError(null);

    showToast({
      message: replacesText
        ? `Пример «${sample.label}» заменил ваш текст.`
        : `Пример «${sample.label}» вставлен в поле.`,
      actionLabel: replacesText ? "Вернуть" : undefined,
      onAction: replacesText
        ? () => {
            setText(previous);
            textareaRef.current?.focus();
          }
        : undefined,
    });
  };

  const handleClear = () => {
    if (inFlightRef.current || text.length === 0) return;

    const snapshot = { text, status, result, error, fieldError };
    setText("");
    setFieldError(null);
    setResult(null);
    setError(null);
    setStatus("idle");
    setToast(null);

    showToast({
      message: "Поле очищено.",
      actionLabel: "Вернуть",
      onAction: () => {
        setText(snapshot.text);
        setStatus(snapshot.status);
        setResult(snapshot.result);
        setError(snapshot.error);
        setFieldError(snapshot.fieldError);
        textareaRef.current?.focus();
      },
    });
  };

  const copyWithFeedback = async (value: string, successMessage: string) => {
    const ok = await writeClipboard(value);
    showToast({
      message: ok ? successMessage : "Браузер не разрешил копирование. Выделите текст протокола вручную.",
    });
  };

  const handleCopy = () => {
    if (!result || isStale) return;
    void copyWithFeedback(formatProtocolText(result.data), "Протокол скопирован.");
  };

  const handleCopyTasks = () => {
    if (!result || isStale) return;
    void copyWithFeedback(formatOnlyTasksText(result.data), "Задачи скопированы.");
  };

  const handleDownload = () => {
    if (!result || isStale) return;
    const blob = new Blob([formatProtocolMarkdown(result.data)], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = makeDownloadFilename();
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast({ message: "Файл .md сохраняется в загрузки." });
  };

  const handleShare = async () => {
    if (!result || isStale) return;
    const shareText = formatProtocolText(result.data);

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Протокол встречи", text: shareText });
        showToast({ message: "Протокол отправлен." });
        return;
      } catch (shareError) {
        if (shareError instanceof DOMException && shareError.name === "AbortError") return;
      }
    }

    void copyWithFeedback(shareText, "Текст скопирован — вставьте его в чат или письмо.");
  };

  const srResultMessage = status === "success" ? "Протокол готов." : "";

  return (
    <div className="page-shell">
      <header className="masthead">
        <h1 className="brand">
          <Link href="/" aria-label="Протокол — на главную">
            <LogoMark size={36} />
            <span className="brand-word">
              Протокол<span className="brand-dot">.</span>
            </span>
          </Link>
        </h1>
        <p className="brand-tagline">Из разговора — в план действий</p>
        <a className="repo-link" href={REPO_URL} target="_blank" rel="noreferrer">
          Исходный код
          <ArrowUpRightIcon size={13} />
        </a>
      </header>

      <main className="main">
        <div className="workspace">
          <TranscriptPanel
            text={text}
            onTextChange={handleTextChange}
            onSubmit={() => void runSummarize(text)}
            onSample={handleSample}
            onClear={handleClear}
            loading={status === "loading"}
            fieldError={fieldError}
            textareaRef={textareaRef}
            samples={SAMPLES}
            activeSample={activeSample}
          />
          <ProtocolPanel
            status={status}
            result={result?.data ?? null}
            isStale={isStale}
            error={error}
            loadingStep={loadingStep}
            onRetry={() => void runSummarize(text)}
            onUpdate={() => void runSummarize(text)}
            onCopy={handleCopy}
            onCopyTasks={handleCopyTasks}
            onDownload={handleDownload}
            onShare={() => void handleShare()}
            panelRef={panelRef}
            errorRef={errorRef}
          />
        </div>
      </main>

      <footer className="page-footer">
        <p>Тестовое задание для Robotsguild · 2026</p>
        <p className="footer-tech">Next.js · DeepSeek · Vercel</p>
      </footer>

      <p className="sr-only" aria-live="polite">
        {srResultMessage}
      </p>

      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
