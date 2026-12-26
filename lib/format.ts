import { formatDueDate, shouldShowResolvedDate } from "./due-date";
import type { MeetingResult, MeetingTask } from "./types";

function formatDueDetail(task: MeetingTask): string | null {
  if (!task.due) return null;
  const resolved =
    task.dueDate && shouldShowResolvedDate(task.due, task.dueDate)
      ? `, ${formatDueDate(task.dueDate)}`
      : "";
  return `(${task.due}${resolved})`;
}

function formatTaskLine(task: MeetingTask, index: number, markdown: boolean): string {
  const title = markdown ? `**${task.task}**` : task.task;
  const assignee = task.assignee ?? "без ответственного";
  const dueDetail = formatDueDetail(task);
  const separator = !task.assignee && !task.due ? ", без срока" : "";
  const detail = dueDetail
    ? ` ${dueDetail}`
    : task.assignee
      ? " (срок не указан)"
      : "";
  return `${index + 1}. ${title} — ${assignee}${separator}${detail}`;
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
