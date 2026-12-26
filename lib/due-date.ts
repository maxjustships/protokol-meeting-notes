export type CalendarDate = {
  year: number;
  month: number;
  day: number;
};

export const DEFAULT_TIME_ZONE = "Europe/Moscow";

const DAY_MS = 86_400_000;

const MONTH_WORD =
  "(январ[а-я]*|феврал[а-я]*|март[а-я]*|апрел[а-я]*|ма[йя][а-я]*|июн[а-я]*|июл[а-я]*|август[а-я]*|сентябр[а-я]*|октябр[а-я]*|ноябр[а-я]*|декабр[а-я]*)";

const MONTH_DATE_RE = new RegExp(
  `(?:^|\\D)(\\d{1,2})(?:\\s*[-–]?\\s*(?:го|ое|е))?\\s+${MONTH_WORD}(?:\\s+(\\d{4}))?(?:\\D|$)`,
);

const MONTH_END_RE = new RegExp(
  `конц[а-я]*\\s+${MONTH_WORD}(?:\\s+(\\d{4}))?`,
);

const WEEKDAY_PATTERNS: Array<{ pattern: RegExp; weekday: number }> = [
  { pattern: /понедельник/, weekday: 1 },
  { pattern: /вторник/, weekday: 2 },
  { pattern: /сред[ауые]|средой/, weekday: 3 },
  { pattern: /четверг/, weekday: 4 },
  { pattern: /пятниц/, weekday: 5 },
  { pattern: /суббот/, weekday: 6 },
  { pattern: /воскресень/, weekday: 0 },
];

const NUMBER_WORDS: Record<string, number> = {
  один: 1,
  одна: 1,
  одну: 1,
  одного: 1,
  два: 2,
  две: 2,
  двух: 2,
  пару: 2,
  три: 3,
  трех: 3,
  четыре: 4,
  четырех: 4,
  пять: 5,
  пяти: 5,
  шесть: 6,
  шести: 6,
  семь: 7,
  семи: 7,
  восемь: 8,
  восьми: 8,
  девять: 9,
  девяти: 9,
  десять: 10,
  десяти: 10,
  одиннадцать: 11,
  двенадцать: 12,
};

function toEpochDay(date: CalendarDate): number {
  return Math.floor(Date.UTC(date.year, date.month - 1, date.day) / DAY_MS);
}

