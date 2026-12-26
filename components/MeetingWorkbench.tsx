"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { ArrowUpRightIcon, BrandMark } from "./Icons";
import ProtocolPanel from "./ProtocolPanel";
import Toast, { type ToastState } from "./Toast";
import TranscriptPanel from "./TranscriptPanel";
import {
  formatProtocolMarkdown,
  formatProtocolText,
  makeDownloadFilename,
} from "@/lib/format";
import { validateTranscript } from "@/lib/transcript";
import type { SummarizeSuccess } from "@/lib/types";

const REPO_URL = "https://github.com/maxjustships/protokol-meeting-notes";

const INSUFFICIENT_MESSAGE =
  "Не удалось выделить содержание встречи. Проверьте расшифровку.";

const DESKTOP_QUERY = "(min-width: 901px)";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

const VEIL_DELAY_MS = 160;
const VEIL_DISSOLVE_MS = 120;
const FLIP_FORWARD_MS = 480;
const FLIP_BACK_MS = 380;
const FADE_OUT_MS = 100;
const FADE_IN_MS = 180;

type Phase = "editing" | "submitting" | "revealing" | "result" | "returning";
type View = "front" | "back";
type TransitionKind = "none" | "flip" | "fade";
type VeilState = "hidden" | "shown" | "leaving";

type FlipState = {
  dir: "forward" | "back";
  height: number;
  angle: number;
  animate: boolean;
};

type SwapState = {
  to: "back" | "front";
  step: "out" | "in";
};

type RequestError = { message: string };
type ApiErrorInfo = { code: string; message: string };

