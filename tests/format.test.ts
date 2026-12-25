import { describe, expect, it } from "vitest";

import {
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
    expect(formatTasksText(withoutTasks.tasks)).toBe("На встрече не обсуждали задачи.");
  });
});

describe("makeDownloadFilename", () => {
  it("is stable and date-based", () => {
    expect(makeDownloadFilename(new Date(2026, 11, 25))).toBe("protokol-vstrechi-2026-12-25.md");
  });
});
