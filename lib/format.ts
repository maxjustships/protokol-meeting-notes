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

/** Только список задач — для пункта «Скопировать только задачи». */
export function formatOnlyTasksText(result: MeetingResult): string {
  return ["Задачи", formatTasksText(result.tasks)].join("\n\n");
}

/** Markdown для скачивания .md. Один форматтер для всех экспортов. */
export function formatProtocolMarkdown(result: MeetingResult): string {
  const tasks =
    result.tasks.length === 0
      ? "На встрече не обсуждали задачи."
      : result.tasks.map((task, index) => formatTaskLine(task, index, true)).join("\n");

  return `# Протокол встречи\n\n## Резюме встречи\n\n${result.summary}\n\n## Задачи\n\n${tasks}\n`;
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "";
  if (ms < 1000) return "меньше секунды";
  if (ms < 60_000) {
    const seconds = (ms / 1000).toFixed(1).replace(".", ",");
    return `${seconds} с`;
  }
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return seconds === 0 ? `${minutes} мин` : `${minutes} мин ${seconds} с`;
}

export function makeDownloadFilename(now = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `protokol-vstrechi-${yyyy}-${mm}-${dd}.md`;
}
