import { parseMeetingOutput } from "./schemas";
import { buildUserMessage, RESPONSE_JSON_SCHEMA, SYSTEM_PROMPT } from "./prompt";
import type { MeetingResult, SummarizeSuccess } from "./types";

export const MAX_ATTEMPTS = 3;
const TOTAL_BUDGET_MS = 45_000;
const DEFAULT_TIMEOUT_MS = 25_000;
const RETRY_BASE_DELAY_MS = 350;

export type LlmErrorCode =
  | "CONFIG"
  | "TIMEOUT"
  | "NETWORK"
  | "RATE_LIMIT"
  | "UPSTREAM"
  | "UPSTREAM_AUTH"
  | "UPSTREAM_REJECTED"
  | "INVALID_RESPONSE"
  | "INSUFFICIENT_CONTENT";

export class LlmError extends Error {
  readonly code: LlmErrorCode;
  readonly retryable: boolean;
  readonly status?: number;
  attempts = 1;

  constructor(code: LlmErrorCode, message: string, options: { retryable?: boolean; status?: number } = {}) {
    super(message);
    this.name = "LlmError";
    this.code = code;
    this.retryable = options.retryable ?? false;
    this.status = options.status;
  }
}

export type LlmConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  sessionId?: string;
  jsonMode: "json_schema" | "json_object";
  timeoutMs: number;
};

export type SummarizeDeps = {
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

function readTimeout(value: string | undefined): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_TIMEOUT_MS;
  return Math.min(55_000, Math.max(5_000, Math.round(parsed)));
}

/** Читаем конфигурацию из окружения. Ключ никогда не покидает сервер. */
export function readLlmConfig(env: Record<string, string | undefined> = process.env): LlmConfig {
  const baseUrl = env.LLM_BASE_URL?.trim().replace(/\/+$/, "");
  const apiKey = env.LLM_API_KEY?.trim();
  const model = env.LLM_MODEL?.trim();

  if (!baseUrl || !apiKey || !model) {
    throw new LlmError("CONFIG", "Не заданы LLM_BASE_URL, LLM_API_KEY или LLM_MODEL.");
  }

  return {
    baseUrl,
    apiKey,
    model,
    sessionId: env.LLM_SESSION_ID?.trim() || undefined,
    jsonMode: env.LLM_JSON_MODE === "json_object" ? "json_object" : "json_schema",
    timeoutMs: readTimeout(env.LLM_TIMEOUT_MS),
  };
}

function classifyHttpError(status: number): LlmError {
  if (status === 429) {
    return new LlmError("RATE_LIMIT", "Провайдер модели ограничил частоту запросов.", {
      retryable: true,
      status,
    });
  }
  if (status === 408 || status === 409 || status >= 500) {
    return new LlmError("UPSTREAM", `Провайдер модели ответил ${status}.`, {
      retryable: true,
      status,
    });
  }
  if (status === 401 || status === 403) {
    return new LlmError("UPSTREAM_AUTH", `Провайдер модели отклонил авторизацию (${status}).`, {
      status,
    });
  }
  return new LlmError("UPSTREAM_REJECTED", `Провайдер модели отклонил запрос (${status}).`, {
    status,
  });
}

function makeRequestBody(transcript: string, config: LlmConfig) {
  const responseFormat =
    config.jsonMode === "json_schema"
      ? { type: "json_schema", json_schema: RESPONSE_JSON_SCHEMA }
      : { type: "json_object" };

  return JSON.stringify({
    model: config.model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: buildUserMessage(transcript) },
    ],
    temperature: 0.1,
    max_tokens: 2500,
    response_format: responseFormat,
  });
}

