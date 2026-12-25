import { describe, expect, it } from "vitest";

import {
  formatDuration,
  formatOnlyTasksText,
  formatProtocolMarkdown,
  formatProtocolText,
  formatTasksText,
  makeDownloadFilename,
} from "../lib/format";
import type { MeetingResult } from "../lib/types";

const withTasks: MeetingResult = {
  summary: "Команда договорилась выпустить первую версию в пятницу.",
  tasks: [
    { task: "Подготовить макет", assignee: "Аня", due: null },
    { task: "Проверить форму", assignee: "Борис", due: "к пятнице" },
    { task: "Проверить аналитику", assignee: null, due: null },
  ],
};

const withoutTasks: MeetingResult = {
  summary: "Обсудили итоги квартала и решили не менять цены.",
  tasks: [],
};

describe("formatProtocolText", () => {
  it("formats both sections and omits empty metadata", () => {
    expect(formatProtocolText(withTasks)).toBe(
      [
        "Резюме встречи",
        "Команда договорилась выпустить первую версию в пятницу.",
        "",
        "Задачи",
        "1. Подготовить макет — Аня",
        "2. Проверить форму — Борис (к пятнице)",
        "3. Проверить аналитику",
      ].join("\n"),
    );
  });

  it("states explicitly when there are no tasks", () => {
    expect(formatProtocolText(withoutTasks)).toBe(
      [
        "Резюме встречи",
        "Обсудили итоги квартала и решили не менять цены.",
        "",
        "Задачи",
        "На встрече не обсуждали задачи.",
      ].join("\n"),
    );
  });

  it("formats tasks-only copy without the summary", () => {
    expect(formatOnlyTasksText(withTasks)).toBe(
      [
        "Задачи",
        "",
        "1. Подготовить макет — Аня",
        "2. Проверить форму — Борис (к пятнице)",
        "3. Проверить аналитику",
      ].join("\n"),
    );
    expect(formatOnlyTasksText(withoutTasks)).toBe("Задачи\n\nНа встрече не обсуждали задачи.");
    expect(formatTasksText(withoutTasks.tasks)).toBe("На встрече не обсуждали задачи.");
  });

  it("formats markdown with bold task titles", () => {
    const markdown = formatProtocolMarkdown(withTasks);
    expect(markdown).toContain("# Протокол встречи");
    expect(markdown).toContain("## Резюме встречи");
    expect(markdown).toContain("## Задачи");
    expect(markdown).toContain("1. **Подготовить макет** — Аня");
    expect(markdown).toContain("2. **Проверить форму** — Борис (к пятнице)");
  });

  it("keeps the no-tasks message in markdown", () => {
    expect(formatProtocolMarkdown(withoutTasks)).toContain("На встрече не обсуждали задачи.");
  });
});

describe("formatDuration", () => {
  it("formats sub-second, seconds and minutes", () => {
    expect(formatDuration(420)).toBe("меньше секунды");
    expect(formatDuration(1840)).toBe("1,8 с");
    expect(formatDuration(12_300)).toBe("12,3 с");
    expect(formatDuration(65_000)).toBe("1 мин 5 с");
    expect(formatDuration(120_000)).toBe("2 мин");
  });
});

describe("makeDownloadFilename", () => {
  it("is stable and date-based", () => {
    expect(makeDownloadFilename(new Date(2026, 11, 25))).toBe("protokol-vstrechi-2026-12-25.md");
  });
});
