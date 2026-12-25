import { describe, expect, it } from "vitest";

import { OutputParseError, extractJson, parseMeetingOutput } from "../lib/schemas";

const validOutput = JSON.stringify({
  summary: "Команда договорилась выпустить первую версию в пятницу.",
  tasks: [
    { task: "Подготовить макет", assignee: "Аня", due: null },
    { task: "Проверить форму", assignee: "Борис", due: null },
  ],
});

describe("parseMeetingOutput", () => {
  it("parses a valid response", () => {
    expect(parseMeetingOutput(validOutput)).toEqual({
      summary: "Команда договорилась выпустить первую версию в пятницу.",
      tasks: [
        { task: "Подготовить макет", assignee: "Аня", due: null },
        { task: "Проверить форму", assignee: "Борис", due: null },
      ],
    });
  });

  it("handles markdown code fences", () => {
    const fenced = "```json\n" + validOutput + "\n```";
    expect(parseMeetingOutput(fenced).tasks).toHaveLength(2);
  });

  it("extracts JSON surrounded by short prose", () => {
    expect(extractJson(`Вот результат:\n${validOutput}\nГотово.`)).toMatchObject({
      summary: expect.any(String),
    });
  });

  it("normalizes empty strings and placeholders in nullable fields to null", () => {
    const parsed = parseMeetingOutput(
      JSON.stringify({
        summary: "Итог.",
        tasks: [
          { task: "Проверить формы", assignee: "", due: "не указан" },
          { task: "Собрать отчёт", assignee: "—", due: "нет" },
          { task: "Позвонить клиенту", assignee: "не назначен", due: "null" },
        ],
      }),
    );

    expect(parsed.tasks.map((task) => [task.assignee, task.due])).toEqual([
      [null, null],
      [null, null],
      [null, null],
    ]);
  });

  it("keeps explicitly named assignees and deadlines", () => {
    const parsed = parseMeetingOutput(
      JSON.stringify({
        summary: "Итог.",
        tasks: [{ task: "Подготовить макет", assignee: "Аня", due: "к пятнице" }],
      }),
    );
    expect(parsed.tasks[0]).toEqual({
      task: "Подготовить макет",
      assignee: "Аня",
      due: "к пятнице",
    });
  });

  it("accepts an empty task list as a valid result", () => {
    const parsed = parseMeetingOutput(
      JSON.stringify({ summary: "Обсудили итоги квартала.", tasks: [] }),
    );
    expect(parsed.tasks).toEqual([]);
  });

  it("rejects a response without the tasks field instead of inventing []", () => {
    expect(() => parseMeetingOutput(JSON.stringify({ summary: "Итог." }))).toThrow(OutputParseError);
  });

  it("rejects a missing assignee or due field instead of treating it as null", () => {
    const missingAssignee = JSON.stringify({
      summary: "Итог.",
      tasks: [{ task: "Подготовить макет", due: null }],
    });
    const missingDue = JSON.stringify({
      summary: "Итог.",
      tasks: [{ task: "Подготовить макет", assignee: "Аня" }],
    });

    expect(() => parseMeetingOutput(missingAssignee)).toThrow(OutputParseError);
    expect(() => parseMeetingOutput(missingDue)).toThrow(OutputParseError);
  });

  it("rejects empty summary when there are tasks", () => {
    const cases = [
      { summary: "", tasks: [{ task: "Проверить формы", assignee: null, due: null }] },
      { summary: "   ", tasks: [{ task: "Проверить формы", assignee: null, due: null }] },
    ];

    for (const value of cases) {
      expect(() => parseMeetingOutput(JSON.stringify(value))).toThrow(OutputParseError);
    }
  });

  it("accepts the insufficient-content sentinel and trims whitespace summary", () => {
    expect(parseMeetingOutput(JSON.stringify({ summary: "", tasks: [] }))).toEqual({
      summary: "",
      tasks: [],
    });
    expect(parseMeetingOutput(JSON.stringify({ summary: "  \n\t ", tasks: [] }))).toEqual({
      summary: "",
      tasks: [],
    });
  });

  it("rejects empty task and extra fields even with the sentinel summary", () => {
    const cases = [
      { summary: "Итог.", tasks: [{ task: "  ", assignee: null, due: null }] },
      { summary: "Итог.", tasks: [], extra: true },
      { summary: "", tasks: [], extra: true },
      {
        summary: "Итог.",
        tasks: [{ task: "Сделать", assignee: null, due: null, priority: "high" }],
      },
    ];

    for (const value of cases) {
      expect(() => parseMeetingOutput(JSON.stringify(value))).toThrow(OutputParseError);
    }
  });

  it("rejects empty or non-JSON content", () => {
    for (const value of ["", "   ", "не json", "```json\n[]\n```"]) {
      expect(() => parseMeetingOutput(value)).toThrow(OutputParseError);
    }
  });
});
