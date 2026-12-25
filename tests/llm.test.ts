import { afterEach, describe, expect, it, vi } from "vitest";

import { mapLlmError } from "../lib/errors";
import {
  LlmError,
  MAX_ATTEMPTS,
  readLlmConfig,
  summarizeMeeting,
  type LlmConfig,
} from "../lib/llm";

const config: LlmConfig = {
  baseUrl: "https://llm.test/v1",
  apiKey: "secret-key",
  model: "deepseek-test",
  sessionId: "session-1",
  jsonMode: "json_schema",
  timeoutMs: 5_000,
};

const validContent = JSON.stringify({
  summary: "Договорились выпустить первую версию в пятницу.",
  tasks: [
    { task: "Подготовить макет", assignee: "Аня", due: null },
    { task: "Проверить форму", assignee: "Борис", due: null },
  ],
});

function completionResponse(content: string, init: ResponseInit = {}, model = "deepseek-test") {
  return new Response(
    JSON.stringify({
      model,
      choices: [{ finish_reason: "stop", message: { content } }],
    }),
    { status: 200, headers: { "content-type": "application/json" }, ...init },
  );
}

function mockFetchSequence(responses: Array<Response | Error>) {
  const queue = [...responses];
  return vi.fn(async () => {
    const next = queue.shift();
    if (!next) throw new Error("Неожиданный лишний запрос");
    if (next instanceof Error) throw next;
    return next;
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("readLlmConfig", () => {
  it("throws CONFIG when required variables are missing", () => {
    for (const env of [{}, { LLM_BASE_URL: "x" }, { LLM_BASE_URL: "x", LLM_API_KEY: "k" }]) {
      try {
        readLlmConfig(env);
        throw new Error("ожидалась ошибка");
      } catch (error) {
        expect(error).toBeInstanceOf(LlmError);
        expect((error as LlmError).code).toBe("CONFIG");
      }
    }
  });

  it("reads defaults and normalizes base URL / json mode", () => {
    const result = readLlmConfig({
      LLM_BASE_URL: "https://llm.test/v1///",
      LLM_API_KEY: " key ",
      LLM_MODEL: " model ",
      LLM_JSON_MODE: "json_object",
      LLM_TIMEOUT_MS: "999999",
    });

    expect(result).toEqual({
      baseUrl: "https://llm.test/v1",
      apiKey: "key",
      model: "model",
      jsonMode: "json_object",
      timeoutMs: 55_000,
      sessionId: undefined,
    });
  });
});

describe("summarizeMeeting", () => {
  it("sends the expected request and returns parsed tasks", async () => {
    const fetchMock = mockFetchSequence([completionResponse(validContent)]);
    const sleep = vi.fn(async () => {});
    let now = 1000;

    const result = await summarizeMeeting("Договорились выпустить первую версию в пятницу.", config, {
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleep,
      now: () => {
        now += 100;
        return now;
      },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://llm.test/v1/chat/completions");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer secret-key",
      "Content-Type": "application/json",
      "x-opencode-session": "session-1",
    });
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("deepseek-test");
    expect(body.response_format).toEqual({
      type: "json_schema",
      json_schema: expect.objectContaining({ name: "meeting_result", strict: true }),
    });
    expect(body.messages[0].role).toBe("system");
    expect(body.messages[1].content).toContain("Договорились выпустить первую версию");
    expect(result.summary).toBe("Договорились выпустить первую версию в пятницу.");
    expect(result.tasks).toHaveLength(2);
    expect(result.meta.model).toBe("deepseek-test");
    expect(result.meta.durationMs).toBeGreaterThanOrEqual(0);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("uses json_object mode when configured", async () => {
    const fetchMock = mockFetchSequence([completionResponse(validContent)]);
    await summarizeMeeting("Текст", { ...config, jsonMode: "json_object" }, {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.response_format).toEqual({ type: "json_object" });
  });

  it("retries transient 5xx and succeeds on the second attempt", async () => {
    const fetchMock = mockFetchSequence([
      new Response("upstream failure", { status: 503 }),
      completionResponse(validContent),
    ]);
    const sleep = vi.fn(async () => {});

    const result = await summarizeMeeting("Текст", config, {
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleep,
    });

    expect(result.tasks).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it("retries 429 and network errors", async () => {
    const fetchMock = mockFetchSequence([
      new Response("rate limited", { status: 429 }),
      new TypeError("fetch failed"),
      completionResponse(validContent),
    ]);
    const sleep = vi.fn(async () => {});

    const result = await summarizeMeeting("Текст", config, {
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleep,
    });

    expect(result.tasks).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it("retries malformed JSON output, then succeeds", async () => {
    const fetchMock = mockFetchSequence([
      completionResponse("{not json"),
      completionResponse(validContent),
    ]);
    const sleep = vi.fn(async () => {});

    const result = await summarizeMeeting("Текст", config, {
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleep,
    });

    expect(result.summary).toBe("Договорились выпустить первую версию в пятницу.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("treats empty content and truncated output as invalid and returns INVALID_RESPONSE after all attempts", async () => {
    const fetchMock = mockFetchSequence([
      completionResponse("   "),
      new Response(
        JSON.stringify({ choices: [{ finish_reason: "length", message: { content: "{}" } }] }),
        { status: 200 },
      ),
      completionResponse(JSON.stringify({ summary: "Итог." })),
    ]);
    const sleep = vi.fn(async () => {});

    await expect(
      summarizeMeeting("Текст", config, {
        fetchImpl: fetchMock as unknown as typeof fetch,
        sleep,
      }),
    ).rejects.toMatchObject({ code: "INVALID_RESPONSE", attempts: MAX_ATTEMPTS });

    expect(fetchMock).toHaveBeenCalledTimes(MAX_ATTEMPTS);
  });

  it("turns the empty-summary sentinel into non-retryable INSUFFICIENT_CONTENT with a single fetch", async () => {
    for (const content of [
      JSON.stringify({ summary: "", tasks: [] }),
      JSON.stringify({ summary: "  \n\t ", tasks: [] }),
    ]) {
      const fetchMock = mockFetchSequence([completionResponse(content)]);
      const sleep = vi.fn(async () => {});

      await expect(
        summarizeMeeting("Алло, слышно? Всем привет.", config, {
          fetchImpl: fetchMock as unknown as typeof fetch,
          sleep,
        }),
      ).rejects.toMatchObject({ code: "INSUFFICIENT_CONTENT", retryable: false, attempts: 1 });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(sleep).not.toHaveBeenCalled();
    }
  });

  it("does not retry auth errors", async () => {
    const fetchMock = mockFetchSequence([new Response("unauthorized", { status: 401 })]);
    const sleep = vi.fn(async () => {});

    await expect(
      summarizeMeeting("Текст", config, {
        fetchImpl: fetchMock as unknown as typeof fetch,
        sleep,
      }),
    ).rejects.toMatchObject({ code: "UPSTREAM_AUTH", attempts: 1 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("does not retry a 400 from the provider", async () => {
    const fetchMock = mockFetchSequence([new Response("bad request", { status: 400 })]);
    await expect(
      summarizeMeeting("Текст", config, {
        fetchImpl: fetchMock as unknown as typeof fetch,
        sleep: async () => {},
      }),
    ).rejects.toMatchObject({ code: "UPSTREAM_REJECTED", retryable: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns TIMEOUT after repeated aborted requests", async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });

    await expect(
      summarizeMeeting("Текст", { ...config, timeoutMs: 15 }, {
        fetchImpl: fetchMock as unknown as typeof fetch,
        sleep: async () => {},
      }),
    ).rejects.toMatchObject({ code: "TIMEOUT", attempts: 3 });

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe("mapLlmError", () => {
  it.each([
    ["TIMEOUT", 504, "TIMEOUT"],
    ["RATE_LIMIT", 503, "RATE_LIMIT"],
    ["INVALID_RESPONSE", 502, "INVALID_RESPONSE"],
    ["INSUFFICIENT_CONTENT", 422, "INSUFFICIENT_CONTENT"],
    ["CONFIG", 503, "CONFIG"],
    ["UPSTREAM_AUTH", 503, "CONFIG"],
    ["UPSTREAM_REJECTED", 503, "CONFIG"],
    ["NETWORK", 502, "UPSTREAM"],
    ["UPSTREAM", 502, "UPSTREAM"],
  ] as const)("maps %s to HTTP %i (%s)", (code, status, expectedCode) => {
    expect(mapLlmError(new LlmError(code, "internal"))).toMatchObject({
      status,
      code: expectedCode,
    });
  });

  it("maps the insufficient-content sentinel to HTTP 422 with the exact user message", () => {
    expect(mapLlmError(new LlmError("INSUFFICIENT_CONTENT", "internal"))).toEqual({
      status: 422,
      code: "INSUFFICIENT_CONTENT",
      message: "Не удалось выделить содержание встречи. Проверьте расшифровку.",
    });
  });

  it("maps unknown errors to a safe server error", () => {
    expect(mapLlmError(new Error("boom"))).toMatchObject({ status: 500, code: "SERVER_ERROR" });
  });
});
