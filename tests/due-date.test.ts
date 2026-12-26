import { describe, expect, it } from "vitest";

import {
  formatDueDate,
  normalizeTimeZone,
  resolveDueDate,
  shouldShowResolvedDate,
  todayInTimeZone,
  type CalendarDate,
} from "../lib/due-date";

const saturday: CalendarDate = { year: 2026, month: 12, day: 26 };
const monday: CalendarDate = { year: 2026, month: 12, day: 28 };

describe("resolveDueDate", () => {
  it("returns null for empty and non-calendar deadlines", () => {
    expect(resolveDueDate(null, saturday)).toBeNull();
    expect(resolveDueDate("  ", saturday)).toBeNull();
    expect(resolveDueDate("до релиза", saturday)).toBeNull();
    expect(resolveDueDate("после согласования юристами", saturday)).toBeNull();
    expect(resolveDueDate("на следующей неделе", saturday)).toBeNull();
    expect(resolveDueDate("не раньше четверга", saturday)).toBeNull();
    expect(resolveDueDate("до четверга или пятницы", saturday)).toBeNull();
  });

  it("resolves weekdays from the reference date", () => {
    expect(resolveDueDate("до четверга", saturday)).toBe("2026-12-31");
    expect(resolveDueDate("к пятнице", saturday)).toBe("2027-01-01");
    expect(resolveDueDate("до среды", saturday)).toBe("2026-12-30");
    expect(resolveDueDate("во вторник", saturday)).toBe("2026-12-29");
    expect(resolveDueDate("в пятницу", saturday)).toBe("2027-01-01");
    expect(resolveDueDate("до понедельника", saturday)).toBe("2026-12-28");
  });

  it("treats the same weekday as today", () => {
    expect(resolveDueDate("до субботы", saturday)).toBe("2026-12-26");
  });

  it("counts «следующий» weekday as next calendar week", () => {
    expect(resolveDueDate("к следующей среде", saturday)).toBe("2026-12-30");
    expect(resolveDueDate("к следующей среде", monday)).toBe("2027-01-06");
    expect(resolveDueDate("к следующему вторнику", saturday)).toBe("2026-12-29");
    expect(resolveDueDate("к следующему вторнику", monday)).toBe("2027-01-05");
  });

  it("resolves today, tomorrow and day-relative phrases", () => {
    expect(resolveDueDate("сегодня", saturday)).toBe("2026-12-26");
    expect(resolveDueDate("на завтра", saturday)).toBe("2026-12-27");
    expect(resolveDueDate("послезавтра", saturday)).toBe("2026-12-28");
    expect(resolveDueDate("сегодня до шести", saturday)).toBe("2026-12-26");
    expect(resolveDueDate("завтра до обеда", saturday)).toBe("2026-12-27");
  });

  it("resolves week boundaries", () => {
    expect(resolveDueDate("до конца недели", saturday)).toBe("2026-12-27");
    expect(resolveDueDate("к концу недели", saturday)).toBe("2026-12-27");
    expect(resolveDueDate("до конца следующей недели", saturday)).toBe("2027-01-03");
    expect(resolveDueDate("к концу следующей недели", saturday)).toBe("2027-01-03");
    expect(resolveDueDate("до конца рабочей недели", saturday)).toBe("2027-01-01");
    expect(resolveDueDate("до конца следующей рабочей недели", monday)).toBe("2027-01-08");
  });

  it("resolves month, quarter and year boundaries", () => {
    expect(resolveDueDate("до конца месяца", saturday)).toBe("2026-12-31");
    expect(resolveDueDate("к концу следующего месяца", saturday)).toBe("2027-01-31");
    expect(resolveDueDate("до конца года", saturday)).toBe("2026-12-31");
    expect(resolveDueDate("до конца 2027 года", saturday)).toBe("2027-12-31");
    expect(resolveDueDate("до конца следующего года", saturday)).toBe("2027-12-31");
    expect(resolveDueDate("до конца квартала", { year: 2027, month: 2, day: 10 })).toBe("2027-03-31");
    expect(resolveDueDate("до конца следующего квартала", saturday)).toBe("2027-03-31");
    expect(resolveDueDate("к концу февраля", saturday)).toBe("2027-02-28");
    expect(resolveDueDate("до конца февраля", { year: 2027, month: 3, day: 1 })).toBe("2028-02-29");
  });

  it("resolves end-of-day phrases", () => {
    expect(resolveDueDate("до конца рабочего дня", saturday)).toBe("2026-12-26");
    expect(resolveDueDate("к концу дня", saturday)).toBe("2026-12-26");
    expect(resolveDueDate("до конца следующего дня", saturday)).toBe("2026-12-27");
    expect(resolveDueDate("сегодня до конца дня", saturday)).toBe("2026-12-26");
  });

  it("resolves explicit dates written as numbers or month names", () => {
    expect(resolveDueDate("до 15.01.2027", saturday)).toBe("2027-01-15");
    expect(resolveDueDate("до 2027-01-15", saturday)).toBe("2027-01-15");
    expect(resolveDueDate("до 15.01.27", saturday)).toBe("2027-01-15");
    expect(resolveDueDate("до 15.01", saturday)).toBe("2027-01-15");
    expect(resolveDueDate("к 15 января", saturday)).toBe("2027-01-15");
    expect(resolveDueDate("до 5 января 2027", saturday)).toBe("2027-01-05");
    expect(resolveDueDate("до 15 января", { year: 2027, month: 1, day: 10 })).toBe("2027-01-15");
    expect(resolveDueDate("до 15 января", { year: 2027, month: 1, day: 20 })).toBe("2028-01-15");
  });

  it("resolves day-of-month ordinals", () => {
    expect(resolveDueDate("до 15-го", saturday)).toBe("2027-01-15");
    expect(resolveDueDate("к 10 числу", { year: 2026, month: 12, day: 1 })).toBe("2026-12-10");
  });

  it("resolves relative intervals", () => {
    expect(resolveDueDate("через 3 дня", saturday)).toBe("2026-12-29");
    expect(resolveDueDate("через две недели", saturday)).toBe("2027-01-09");
    expect(resolveDueDate("через месяц", saturday)).toBe("2027-01-26");
    expect(resolveDueDate("через месяц", { year: 2027, month: 1, day: 31 })).toBe("2027-02-28");
    expect(resolveDueDate("в течение дня", saturday)).toBe("2026-12-26");
    expect(resolveDueDate("в течение 3 дней", saturday)).toBe("2026-12-29");
    expect(resolveDueDate("в течение недели", saturday)).toBe("2027-01-02");
  });

  it("resolves time-of-day phrases to the current date", () => {
    expect(resolveDueDate("до обеда", saturday)).toBe("2026-12-26");
    expect(resolveDueDate("к вечеру", saturday)).toBe("2026-12-26");
    expect(resolveDueDate("до 18:00", saturday)).toBe("2026-12-26");
  });
});