function isDesktopViewport(): boolean {
  return window.matchMedia(DESKTOP_QUERY).matches;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function parseApiError(value: unknown): ApiErrorInfo | null {
  if (!value || typeof value !== "object" || !("error" in value)) return null;
  const error = (value as { error?: unknown }).error;
  if (!error || typeof error !== "object") return null;
  const { code, message } = error as { code?: unknown; message?: unknown };
  if (typeof code !== "string" || typeof message !== "string") return null;
  return { code, message };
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
        (task.due === null || typeof task.due === "string") &&
        (task.dueDate === undefined ||
          task.dueDate === null ||
          typeof task.dueDate === "string"),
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
  const [draft, setDraft] = useState("");
  const [phase, setPhase] = useState<Phase>("editing");
  const [view, setView] = useState<View>("front");
  const [transition, setTransition] = useState<TransitionKind>("none");
  const [flip, setFlip] = useState<FlipState | null>(null);
  const [swap, setSwap] = useState<SwapState | null>(null);
  const [ghostBack, setGhostBack] = useState(false);
  const [veil, setVeil] = useState<VeilState>("hidden");

  const [submittedText, setSubmittedText] = useState<string | null>(null);
  const [successfulResult, setSuccessfulResult] = useState<SummarizeSuccess | null>(null);

  const [fieldError, setFieldError] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<RequestError | null>(null);
  const [insufficientNotice, setInsufficientNotice] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const rotorRef = useRef<HTMLDivElement>(null);
  const frontFaceRef = useRef<HTMLElement>(null);
  const backFaceRef = useRef<HTMLElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const frontTitleRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const inFlightRef = useRef(false);
  const settledRef = useRef(false);
  const requestIdRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);
  const veilRef = useRef<VeilState>("hidden");
  const veilShowTimerRef = useRef<number | null>(null);
  const timersRef = useRef<Set<number>>(new Set());
  const shouldRestoreEditorRef = useRef(false);
  const editorSnapshotRef = useRef<{ start: number; end: number; scrollTop: number } | null>(
    null,
  );
  const toastIdRef = useRef(0);

  const showToast = useCallback((input: Omit<ToastState, "id">) => {
    toastIdRef.current += 1;
    setToast({ ...input, id: toastIdRef.current });
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToast((current) => (current?.id === id ? null : current));
  }, []);

  function later(fn: () => void, ms: number) {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }

  function updateVeil(next: VeilState) {
    veilRef.current = next;
    setVeil(next);
  }

  function clearVeilShowTimer() {
    if (veilShowTimerRef.current !== null) {
      window.clearTimeout(veilShowTimerRef.current);
      veilShowTimerRef.current = null;
    }
  }

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      if (veilShowTimerRef.current !== null) window.clearTimeout(veilShowTimerRef.current);
      controllerRef.current?.abort();
    };
  }, []);

  // Focus handling for the two handoffs: result heading on back, editor on front.
  useEffect(() => {
    if (phase === "result" && view === "back") {
      const frame = window.requestAnimationFrame(() => {
        headingRef.current?.focus({ preventScroll: true });
        const stage = stageRef.current;
        if (!stage) return;
        const top = stage.getBoundingClientRect().top;
        if (top < 8) {
          window.scrollTo({
            top: Math.max(0, window.scrollY + top - 16),
            behavior: prefersReducedMotion() ? "auto" : "smooth",
          });
        }
      });
      return () => window.cancelAnimationFrame(frame);
    }

    if (phase === "editing" && view === "front" && shouldRestoreEditorRef.current) {
      shouldRestoreEditorRef.current = false;
      const desktop = isDesktopViewport();
      const frame = window.requestAnimationFrame(() => {
        const stage = stageRef.current;
        if (stage) {
          const top = stage.getBoundingClientRect().top;
          if (top < 0) {
            window.scrollTo({ top: Math.max(0, window.scrollY + top - 12), behavior: "auto" });
          }
        }

        if (desktop) {
          const el = textareaRef.current;
          if (el) {
            const snapshot = editorSnapshotRef.current;
            if (snapshot) {
              const max = el.value.length;
              try {
                el.setSelectionRange(
                  Math.min(snapshot.start, max),
                  Math.min(snapshot.end, max),
                );
              } catch {
                // selection может быть недоступно — не критично
              }
              el.scrollTop = snapshot.scrollTop;
            }
            el.focus({ preventScroll: true });
          }
        } else {
          frontTitleRef.current?.focus({ preventScroll: true });
        }
      });
      return () => window.cancelAnimationFrame(frame);
    }

    return undefined;
  }, [phase, view]);

  useEffect(() => {
    if (!requestError) return;
    const frame = window.requestAnimationFrame(() => {
      errorRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [requestError]);

  const hasCachedResult =
    successfulResult !== null && submittedText !== null && draft === submittedText;
  const primaryLabel = hasCachedResult ? "Показать протокол" : "Составить протокол";
  const locked =
    phase === "submitting" || phase === "revealing" || phase === "returning";
  const submitting = phase === "submitting";

  function snapEditor() {
    const el = textareaRef.current;
    if (!el) return;
    editorSnapshotRef.current = {
      start: el.selectionStart,
      end: el.selectionEnd,
      scrollTop: el.scrollTop,
    };
  }

  function scheduleVeil() {
    clearVeilShowTimer();
    veilShowTimerRef.current = window.setTimeout(() => {
      veilShowTimerRef.current = null;
      if (inFlightRef.current && !settledRef.current && veilRef.current === "hidden") {
        updateVeil("shown");
      }
    }, VEIL_DELAY_MS);
  }

  function dissolveVeil(then: () => void) {
    clearVeilShowTimer();
    if (veilRef.current === "hidden") {
      then();
      return;
    }
    updateVeil("leaving");
    later(
      () => {
        updateVeil("hidden");
        then();
      },
      prefersReducedMotion() ? 0 : VEIL_DISSOLVE_MS,
    );
  }

  function measureFrontFootprint(): number {
    const stage = stageRef.current;
    if (!stage) return 0;
    const probe = document.createElement("div");
    probe.className = "face-probe";
    stage.appendChild(probe);
    const height = probe.offsetHeight;
    probe.remove();
    return height;
  }

  function finishFlipForward() {
    setFlip(null);
    setSwap(null);
    setGhostBack(false);
    setView("back");
    setPhase("result");
    inFlightRef.current = false;
  }

  function finishFlipBack() {
    setFlip(null);
    setSwap(null);
    setTransition("none");
    setView("front");
    setPhase("editing");
    inFlightRef.current = false;
  }

  function startFlipForward(frontHeight: number) {
    setGhostBack(false);
    setTransition("flip");
    setFlip({ dir: "forward", height: frontHeight, angle: 0, animate: false });

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        void rotorRef.current?.offsetHeight;
        setFlip((current) =>
          current && current.dir === "forward"
            ? { ...current, angle: -180, animate: true }
            : current,
        );
        later(finishFlipForward, FLIP_FORWARD_MS + 60);
      });
    });
  }

  function startFlipBack(footprint: number) {
    setTransition("flip");
    setFlip({ dir: "back", height: footprint, angle: -180, animate: false });

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        void rotorRef.current?.offsetHeight;
        setFlip((current) =>
          current && current.dir === "back" ? { ...current, angle: 0, animate: true } : current,
        );
        later(finishFlipBack, FLIP_BACK_MS + 60);
      });
    });
  }

  function commitSwap(to: "back" | "front", inMs: number) {
    if (to === "back") {
      setView("back");
      setPhase("result");
      inFlightRef.current = false;
      if (inMs > 0) {
        setSwap({ to: "back", step: "in" });
        later(() => {
          setSwap((current) =>
            current && current.to === "back" && current.step === "in" ? null : current,
          );
        }, inMs);
      } else {
        setSwap(null);
      }
    } else {
      setView("front");
      setPhase("editing");
      setTransition("none");
      if (inMs > 0) {
        setSwap({ to: "front", step: "in" });
        later(() => {
          setSwap((current) =>
            current && current.to === "front" && current.step === "in" ? null : current,
          );
        }, inMs);
      } else {
        setSwap(null);
      }
    }
  }

  function beginFade(to: "back" | "front") {
    const reduce = prefersReducedMotion();
    setTransition("fade");
    setPhase(to === "back" ? "revealing" : "returning");

    if (reduce) {
      commitSwap(to, 0);
      return;
    }

    setSwap({ to, step: "out" });
    later(() => commitSwap(to, FADE_IN_MS), FADE_OUT_MS);
  }

  function startReveal() {
    setPhase("revealing");

    if (prefersReducedMotion() || !isDesktopViewport()) {
      beginFade("back");
      return;
    }

    // Desktop with motion allowed: mount the back invisibly, measure its natural height
    // at final width, and only attempt the 3D turn when it fits the front footprint.
    setGhostBack(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const frontHeight = frontFaceRef.current?.offsetHeight ?? 0;
        const backHeight = backFaceRef.current?.offsetHeight ?? 0;
        if (frontHeight > 0 && backHeight > 0 && backHeight <= frontHeight + 0.5) {
          startFlipForward(frontHeight);
        } else {
          setGhostBack(false);
          beginFade("back");
        }
      });
    });
  }

  async function runSummarize(sourceText: string) {
    if (phase !== "editing" || inFlightRef.current) return;

    const validation = validateTranscript(sourceText);
    if (!validation.ok) {
      setFieldError(validation.message);
      textareaRef.current?.focus();
      return;
    }

    snapEditor();
    if (document.activeElement === textareaRef.current) textareaRef.current?.blur();

    inFlightRef.current = true;
    settledRef.current = false;
    const requestId = ++requestIdRef.current;

    setToast(null);
    setFieldError(null);
    setRequestError(null);
    setInsufficientNotice(null);
    setPhase("submitting");
    updateVeil("hidden");
    scheduleVeil();

    const controller = new AbortController();
    controllerRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 60_000);

    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const response = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: validation.text, timeZone }),
        signal: controller.signal,
      });

      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        // ответ не JSON — ниже покажем понятную ошибку
      }

      if (requestId !== requestIdRef.current) return;

      const apiError = parseApiError(payload);

      if (!response.ok) {
        settledRef.current = true;
        clearVeilShowTimer();

        if (apiError?.code === "INSUFFICIENT_CONTENT") {
          const message = apiError.message.trim() ? apiError.message : INSUFFICIENT_MESSAGE;
          dissolveVeil(() => {
            inFlightRef.current = false;
            setPhase("editing");
            setInsufficientNotice(message);
          });
          return;
        }

        const message = apiError?.message ?? "Сервис вернул ошибку. Попробуйте ещё раз.";
        dissolveVeil(() => {
          inFlightRef.current = false;
          setPhase("editing");
          setRequestError({ message });
        });
        return;
      }

      if (!isSummarizeSuccess(payload)) {
        settledRef.current = true;
        clearVeilShowTimer();
        dissolveVeil(() => {
          inFlightRef.current = false;
          setPhase("editing");
          setRequestError({
            message: "Сервер вернул неожиданный ответ. Попробуйте ещё раз.",
          });
        });
        return;
      }

      settledRef.current = true;
      clearVeilShowTimer();
      setSuccessfulResult(payload);
      setSubmittedText(sourceText);
      dissolveVeil(() => {
        startReveal();
      });
    } catch (requestError) {
      if (requestId !== requestIdRef.current) return;
      settledRef.current = true;
      clearVeilShowTimer();
      const isAbort =
        requestError instanceof DOMException && requestError.name === "AbortError";
      const message = isAbort
        ? "Сервер не ответил вовремя. Попробуйте ещё раз."
        : "Проверьте соединение и попробуйте ещё раз.";
      dissolveVeil(() => {
        inFlightRef.current = false;
        setPhase("editing");
        setRequestError({ message });
      });
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function handleShowCached() {
    if (
      phase !== "editing" ||
      !successfulResult ||
      submittedText === null ||
      draft !== submittedText
    ) {
      return;
    }

    snapEditor();
    if (document.activeElement === textareaRef.current) textareaRef.current?.blur();
    setToast(null);
    setFieldError(null);
    setRequestError(null);
    setInsufficientNotice(null);
    updateVeil("hidden");
    inFlightRef.current = true;
    startReveal();
  }

  function handlePrimary() {
    if (phase !== "editing") return;
    if (hasCachedResult) {
      handleShowCached();
      return;
    }
    void runSummarize(draft);
  }

  function handleCancel() {
    if (phase !== "submitting" || settledRef.current) return;
    requestIdRef.current += 1;
    const controller = controllerRef.current;
    controllerRef.current = null;
    controller?.abort();
    inFlightRef.current = false;
    clearVeilShowTimer();
    shouldRestoreEditorRef.current = true;
    dissolveVeil(() => {
      setPhase("editing");
    });
  }

  function handleTextChange(value: string) {
    if (phase !== "editing") return;
    setDraft(value);
    if (fieldError) setFieldError(null);
    if (requestError) setRequestError(null);
    if (insufficientNotice) setInsufficientNotice(null);
  }

  function handleClear() {
    if (phase !== "editing" || draft.length === 0) return;

    const snapshot = draft;
    setDraft("");
    setFieldError(null);
    setRequestError(null);
    setInsufficientNotice(null);
    setToast(null);

    showToast({
      message: "Поле очищено.",
      actionLabel: "Вернуть",
      onAction: () => {
        setDraft(snapshot);
        textareaRef.current?.focus();
      },
    });
  }

  function handleReturn() {
    if (phase !== "result" || !successfulResult) return;
    setToast(null);
    (document.activeElement as HTMLElement | null)?.blur?.();
    shouldRestoreEditorRef.current = true;
    setPhase("returning");

    const reduce = prefersReducedMotion();
    const desktop = isDesktopViewport();
    const backHeight = backFaceRef.current?.offsetHeight ?? 0;
    const footprint = measureFrontFootprint();

    if (desktop && !reduce && backHeight > 0 && footprint > 0 && backHeight <= footprint + 0.5) {
      startFlipBack(footprint);
    } else {
      beginFade("front");
    }
  }

  const copyWithFeedback = async (value: string, successMessage: string) => {
    const ok = await writeClipboard(value);
    showToast({
      message: ok
        ? successMessage
        : "Браузер не разрешил копирование. Выделите текст протокола вручную.",
    });
  };

  const handleCopy = () => {
    if (!successfulResult || phase !== "result") return;
    void copyWithFeedback(formatProtocolText(successfulResult), "Протокол скопирован.");
  };

  const handleDownload = () => {
    if (!successfulResult || phase !== "result") return;
    const blob = new Blob([formatProtocolMarkdown(successfulResult)], {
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
    showToast({ message: "Файл .md скачивается." });
  };

  const handleShare = async () => {
    if (!successfulResult || phase !== "result") return;
    const shareText = formatProtocolText(successfulResult);

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Протокол встречи", text: shareText });
        return;
      } catch (shareError) {
        if (shareError instanceof DOMException && shareError.name === "AbortError") return;
      }
    }

    await copyWithFeedback(
      shareText,
      "Текст протокола скопирован — вставьте его в чат или письмо.",
    );
  };

  const showFront = view === "front" || flip?.dir === "back";
  const showBack = view === "back" || ghostBack || flip?.dir === "forward";

  const frontActive = view === "front" && phase !== "returning" && flip?.dir !== "back";
  const backActive = view === "back" && phase === "result";

  const frontLeaving = swap?.step === "out" && swap.to === "back";
  const backLeaving = swap?.step === "out" && swap.to === "front";
  const frontEntering = swap?.step === "in" && swap.to === "front";
  const backEntering = swap?.step === "in" && swap.to === "back";

  const showVeil = phase === "submitting" || veil !== "hidden";
  const liveMessage =
    phase === "result" && successfulResult
      ? "Протокол готов."
      : phase === "submitting"
        ? "Составляем протокол…"
        : "";

  const rotorStyle = flip
    ? {
        height: `${flip.height}px`,
        transform: `rotateY(${flip.angle}deg)`,
        transition: flip.animate
          ? `transform ${
              flip.dir === "forward" ? FLIP_FORWARD_MS : FLIP_BACK_MS
            }ms cubic-bezier(.35,0,.2,1)`
          : "none",
      }
    : undefined;

  return (
    <div className="page-shell">
      <header className="masthead">
        <h1 className="wordmark">
          <Link href="/" className="brand-link" aria-label="Протокол — на главную">
            <BrandMark className="brand-mark" />
            <span>Протокол</span>
          </Link>
        </h1>
        <a className="repo-link" href={REPO_URL} target="_blank" rel="noreferrer">
          Исходный код
          <ArrowUpRightIcon size={12} />
        </a>
      </header>

      <main className="main">
        <div
          className="sheet-stage"
          ref={stageRef}
          data-phase={phase}
          data-view={view}
          data-transition={transition}
        >
          <div
            className={`sheet${flip ? " is-turning" : ""}`}
            ref={rotorRef}
            style={rotorStyle}
          >
            {showFront ? (
              <section
                className={`face face-front${frontLeaving ? " is-leaving" : ""}${
                  frontEntering ? " is-entering" : ""
                }`}
                ref={frontFaceRef}
                aria-label="Расшифровка"
                aria-hidden={!frontActive ? true : undefined}
                inert={!frontActive ? true : undefined}
              >
                <TranscriptPanel
                  text={draft}
                  onTextChange={handleTextChange}
                  onSubmit={handlePrimary}
                  onClear={handleClear}
                  locked={locked}
                  submitting={submitting}
                  fieldError={fieldError}
                  requestError={requestError}
                  insufficientNotice={insufficientNotice}
                  onRetry={handlePrimary}
                  primaryLabel={primaryLabel}
                  textareaRef={textareaRef}
                  titleRef={frontTitleRef}
                  errorRef={errorRef}
                />

                {showVeil ? (
                  <div
                    className={`processing-veil${veil === "shown" ? " is-shown" : ""}${
                      veil === "leaving" ? " is-leaving" : ""
                    }`}
                    data-veil={veil}
                  >
                    <span className="veil-sweep" aria-hidden="true" />
                    <div className="veil-visual">
                      <p className="veil-text" aria-hidden="true">
                        Составляем протокол…
                      </p>
                      <span className="veil-line" aria-hidden="true" />
                      <button
                        type="button"
                        className="veil-cancel"
                        onClick={handleCancel}
                        disabled={veil !== "shown"}
                      >
                        Отменить
                      </button>
                    </div>
                  </div>
                ) : null}
              </section>
            ) : null}

            {showBack && successfulResult ? (
              <section
                className={`face face-back${ghostBack ? " is-ghost" : ""}${
                  backLeaving ? " is-leaving" : ""
                }${backEntering ? " is-entering" : ""}`}
                ref={backFaceRef}
                aria-label="Протокол встречи"
                aria-hidden={!backActive ? true : undefined}
                inert={!backActive ? true : undefined}
              >
                <ProtocolPanel
                  result={successfulResult}
                  onBack={handleReturn}
                  onCopy={handleCopy}
                  onDownload={handleDownload}
                  onShare={() => void handleShare()}
                  headingRef={headingRef}
                />
              </section>
            ) : null}
          </div>
          <div className="sheet-paper" aria-hidden="true" />
        </div>
      </main>

      <p className="sr-only" aria-live="polite">
        {liveMessage}
      </p>

      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