function extractMessageContent(envelope: unknown): { content: string; model?: string; finishReason?: string } {
  if (!envelope || typeof envelope !== "object") {
    throw new LlmError("INVALID_RESPONSE", "Провайдер вернул неожиданный ответ.", { retryable: true });
  }

  const data = envelope as {
    model?: unknown;
    choices?: Array<{
      finish_reason?: unknown;
      message?: { content?: unknown };
    }>;
  };
  const choice = data.choices?.[0];
  const content = choice?.message?.content;

  if (typeof content !== "string" || content.trim().length === 0) {
    throw new LlmError("INVALID_RESPONSE", "Модель вернула пустой ответ.", { retryable: true });
  }

  return {
    content,
    model: typeof data.model === "string" && data.model.length > 0 ? data.model : undefined,
    finishReason: typeof choice?.finish_reason === "string" ? choice.finish_reason : undefined,
  };
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Один вызов модели с ограничением по времени. Ретраи и разбор ответа — в summarizeMeeting.
 */
async function requestModel(
  transcript: string,
  config: LlmConfig,
  timeoutMs: number,
  deps: Required<Pick<SummarizeDeps, "fetchImpl">>,
): Promise<MeetingResult & { model?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
      "User-Agent": "protokol/1.0",
    };
    if (config.sessionId) {
      headers["x-opencode-session"] = config.sessionId;
    }

    let response: Response;
    try {
      response = await deps.fetchImpl(`${config.baseUrl}/chat/completions`, {
        method: "POST",
        headers,
        body: makeRequestBody(transcript, config),
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        throw new LlmError("TIMEOUT", "Модель не ответила вовремя.", { retryable: true });
      }
      const message = error instanceof Error ? error.message : "Сетевая ошибка";
      throw new LlmError("NETWORK", `Не удалось связаться с моделью: ${message}`, { retryable: true });
    }

    const rawBody = await response.text();
    if (!response.ok) {
      throw classifyHttpError(response.status);
    }

    let envelope: unknown;
    try {
      envelope = JSON.parse(rawBody);
    } catch {
      throw new LlmError("INVALID_RESPONSE", "Провайдер вернул не JSON.", { retryable: true });
    }

    const { content, model, finishReason } = extractMessageContent(envelope);
    if (finishReason === "length") {
      throw new LlmError("INVALID_RESPONSE", "Ответ модели оборвался по лимиту токенов.", {
        retryable: true,
      });
    }

    let result: MeetingResult;
    try {
      result = parseMeetingOutput(content);
    } catch {
      throw new LlmError("INVALID_RESPONSE", "Ответ модели не прошёл проверку схемы.", {
        retryable: true,
      });
    }

    // Пустое резюме — служебный сигнал «в расшифровке нет содержания», а не успешный протокол.
    if (result.summary.length === 0) {
      throw new LlmError("INSUFFICIENT_CONTENT", "В расшифровке недостаточно содержания для протокола.");
    }

    return { ...result, model };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Основной сценарий: до 3 попыток (2 автоматических ретрая) на сеть, 429/5xx и
 * некорректный JSON. Ошибки конфигурации и 4xx не повторяем.
 */
export async function summarizeMeeting(
  transcript: string,
  config: LlmConfig,
  deps: SummarizeDeps = {},
): Promise<SummarizeSuccess> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const sleep = deps.sleep ?? defaultSleep;
  const now = deps.now ?? Date.now;
  const startedAt = now();
  const deadline = startedAt + TOTAL_BUDGET_MS;

  let lastError: LlmError | null = null;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const remaining = deadline - now();
    if (attempt > 0 && remaining < 1_500) break;

    if (attempt > 0) {
      const delay = Math.min(RETRY_BASE_DELAY_MS * attempt, Math.max(0, remaining - 1_000));
      if (delay > 0) await sleep(delay);
    }

    try {
      const result = await requestModel(
        transcript,
        config,
        Math.min(config.timeoutMs, Math.max(1_000, deadline - now())),
        { fetchImpl },
      );

      return {
        summary: result.summary,
        tasks: result.tasks,
        meta: {
          model: result.model ?? config.model,
          durationMs: Math.max(0, now() - startedAt),
        },
      };
    } catch (error) {
      const llmError =
        error instanceof LlmError
          ? error
          : new LlmError("NETWORK", "Неизвестная ошибка при обращении к модели.", { retryable: true });
      llmError.attempts = attempt + 1;
      lastError = llmError;

      if (!llmError.retryable) throw llmError;
    }
  }

  throw lastError ?? new LlmError("UPSTREAM", "Не удалось получить ответ модели.");
}