describe("time zones and date display", () => {
  it("normalizes time zones and falls back to Moscow", () => {
    expect(normalizeTimeZone("Asia/Almaty")).toBe("Asia/Almaty");
    expect(normalizeTimeZone("Invalid/Zone")).toBe("Europe/Moscow");
    expect(normalizeTimeZone(null)).toBe("Europe/Moscow");
  });

  it("gets today's calendar date in the requested time zone", () => {
    const now = new Date("2026-12-26T20:00:00.000Z");
    expect(todayInTimeZone(now, "Asia/Almaty")).toEqual({ year: 2026, month: 12, day: 27 });
    expect(todayInTimeZone(now, "Europe/Moscow")).toEqual({ year: 2026, month: 12, day: 26 });
    expect(todayInTimeZone(now, "Invalid/Zone")).toEqual({ year: 2026, month: 12, day: 26 });
  });

  it("formats ISO dates for people and avoids duplicate explicit dates", () => {
    expect(formatDueDate("2026-12-31")).toBe("31.12.2026");
    expect(shouldShowResolvedDate("до четверга", "2026-12-31")).toBe(true);
    expect(shouldShowResolvedDate("до 31.12.2026", "2026-12-31")).toBe(false);
    expect(shouldShowResolvedDate("до 2026-12-31", "2026-12-31")).toBe(false);
    expect(shouldShowResolvedDate("до 31 декабря 2026", "2026-12-31")).toBe(false);
    expect(shouldShowResolvedDate("до 31 декабря", "2026-12-31")).toBe(true);
  });
});
