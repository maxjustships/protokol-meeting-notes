import { NextResponse } from "next/server";

import { normalizeTimeZone, resolveDueDate, todayInTimeZone } from "@/lib/due-date";
import { mapLlmError } from "@/lib/errors";
import { LlmError, readLlmConfig, summarizeMeeting } from "@/lib/llm";
import { validateTranscript } from "@/lib/transcript";
import type { ApiErrorBody, ApiErrorCode } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(status: number, code: ApiErrorCode, message: string) {
  return NextResponse.json<ApiErrorBody>(
    { error: { code, message } },
    { status, headers: NO_STORE },
  );
}

export async function POST(request: Request) {
  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return errorResponse(400, "BAD_REQUEST", "Не удалось прочитать запрос. Обновите страницу и попробуйте ещё раз.");
  }

  const payloadObject =
    payload && typeof payload === "object"
      ? (payload as { text?: unknown; timeZone?: unknown })
      : null;

  const rawText = payloadObject ? payloadObject.text : undefined;

  const validation = validateTranscript(rawText);
  if (!validation.ok) {
    return errorResponse(400, validation.code, validation.message);
  }

  let config;
  try {
    config = readLlmConfig();
  } catch (error) {
    const mapped = mapLlmError(error);
    console.error("[api/summarize] configuration error");
    return errorResponse(mapped.status, mapped.code, mapped.message);
  }

  try {
    const result = await summarizeMeeting(validation.text, config);
    const timeZone = normalizeTimeZone(payloadObject?.timeZone);
    const today = todayInTimeZone(new Date(), timeZone);
    const tasks = result.tasks.map((task) => ({
      ...task,
      dueDate: resolveDueDate(task.due, today),
    }));
    return NextResponse.json({ ...result, tasks }, { status: 200, headers: NO_STORE });
  } catch (error) {
    const mapped = mapLlmError(error);
    // В логи попадают только код и число попыток — без текста встречи и ответа модели.
    console.error(
      "[api/summarize]",
      error instanceof LlmError ? error.code : "UNKNOWN",
      error instanceof LlmError ? `attempts=${error.attempts}` : "",
      error instanceof LlmError && error.status ? `status=${error.status}` : "",
    );
    return errorResponse(mapped.status, mapped.code, mapped.message);
  }
}
