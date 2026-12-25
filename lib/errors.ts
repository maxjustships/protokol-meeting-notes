import { LlmError } from "./llm";
import type { ApiErrorCode } from "./types";

export type MappedError = {
  status: number;
  code: ApiErrorCode;
  message: string;
};

export function mapLlmError(error: unknown): MappedError {
  if (!(error instanceof LlmError)) {
    return {
      status: 500,
      code: "SERVER_ERROR",
      message: "Что-то пошло не так на сервере. Текст сохранён — попробуйте ещё раз.",
    };
  }

  switch (error.code) {
    case "INSUFFICIENT_CONTENT":
      return {
        status: 422,
        code: "INSUFFICIENT_CONTENT",
        message: "Не удалось выделить содержание встречи. Проверьте расшифровку.",
      };
    case "TIMEOUT":
      return {
        status: 504,
        code: "TIMEOUT",
        message: "Модель отвечает слишком долго. Попробуйте ещё раз — текст остался в поле.",
      };
    case "RATE_LIMIT":
      return {
        status: 503,
        code: "RATE_LIMIT",
        message: "Сервис сейчас перегружен. Подождите минуту и попробуйте ещё раз.",
      };
    case "INVALID_RESPONSE":
      return {
        status: 502,
        code: "INVALID_RESPONSE",
        message:
          "Модель вернула ответ в неожиданном формате. Мы повторили запрос, но результат снова не подошёл — попробуйте ещё раз.",
      };
    case "CONFIG":
    case "UPSTREAM_AUTH":
    case "UPSTREAM_REJECTED":
      return {
        status: 503,
        code: "CONFIG",
        message: "Сервис анализа временно недоступен. Попробуйте позже.",
      };
    case "NETWORK":
    case "UPSTREAM":
    default:
      return {
        status: 502,
        code: "UPSTREAM",
        message: "Не удалось связаться с моделью. Попробуйте ещё раз через несколько секунд.",
      };
  }
}
