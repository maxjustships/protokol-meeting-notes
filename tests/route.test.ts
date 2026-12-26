import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "../app/api/summarize/route";

const validModelResponse = {
  model: "deepseek-test",
  choices: [
    {
      finish_reason: "stop",
      message: {
        content: JSON.stringify({
          summary: "Команда договорилась выпустить первую версию в пятницу.",
          tasks: [
            { task: "Подготовить макет", assignee: "Аня", due: null },
            { task: "Проверить форму", assignee: "Борис", due: null },
          ],
        }),
      },
    },
  ],
};

function jsonRequest(body: unknown, raw = false) {
  return new Request("http://localhost/api/summarize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw ? String(body) : JSON.stringify(body),
  });
}

function mockModel(payload: unknown = validModelResponse, status = 200) {
  const fetchMock = vi.fn(async () =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.stubEnv("LLM_BASE_URL", "https://llm.test/v1");
  vi.stubEnv("LLM_API_KEY", "test-key");
  vi.stubEnv("LLM_MODEL", "deepseek-test");
  vi.stubEnv("LLM_SESSION_ID", "test-session");
  vi.stubEnv("LLM_JSON_MODE", "json_schema");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/summarize", () => {
  it("returns 400 for malformed JSON", async () => {
    const fetchMock = mockModel();
    const response = await POST(jsonRequest("{not-json", true));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "BAD_REQUEST" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["", "   ", "\n\t "])("rejects empty/whitespace input %j without calling the model", async (text) => {
    const fetchMock = mockModel();
    const response = await POST(jsonRequest({ text }));
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("EMPTY_INPUT");
    expect(body.error.message).toBe("Вставьте текст встречи, чтобы составить протокол.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects missing text and text over the limit", async () => {
    const fetchMock = mockModel();

    const missing = await POST(jsonRequest({}));
    expect(missing.status).toBe(400);
    expect(await missing.json()).toMatchObject({ error: { code: "BAD_REQUEST" } });

    const tooLong = await POST(jsonRequest({ text: "а".repeat(20_001) }));
    expect(tooLong.status).toBe(400);
    expect(await tooLong.json()).toMatchObject({ error: { code: "TOO_LONG" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns summary, tasks and meta for a valid request", async () => {
    const fetchMock = mockModel();
    const response = await POST(
      jsonRequest({ text: "Договорились выпустить первую версию в пятницу." }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body.summary).toBe("Команда договорилась выпустить первую версию в пятницу.");
    expect(body.tasks).toEqual([
      { task: "Подготовить макет", assignee: "Аня", due: null, dueDate: null },
      { task: "Проверить форму", assignee: "Борис", due: null, dueDate: null },
    ]);
    expect(body.meta).toMatchObject({ model: "deepseek-test" });
    expect(typeof body.meta.durationMs).toBe("number");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sentBody = String(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]?.body,
    );
    expect(sentBody).not.toContain("test-key");
  });

  it("resolves relative due dates relative to the client's today", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-26T20:00:00.000Z"));
      mockModel({
        model: "deepseek-test",
        choices: [
          {
            finish_reason: "stop",
            message: {
              content: JSON.stringify({
                summary: "Аня позвонит поставщику до четверга, отчёт нужен сегодня.",
                tasks: [
                  { task: "Позвонить поставщику", assignee: "Аня", due: "до четверга" },
                  { task: "Сдать отчёт", assignee: null, due: "сегодня" },
                ],
              }),
            },
          },
        ],
      });

      const response = await POST(
        jsonRequest({
          text: "Аня позвонит поставщику до четверга, отчёт нужен сегодня.",
          timeZone: "Asia/Almaty",
        }),
      );

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.tasks).toEqual([
        { task: "Позвонить поставщику", assignee: "Аня", due: "до четверга", dueDate: "2026-12-31" },
        { task: "Сдать отчёт", assignee: null, due: "сегодня", dueDate: "2026-12-27" },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns 422 with the insufficient-content message for the empty-summary sentinel", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const transcript = "Алло, слышно? Всем привет.";
    const fetchMock = mockModel({
      model: "deepseek-test",
      choices: [
        {
          finish_reason: "stop",
          message: { content: JSON.stringify({ summary: "", tasks: [] }) },
        },
      ],
    });

    const response = await POST(jsonRequest({ text: transcript }));

    expect(response.status).toBe(422);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      error: {
        code: "INSUFFICIENT_CONTENT",
        message: "Не удалось выделить содержание встречи. Проверьте расшифровку.",
      },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalled();
    const logged = consoleError.mock.calls.flat().map(String).join(" ");
    expect(logged).toContain("INSUFFICIENT_CONTENT");
    expect(logged).toContain("attempts=1");
    expect(logged).not.toContain(transcript);
  });

  it("maps provider auth failure to a friendly 503 and does not leak details", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = mockModel({ error: { message: "invalid api key test-key" } }, 401);

    const response = await POST(jsonRequest({ text: "Текст встречи." }));
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.code).toBe("CONFIG");
    expect(body.error.message).toBe("Сервис анализа временно недоступен. Попробуйте позже.");
    expect(JSON.stringify(body)).not.toContain("test-key");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalled();
  });

  it("maps config errors to a friendly 503 without calling the provider", async () => {
    vi.stubEnv("LLM_API_KEY", "");
    const fetchMock = mockModel();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await POST(jsonRequest({ text: "Текст встречи." }));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      error: { code: "CONFIG", message: "Сервис анализа временно недоступен. Попробуйте позже." },
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledWith("[api/summarize] configuration error");
  });

  it("retries 500 from the provider and returns the successful result", async () => {
    const responses = [
      new Response("temporary", { status: 500 }),
      new Response(JSON.stringify(validModelResponse), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    ];
    const fetchMock = vi.fn(async () => responses.shift() as Response);
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(jsonRequest({ text: "Текст встречи." }));
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