function fromEpochDay(day: number): CalendarDate {
  const date = new Date(day * DAY_MS);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

function isoFromEpoch(day: number): string {
  const date = fromEpochDay(day);
  return `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

function isValidDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addDays(epochDay: number, days: number): number {
  return epochDay + days;
}

function addMonthsClamped(epochDay: number, months: number): number {
  const date = fromEpochDay(epochDay);
  const totalMonths = date.year * 12 + (date.month - 1) + months;
  const year = Math.floor(totalMonths / 12);
  const month = ((totalMonths % 12) + 12) % 12 + 1;
  const day = Math.min(date.day, daysInMonth(year, month));
  return toEpochDay({ year, month, day });
}

function weekday(epochDay: number): number {
  return new Date(epochDay * DAY_MS).getUTCDay();
}

function mondayOfWeek(epochDay: number): number {
  return epochDay - ((weekday(epochDay) + 6) % 7);
}

function monthFromWord(word: string): number | null {
  const value = word.toLowerCase();
  if (value.startsWith("январ")) return 1;
  if (value.startsWith("феврал")) return 2;
  if (value.startsWith("март")) return 3;
  if (value.startsWith("апрел")) return 4;
  if (/^ма[йя]/.test(value)) return 5;
  if (value.startsWith("июн")) return 6;
  if (value.startsWith("июл")) return 7;
  if (value.startsWith("август")) return 8;
  if (value.startsWith("сентябр")) return 9;
  if (value.startsWith("октябр")) return 10;
  if (value.startsWith("ноябр")) return 11;
  if (value.startsWith("декабр")) return 12;
  return null;
}

function parseNumber(value: string | undefined): number | null {
  if (!value) return 1;
  const normalized = value.toLowerCase();
  if (/^\d+$/.test(normalized)) return Number(normalized);
  return NUMBER_WORDS[normalized] ?? null;
}

function dateWithOptionalYear(
  day: number,
  month: number,
  year: number | undefined,
  referenceEpoch: number,
): string | null {
  if (year !== undefined) {
    return isValidDate(year, month, day) ? isoFromEpoch(toEpochDay({ year, month, day })) : null;
  }

  const reference = fromEpochDay(referenceEpoch);
  for (let candidateYear = reference.year; candidateYear <= reference.year + 4; candidateYear += 1) {
    if (!isValidDate(candidateYear, month, day)) continue;
    const candidate = toEpochDay({ year: candidateYear, month, day });
    if (candidate >= referenceEpoch) return isoFromEpoch(candidate);
  }
  return null;
}

function parseAbsoluteDate(raw: string, referenceEpoch: number): string | null {
  const iso = /(?:^|\D)(\d{4})-(\d{1,2})-(\d{1,2})(?:\D|$)/.exec(raw);
  if (iso) {
    const parsed = dateWithOptionalYear(Number(iso[3]), Number(iso[2]), Number(iso[1]), referenceEpoch);
    if (parsed) return parsed;
  }

  const dotted = /(?:^|\D)(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})(?:\D|$)/.exec(raw);
  if (dotted) {
    const rawYear = Number(dotted[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const parsed = dateWithOptionalYear(Number(dotted[1]), Number(dotted[2]), year, referenceEpoch);
    if (parsed) return parsed;
  }

  const monthNamed = MONTH_DATE_RE.exec(raw);
  if (monthNamed) {
    const month = monthFromWord(monthNamed[2]);
    if (month) {
      const parsed = dateWithOptionalYear(
        Number(monthNamed[1]),
        month,
        monthNamed[3] ? Number(monthNamed[3]) : undefined,
        referenceEpoch,
      );
      if (parsed) return parsed;
    }
  }

  const dottedNoYear = /(?:^|\D)(\d{1,2})[./](\d{1,2})(?![./]\d)(?:\D|$)/.exec(raw);
  if (dottedNoYear) {
    const parsed = dateWithOptionalYear(
      Number(dottedNoYear[1]),
      Number(dottedNoYear[2]),
      undefined,
      referenceEpoch,
    );
    if (parsed) return parsed;
  }

  return null;
}

function parseRelativeInterval(raw: string, referenceEpoch: number): number | null {
  const through = /через\s+(?:([а-я0-9]+)\s+)?(день|дня|дней|неделю|недели|недель|месяц|месяца|месяцев|год|года|лет)/.exec(raw);
  if (through) {
    const amount = parseNumber(through[1]);
    if (amount !== null) {
      const unit = through[2];
      if (unit.startsWith("д")) return addDays(referenceEpoch, amount);
      if (unit.startsWith("недел")) return addDays(referenceEpoch, amount * 7);
      if (unit.startsWith("месяц")) return addMonthsClamped(referenceEpoch, amount);
      if (unit === "год" || unit === "года" || unit === "лет") {
        return addMonthsClamped(referenceEpoch, amount * 12);
      }
    }
  }

  const within = /в\s+течение\s+(?:([а-я0-9]+)\s+)?(рабочего\s+дня|дня|день|дней|недели|недель|месяца|месяцев)/.exec(raw);
  if (within) {
    const unit = within[2];
    if (unit === "рабочего дня" || ((unit === "дня" || unit === "день") && !within[1])) {
      return referenceEpoch;
    }
    const amount = parseNumber(within[1]);
    if (amount !== null) {
      if (unit === "дня" || unit === "день" || unit === "дней") return addDays(referenceEpoch, amount);
      if (unit.startsWith("недел")) return addDays(referenceEpoch, amount * 7);
      if (unit.startsWith("месяц")) return addMonthsClamped(referenceEpoch, amount);
    }
  }

  return null;
}

function parseBoundary(raw: string, referenceEpoch: number): string | null {
  const workWeek = /конц[а-я]*\s+(?:(этой|текущей|следующей)\s+)?рабоч[а-я]*\s+недел/.exec(raw);
  if (workWeek) {
    const monday = mondayOfWeek(referenceEpoch);
    const isNext = !!workWeek[1] && workWeek[1].startsWith("следующ");
    if (isNext) return isoFromEpoch(monday + 11);
    const day = weekday(referenceEpoch);
    return isoFromEpoch(monday + (day === 0 || day === 6 ? 11 : 4));
  }

  const week = /конц[а-я]*\s+(?:(этого|этой|текущего|текущей|следующего|следующей)\s+)?недел/.exec(raw);
  if (week) {
    const monday = mondayOfWeek(referenceEpoch);
    const isNext = !!week[1] && week[1].startsWith("следующ");
    return isoFromEpoch(monday + (isNext ? 13 : 6));
  }

  const month = /конц[а-я]*\s+(?:(этого|текущего|следующего)\s+)?месяц[а-я]*/.exec(raw);
  if (month) {
    const reference = fromEpochDay(referenceEpoch);
    let year = reference.year;
    let monthNumber = reference.month;
    if (month[1]?.startsWith("следующ")) {
      monthNumber += 1;
      if (monthNumber > 12) {
        monthNumber = 1;
        year += 1;
      }
    }
    return isoFromEpoch(toEpochDay({ year, month: monthNumber, day: daysInMonth(year, monthNumber) }));
  }

  const namedMonth = MONTH_END_RE.exec(raw);
  if (namedMonth) {
    const monthNumber = monthFromWord(namedMonth[1]);
    if (monthNumber) {
      if (namedMonth[2]) {
        const year = Number(namedMonth[2]);
        return isoFromEpoch(toEpochDay({ year, month: monthNumber, day: daysInMonth(year, monthNumber) }));
      }
      const reference = fromEpochDay(referenceEpoch);
      let year = reference.year;
      let end = toEpochDay({ year, month: monthNumber, day: daysInMonth(year, monthNumber) });
      if (end < referenceEpoch) {
        year += 1;
        end = toEpochDay({ year, month: monthNumber, day: daysInMonth(year, monthNumber) });
      }
      return isoFromEpoch(end);
    }
  }

  const year = /конц[а-я]*\s+(?:(этого|текущего|следующего)\s+)?(?:(\d{4})\s+)?год[а-я]*/.exec(raw);
  if (year) {
    const reference = fromEpochDay(referenceEpoch);
    const targetYear = year[2]
      ? Number(year[2])
      : reference.year + (year[1]?.startsWith("следующ") ? 1 : 0);
    return isoFromEpoch(toEpochDay({ year: targetYear, month: 12, day: 31 }));
  }

  const quarter = /конц[а-я]*\s+(?:(этого|текущего|следующего)\s+)?квартал[а-я]*/.exec(raw);
  if (quarter) {
    const reference = fromEpochDay(referenceEpoch);
    let index = Math.floor((reference.month - 1) / 3);
    if (quarter[1]?.startsWith("следующ")) index += 1;
    const targetYear = reference.year + Math.floor(index / 4);
    const targetQuarter = ((index % 4) + 4) % 4;
    const endMonth = targetQuarter * 3 + 3;
    return isoFromEpoch(
      toEpochDay({ year: targetYear, month: endMonth, day: daysInMonth(targetYear, endMonth) }),
    );
  }

  const day = /конц[а-я]*\s+(?:(следующего|этого|текущего)\s+)?(?:рабочего\s+)?дня/.exec(raw);
  if (day) {
    const offset = day[1] === "следующего" ? 1 : 0;
    return isoFromEpoch(referenceEpoch + offset);
  }

  return null;
}

function parseWeekday(raw: string, referenceEpoch: number): string | null {
  const match = WEEKDAY_PATTERNS.find(({ pattern }) => pattern.test(raw));
  if (!match) return null;

  const nextWeek = /следующ[а-я]*/.test(raw);
  if (nextWeek) {
    const monday = mondayOfWeek(referenceEpoch);
    const targetOffset = (match.weekday + 6) % 7;
    return isoFromEpoch(monday + 7 + targetOffset);
  }

  const offset = (match.weekday - weekday(referenceEpoch) + 7) % 7;
  return isoFromEpoch(referenceEpoch + offset);
}

function parseOrdinalDay(raw: string, referenceEpoch: number): string | null {
  const match = /(?:^|\D)(\d{1,2})\s*(?:-?\s*(?:го|ое)|числ[а-я]*)(?:\D|$)/.exec(raw);
  if (!match) return null;

  const day = Number(match[1]);
  if (day < 1 || day > 31) return null;

  const reference = fromEpochDay(referenceEpoch);
  for (let offset = 0; offset < 3; offset += 1) {
    const totalMonths = reference.year * 12 + (reference.month - 1) + offset;
    const year = Math.floor(totalMonths / 12);
    const month = (totalMonths % 12) + 1;
    if (!isValidDate(year, month, day)) continue;
    const candidate = toEpochDay({ year, month, day });
    if (candidate >= referenceEpoch) return isoFromEpoch(candidate);
  }

  return null;
}

export function resolveDueDate(due: string | null | undefined, reference: CalendarDate): string | null {
  if (typeof due !== "string") return null;
  const raw = due.toLowerCase().replace(/ё/g, "е").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  if (!raw) return null;
  if (/(?:^|\s)или(?:\s|$)/.test(raw) || /не\s+раньше/.test(raw)) return null;

  const referenceEpoch = toEpochDay(reference);

  const absolute = parseAbsoluteDate(raw, referenceEpoch);
  if (absolute) return absolute;

  const relative = parseRelativeInterval(raw, referenceEpoch);
  if (relative !== null) return isoFromEpoch(relative);

  if (/послезавтра/.test(raw)) return isoFromEpoch(referenceEpoch + 2);
  if (/завтра/.test(raw)) return isoFromEpoch(referenceEpoch + 1);
  if (/сегодня|сегодняшн/.test(raw)) return isoFromEpoch(referenceEpoch);

  const boundary = parseBoundary(raw, referenceEpoch);
  if (boundary) return boundary;

  const weekdayResult = parseWeekday(raw, referenceEpoch);
  if (weekdayResult) return weekdayResult;

  if (
    /(?:^|\s)(?:до|к|после|в|на)\s+(?:обед[а-я]*|вечер[а-я]*|утр[а-я]*|полд[а-я]*)/.test(raw) ||
    /\d{1,2}:\d{2}/.test(raw) ||
    /(?:до|к)\s+\d{1,2}\s*час/.test(raw)
  ) {
    return isoFromEpoch(referenceEpoch);
  }

  const ordinal = parseOrdinalDay(raw, referenceEpoch);
  if (ordinal) return ordinal;

  return null;
}

export function normalizeTimeZone(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_TIME_ZONE;
  const candidate = value.trim();
  if (!candidate || candidate.length > 64) return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format(new Date(0));
    return candidate;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

export function todayInTimeZone(now: Date, timeZone: string = DEFAULT_TIME_ZONE): CalendarDate {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  } catch {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  }

  const parts = formatter.formatToParts(now);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);

  return { year: read("year"), month: read("month"), day: read("day") };
}

export function formatDueDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : iso;
}

/** Не показываем дату рядом с due, если она уже записана в самом сроке. */
export function shouldShowResolvedDate(due: string, dueDate: string): boolean {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueDate);
  if (!parts) return false;
  const display = `${parts[3]}.${parts[2]}.${parts[1]}`;
  const normalized = due.toLowerCase();
  if (normalized.includes(dueDate) || normalized.includes(display)) return false;

  const year = Number(parts[1]);
  const month = Number(parts[2]);
  const monthStems = [
    "январ",
    "феврал",
    "март",
    "апрел",
    "",
    "июн",
    "июл",
    "август",
    "сентябр",
    "октябр",
    "ноябр",
    "декабр",
  ];
  const mentionsMonth =
    month === 5 ? /ма[йя]/.test(normalized) : normalized.includes(monthStems[month - 1]);
  if (mentionsMonth && normalized.includes(String(year))) return false;

  return true;
}
