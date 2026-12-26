export type MeetingTask = {
  task: string;
  assignee: string | null;
  due: string | null;
  /** ISO-дата (YYYY-MM-DD), рассчитанная сервером из относительного срока. */
  dueDate?: string | null;
};

export type MeetingResult = {
  summary: string;
  tasks: MeetingTask[];
};

export type SummarizeSuccess = MeetingResult & {
  meta: {
    model: string;
    durationMs: number;
  };
};

export type ApiErrorCode =
  | "EMPTY_INPUT"
  | "TOO_LONG"
  | "BAD_REQUEST"
  | "INSUFFICIENT_CONTENT"
  | "TIMEOUT"
  | "RATE_LIMIT"
  | "UPSTREAM"
  | "INVALID_RESPONSE"
  | "CONFIG"
  | "SERVER_ERROR";

export type ApiErrorBody = {
  error: {
    code: ApiErrorCode;
    message: string;
  };
};
