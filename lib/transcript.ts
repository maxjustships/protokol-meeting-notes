export const MAX_TRANSCRIPT_CHARS = 20_000;

export type TranscriptValidation =
  | { ok: true; text: string }
  | { ok: false; code: "EMPTY_INPUT" | "TOO_LONG" | "BAD_REQUEST"; message: string };

export function formatNumber(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function validateTranscript(raw: unknown): TranscriptValidation {
  if (typeof raw !== "string") {
    return {
      ok: false,
      code: "BAD_REQUEST",
      message: "Передайте текст встречи в поле text.",
    };
  }

  const text = raw.trim();

  if (text.length === 0) {
    return {
      ok: false,
      code: "EMPTY_INPUT",
      message: "Вставьте текст встречи, чтобы составить протокол.",
    };
  }

  if (raw.length > MAX_TRANSCRIPT_CHARS) {
    const excess = raw.length - MAX_TRANSCRIPT_CHARS;
    return {
      ok: false,
      code: "TOO_LONG",
      message: `Текст занимает ${formatNumber(raw.length)} знаков — максимум ${formatNumber(
        MAX_TRANSCRIPT_CHARS,
      )}. Сократите расшифровку на ${formatNumber(excess)} ${pluralize(
        excess,
        "знак",
        "знака",
        "знаков",
      )}.`,
    };
  }

  return { ok: true, text };
}

export function pluralize(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
