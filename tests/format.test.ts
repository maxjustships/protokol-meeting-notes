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
    { task: "Проверить форму", assignee: "Борис", due: "к пятнице", dueDate: "2027-01-01" },
    { task: "Проверить аналитику", assignee: null, due: null },
  ],
};

const withoutTasks: MeetingResult = {
  summary: "Обсудили итоги квартала и решили не менять цены.",
  tasks: [],
};

describe("formatProtocolText", () => {
  it("formats both sections and flags missing metadata and resolved dates", () => {
    expect(formatProtocolText(withTasks)).toBe(
      [
        "Резюме встречи",
        "Команда договорилась выпустить первую версию в пятницу.",
        "",
        "Задачи",
        "1. Подготовить макет — Аня (срок не указан)",
        "2. Проверить форму — Борис (к пятнице, 01.01.2027)",
        "3. Проверить аналитику — без ответственного, без срока",
      ].join("\n"),
    );
  });

  it("formats a missing assignee with a due date and avoids duplicating explicit dates", () => {
    expect(
      formatTasksText([
        { task: "Отменить рассылку", assignee: null, due: "к пятнице", dueDate: "2027-01-01" },
        { task: "Проверить договор", assignee: "Аня", due: "до 15.01.2027", dueDate: "2027-01-15" },
      ]),
    ).toBe(
      [
        "1. Отменить рассылку — без ответственного (к пятнице, 01.01.2027)",
        "2. Проверить договор — Аня (до 15.01.2027)",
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
    expect(markdown).toContain("1. **Подготовить макет** — Аня (срок не указан)");
    expect(markdown).toContain("2. **Проверить форму** — Борис (к пятнице, 01.01.2027)");
    expect(markdown).toContain("3. **Проверить аналитику** — без ответственного, без срока");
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
