/**
 * Проверка качества извлечения на живых примерах.
 * Запуск: npm run eval (нужен .env.local или переменные LLM_* в окружении).
 * Скрипт не печатает ключи и не сохраняет расшифровки.
 */
import { existsSync, readFileSync } from "node:fs";

import { LlmError, readLlmConfig, summarizeMeeting } from "../lib/llm";
import type { MeetingResult } from "../lib/types";

type Check = { label: string; ok: boolean; got?: string };
type EvalCase = {
  name: string;
  text: string;
  checks: (result: MeetingResult) => Check[];
};

function loadLocalEnv() {
  for (const file of [".env.local", ".dev.vars"]) {
    if (!existsSync(file)) continue;
    for (const rawLine of readFileSync(file, "utf8").split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
      if (!match) continue;
      const [, key, rawValue] = match;
      if (process.env[key]) continue;
      process.env[key] = rawValue.replace(/^["']|["']$/g, "");
    }
  }
}

const norm = (value: string | null | undefined) => (value ?? "").toLowerCase().replace(/ё/g, "е");
const byText = (result: MeetingResult, pattern: RegExp) =>
  result.tasks.find((task) => pattern.test(norm(task.task)));

const cases: EvalCase[] = [
  {
    name: "Пример из ТЗ: пятница — дата релиза, не срок задач",
    text: "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.",
    checks: (result) => {
      const tasks = result.tasks;
      const release = /пятниц|пятн/;
      const hasRelease = release.test(norm(result.summary));
      return [
        { label: "в резюме есть пятница", ok: hasRelease, got: result.summary },
        { label: "ровно 2 задачи", ok: tasks.length === 2, got: String(tasks.length) },
        {
          label: "пятница не стала сроком ни одной задачи",
          ok: tasks.every((task) => task.due === null),
          got: tasks.map((task) => task.due).join(", ") || "null",
        },
        {
          label: "ответственные: Аня и Борис",
          ok:
            tasks.some((task) => norm(task.assignee).includes("аня")) &&
            tasks.some((task) => norm(task.assignee).includes("борис")),
          got: tasks.map((task) => task.assignee).join(", "),
        },
      ];
    },
  },
  {
    name: "Сроки и ответственные только там, где прозвучали",
    text: "Созвон по запуску лендинга. Аня подготовит тексты к следующей среде. Борис соберёт вёрстку к пятнице. Нужно проверить формы на мобильных — срок и ответственного ещё не выбрали. Решили, что запуск состоится в конце месяца.",
    checks: (result) => {
      const textTask = byText(result, /текст/);
      const layoutTask = byText(result, /верст/);
      const formTask = byText(result, /форм/);
      return [
        {
          label: "в резюме есть запуск / конец месяца",
          ok: /запуск|лендинг|конец месяца/.test(norm(result.summary)),
          got: result.summary,
        },
        { label: "3 задачи", ok: result.tasks.length === 3, got: String(result.tasks.length) },
        {
          label: "Аня — тексты, срок «к следующей среде»",
          ok:
            !!textTask &&
            norm(textTask.assignee) === "аня" &&
            /сред/.test(norm(textTask.due)),
          got: JSON.stringify(textTask),
        },
        {
          label: "Борис — вёрстка, срок «к пятнице»",
          ok:
            !!layoutTask &&
            norm(layoutTask.assignee) === "борис" &&
            /пятниц/.test(norm(layoutTask.due)),
          got: JSON.stringify(layoutTask),
        },
        {
          label: "проверка форм без выдуманных ответственного и срока",
          ok: !!formTask && formTask.assignee === null && formTask.due === null,
          got: JSON.stringify(formTask),
        },
        {
          label: "пятница — срок только у вёрстки",
          ok:
            result.tasks.filter((task) => /пятниц/.test(norm(task.due))).length === 1,
          got: String(result.tasks.filter((task) => /пятниц/.test(norm(task.due))).length),
        },
      ];
    },
  },
  {
    name: "Задач не обсуждали — список пустой",
    text: "Обсудили итоги квартала. Выручка выросла на десять процентов, затраты остались на прежнем уровне. Команда согласилась, что текущая стратегия работает, и решила не менять цены до конца года. Отдельных поручений никто не давал, следующий созвон — в январе.",
    checks: (result) => [
      { label: "список задач пустой", ok: result.tasks.length === 0, got: String(result.tasks.length) },
      {
        label: "резюме про итоги квартала и цены",
        ok: /квартал|выручк|цен/.test(norm(result.summary)),
        got: result.summary,
      },
      { label: "резюме не пустое", ok: result.summary.trim().length >= 15 },
    ],
  },
  {
    name: "Релиз в пятницу не подменяет дедлайны задач",
    text: "Обсудили запуск. Релиз назначили на пятницу. Аня подготовит тексты к четвергу. Борис настроит аналитику до релиза. Новые разделы в этом релизе решили не делать.",
    checks: (result) => {
      const textTask = byText(result, /текст/);
      const analyticsTask = byText(result, /аналитик/);
      return [
        {
          label: "в резюме есть пятница и релиз",
          ok: /пятниц/.test(norm(result.summary)) && /релиз/.test(norm(result.summary)),
          got: result.summary,
        },
        { label: "ровно 2 задачи", ok: result.tasks.length === 2, got: String(result.tasks.length) },
        {
          label: "Аня — тексты к четвергу",
          ok: !!textTask && norm(textTask.assignee) === "аня" && /четверг/.test(norm(textTask.due)),
          got: JSON.stringify(textTask),
        },
        {
          label: "Борис — аналитика до релиза, без подмены на пятницу",
          ok:
            !!analyticsTask &&
            norm(analyticsTask.assignee) === "борис" &&
            /релиз/.test(norm(analyticsTask.due)) &&
            !/пятниц/.test(norm(analyticsTask.due)),
          got: JSON.stringify(analyticsTask),
        },
        {
          label: "пятница не стала сроком задач",
          ok: result.tasks.every((task) => !/пятниц/.test(norm(task.due))),
          got: result.tasks.map((task) => task.due).join(", ") || "null",
        },
      ];
    },
  },
];

function format(value: string, max = 140) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

async function main() {
  loadLocalEnv();
  const config = readLlmConfig();

  console.log("Eval «Протокол» — живая проверка извлечения");
  console.log(`Модель: ${config.model}, режим: ${config.jsonMode}\n`);

  let passedCases = 0;
  let passedChecks = 0;
  let totalChecks = 0;

  for (const testCase of cases) {
    const started = Date.now();
    try {
      const result = await summarizeMeeting(testCase.text, config);
      const checks = testCase.checks(result);
      const ok = checks.every((check) => check.ok);
      if (ok) passedCases += 1;
      passedChecks += checks.filter((check) => check.ok).length;
      totalChecks += checks.length;

      console.log(`${ok ? "✓" : "✗"} ${testCase.name} · ${Date.now() - started} мс · задач: ${result.tasks.length}`);
      for (const check of checks) {
        if (check.ok) {
          console.log(`   ✓ ${check.label}`);
        } else {
          console.log(`   ✗ ${check.label}${check.got ? ` → ${format(check.got)}` : ""}`);
        }
      }
      console.log(`   резюме: ${format(result.summary, 180)}\n`);
    } catch (error) {
      totalChecks += 1;
      console.log(`✗ ${testCase.name} · ${Date.now() - started} мс`);
      console.log(`   ошибка: ${error instanceof Error ? error.message : String(error)}\n`);
    }
  }

  console.log(`Итого: кейсов ${passedCases}/${cases.length}, проверок ${passedChecks}/${totalChecks}`);
  if (passedCases !== cases.length) process.exitCode = 1;
}

main().catch((error) => {
  if (error instanceof LlmError) {
    console.error(`Не удалось запустить eval: ${error.code} — ${error.message}`);
  } else {
    console.error("Не удалось запустить eval:", error instanceof Error ? error.message : error);
  }
  process.exitCode = 1;
});
