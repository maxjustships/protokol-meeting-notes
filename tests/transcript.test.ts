import { describe, expect, it } from "vitest";

import { MAX_TRANSCRIPT_CHARS, pluralize, validateTranscript } from "../lib/transcript";

describe("validateTranscript", () => {
  it("rejects an empty string", () => {
    expect(validateTranscript("")).toEqual({
      ok: false,
      code: "EMPTY_INPUT",
      message: "Вставьте текст встречи, чтобы составить протокол.",
    });
  });

  it.each(["   ", "\n\n\t ", "\u00A0\u00A0", " \r\n \t \u00A0"])(
    "rejects whitespace-only input: %j",
    (input) => {
      expect(validateTranscript(input)).toMatchObject({ ok: false, code: "EMPTY_INPUT" });
    },
  );

  it("rejects non-string values", () => {
    for (const value of [null, undefined, 42, {}, []]) {
      expect(validateTranscript(value)).toMatchObject({ ok: false, code: "BAD_REQUEST" });
    }
  });

  it("trims the valid transcript and keeps inner text", () => {
    const result = validateTranscript("  Договорились выпустить версию.  ");
    expect(result).toEqual({ ok: true, text: "Договорились выпустить версию." });
  });

  it("accepts exactly the maximum length", () => {
    const result = validateTranscript("а".repeat(MAX_TRANSCRIPT_CHARS));
    expect(result.ok).toBe(true);
  });

  it("rejects text one character over the limit with a readable message", () => {
    const result = validateTranscript("а".repeat(MAX_TRANSCRIPT_CHARS + 1));
    expect(result).toMatchObject({ ok: false, code: "TOO_LONG" });
    if (!result.ok) {
      expect(result.message).toContain("20 000");
      expect(result.message).toContain("на 1 знак");
    }
  });
});

describe("pluralize", () => {
  it.each([
    [1, "знак"],
    [2, "знака"],
    [5, "знаков"],
    [11, "знаков"],
    [21, "знак"],
    [24, "знака"],
  ])("formats %i correctly", (n, expected) => {
    expect(pluralize(n, "знак", "знака", "знаков")).toBe(expected);
  });
});
