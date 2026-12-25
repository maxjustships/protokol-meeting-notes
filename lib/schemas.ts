import { z } from "zod";

import type { MeetingResult } from "./types";

const EMPTY_MARKERS = /^(null|none|n\/a|нет|не указан[ао]?|не назначен[ао]?|—|-)$/i;

/**
 * Модель иногда отвечает пустой строкой или «не указан» вместо null.
 * Это не имя и не срок, поэтому честно превращаем такие значения в null.
 */
const nullableDetail = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (trimmed.length === 0 || EMPTY_MARKERS.test(trimmed)) return null;
  return trimmed;
}, z.string().min(1).max(160).nullable());

const taskSchema = z.strictObject({
  task: z.string().trim().min(1).max(500),
  assignee: nullableDetail,
  due: nullableDetail,
});

export const meetingResultSchema = z
  .strictObject({
    summary: z.string().trim().max(2000),
    tasks: z.array(taskSchema).max(40),
  })
  .superRefine((value, ctx) => {
    if (value.summary.length === 0 && value.tasks.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["summary"],
        message: "Пустое резюме допустимо только при пустом списке задач.",
      });
    }
  });

export class OutputParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OutputParseError";
  }
}

/**
 * Достаём JSON даже из markdown-ограждения ```json ... ```.
 * Текст ошибки не содержит ответ модели: его нельзя показывать пользователю.
 */
export function extractJson(raw: string): unknown {
  let text = raw.replace(/^\uFEFF/, "").trim();

  if (text.startsWith("```")) {
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }

  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        // ниже отдаём одну и ту же безопасную ошибку
      }
    }
  }

  throw new OutputParseError("Модель вернула не JSON.");
}

export function parseMeetingOutput(raw: string): MeetingResult {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new OutputParseError("Пустой ответ модели.");
  }

  const parsed = meetingResultSchema.safeParse(extractJson(raw));
  if (!parsed.success) {
    throw new OutputParseError("Ответ модели не соответствует схеме.");
  }

  return parsed.data;
}
