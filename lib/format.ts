import type { MeetingResult, MeetingTask } from "./types";

function formatTaskLine(task: MeetingTask, index: number, markdown: boolean): string {
  const title = markdown ? `**${task.task}**` : task.task;
  const assignee = task.assignee ? ` — ${task.assignee}` : "";
  const due = task.due ? ` (${task.due})` : "";
  return `${index + 1}. ${title}${assignee}${due}`;
}

export function formatTasksText(tasks: MeetingTask[]): string {
  if (tasks.length === 0) return "На встрече не обсуждали задачи.";
  return tasks.map((task, index) => formatTaskLine(task, index, false)).join("\n");
}

/** Текст для буфера обмена и «Поделиться»: без markdown-разметки. */
export function formatProtocolText(result: MeetingResult): string {
  return [
    "Резюме встречи",
    result.summary,
    "",
    "Задачи",
    formatTasksText(result.tasks),
  ].join("\n");
}

/** Markdown для скачивания .md. Один форматтер для всех экспортов. */
export function formatProtocolMarkdown(result: MeetingResult): string {
  const tasks =
    result.tasks.length === 0
      ? "На встрече не обсуждали задачи."
      : result.tasks.map((task, index) => formatTaskLine(task, index, true)).join("\n");

  return `# Протокол встречи\n\n## Резюме встречи\n\n${result.summary}\n\n## Задачи\n\n${tasks}\n`;
}

export function makeDownloadFilename(now = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `protokol-vstrechi-${yyyy}-${mm}-${dd}.md`;
}
