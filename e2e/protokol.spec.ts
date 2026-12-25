import { expect, test, type Page } from "@playwright/test";

const EXAMPLE =
  "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.";

const DEADLINES_TEXT =
  "Созвон по запуску лендинга. Аня подготовит тексты к следующей среде. Борис соберёт вёрстку к пятнице. Нужно проверить формы на мобильных — срок и ответственного ещё не выбрали. Решили, что запуск состоится в конце месяца.";

const NO_TASKS_TEXT =
  "Обсудили итоги квартала. Выручка выросла на десять процентов, затраты остались на прежнем уровне. Команда согласилась, что текущая стратегия работает, и решила не менять цены до конца года.";

const SUCCESS_BODY = {
  summary: "Команда договорилась выпустить первую версию в пятницу.",
  tasks: [
    { task: "Подготовить макет", assignee: "Аня", due: null },
    { task: "Проверить форму", assignee: "Борис", due: null },
  ],
  meta: { model: "deepseek-v4.1-flash", durationMs: 1840 },
};

const DEADLINES_BODY = {
  summary: "Запуск лендинга запланировали на конец месяца.",
  tasks: [
    { task: "Подготовить тексты", assignee: "Аня", due: "к следующей среде" },
    { task: "Собрать вёрстку", assignee: "Борис", due: "к пятнице" },
    { task: "Проверить формы на мобильных", assignee: null, due: null },
  ],
  meta: { model: "deepseek-v4.1-flash", durationMs: 2120 },
};

const NO_TASKS_BODY = {
  summary: "Обсудили итоги квартала и решили не менять цены до конца года.",
  tasks: [],
  meta: { model: "deepseek-v4.1-flash", durationMs: 1550 },
};

function jsonResponse(body: unknown, status = 200) {
  return {
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  };
}

async function mockSuccess(page: Page, body: unknown = SUCCESS_BODY, delayMs = 0) {
  let requestCount = 0;
  let lastRequest: { text?: string } | null = null;

  await page.route("**/api/summarize", async (route) => {
    requestCount += 1;
    lastRequest = route.request().postDataJSON() as { text?: string };
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    await route.fulfill(jsonResponse(body));
  });

  return {
    get count() {
      return requestCount;
    },
    get lastText() {
      return lastRequest?.text;
    },
  };
}

test.describe("Протокол — основной сценарий", () => {
  test("пустой ввод и пробелы показывают подсказку без запроса к серверу", async ({ page }) => {
    let requests = 0;
    await page.route("**/api/summarize", async (route) => {
      requests += 1;
      await route.fulfill(jsonResponse(SUCCESS_BODY));
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Здесь появится протокол" })).toBeVisible();

    await page.getByRole("button", { name: "Составить протокол" }).click();
    await expect(page.locator(".field-error")).toHaveText(
      "Вставьте текст встречи, чтобы составить протокол.",
    );
    await expect(page.getByLabel("Текст встречи")).toBeFocused();
    expect(requests).toBe(0);

    await page.getByLabel("Текст встречи").fill("   \n\t  ");
    await page.getByRole("button", { name: "Составить протокол" }).click();
    await expect(page.locator(".field-error")).toHaveText(
      "Вставьте текст встречи, чтобы составить протокол.",
    );
    expect(requests).toBe(0);
  });

  test("текст длиннее лимита не отправляется на сервер", async ({ page }) => {
    let requests = 0;
    await page.route("**/api/summarize", async (route) => {
      requests += 1;
      await route.fulfill(jsonResponse(SUCCESS_BODY));
    });

    await page.goto("/");
    await page.getByLabel("Текст встречи").fill("а".repeat(20_001));
    await page.getByRole("button", { name: "Составить протокол" }).click();

    await expect(page.locator(".field-error")).toContainText("максимум 20 000");
    await expect(page.locator(".field-error")).toContainText("на 1 знак");
    expect(requests).toBe(0);
  });

  test("показывает загрузку, затем резюме и задачи; не выдумывает сроки", async ({ page }) => {
    const mock = await mockSuccess(page, SUCCESS_BODY, 900);
    await page.goto("/");

    const textarea = page.getByLabel("Текст встречи");
    await textarea.fill(EXAMPLE);
    await page.getByRole("button", { name: "Составить протокол" }).click();

    await expect(page.getByRole("button", { name: /Составляем/ })).toBeDisabled();
    await expect(textarea).toHaveAttribute("readonly", "");
    await expect(page.locator(".loading-state")).toContainText("Составляем протокол");
    await expect(page.locator(".loading-bar")).toBeVisible();

    await expect(page.getByRole("heading", { name: "Резюме встречи" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Задачи" })).toBeVisible();
    await expect(page.getByText("Команда договорилась выпустить первую версию в пятницу.")).toBeVisible();

    const taskItems = page.locator(".task-item");
    await expect(taskItems).toHaveCount(2);
    await expect(taskItems.nth(0)).toContainText("Подготовить макет");
    await expect(taskItems.nth(0)).toContainText("Аня");
    await expect(taskItems.nth(1)).toContainText("Проверить форму");
    await expect(taskItems.nth(1)).toContainText("Борис");
    await expect(page.locator(".task-meta .meta-due")).toHaveCount(0);

    expect(mock.count).toBe(1);
    expect(mock.lastText).toBe(EXAMPLE);
  });

  test("показывает сроки только у тех задач, где они названы", async ({ page }) => {
    await mockSuccess(page, DEADLINES_BODY);
    await page.goto("/");

    await page.getByLabel("Текст встречи").fill(DEADLINES_TEXT);
    await page.getByRole("button", { name: "Составить протокол" }).click();

    const taskItems = page.locator(".task-item");
    await expect(taskItems).toHaveCount(3);
    await expect(taskItems.nth(0)).toContainText("к следующей среде");
    await expect(taskItems.nth(1)).toContainText("к пятнице");
    await expect(taskItems.nth(2)).not.toContainText("срок");
    await expect(taskItems.nth(2).locator(".task-meta")).toHaveCount(0);
  });

  test("если задач нет, прямо сообщает об этом и сохраняет оба раздела", async ({ page }) => {
    await mockSuccess(page, NO_TASKS_BODY);
    await page.goto("/");

    await page.getByLabel("Текст встречи").fill(NO_TASKS_TEXT);
    await page.getByRole("button", { name: "Составить протокол" }).click();

    await expect(page.getByRole("heading", { name: "Резюме встречи" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Задачи" })).toBeVisible();
    await expect(page.locator(".no-tasks")).toHaveText("На встрече не обсуждали задачи.");
    await expect(page.locator(".task-item")).toHaveCount(0);
  });

  test("ошибка показывает понятное сообщение, сохраняет текст и позволяет повторить", async ({ page }) => {
    let attempts = 0;
    await page.route("**/api/summarize", async (route) => {
      attempts += 1;
      if (attempts === 1) {
        await route.fulfill(
          jsonResponse(
            {
              error: {
                code: "UPSTREAM",
                message: "Не удалось связаться с моделью. Попробуйте ещё раз через несколько секунд.",
              },
            },
            502,
          ),
        );
      } else {
        await route.fulfill(jsonResponse(SUCCESS_BODY));
      }
    });

    await page.goto("/");
    const textarea = page.getByLabel("Текст встречи");
    await textarea.fill(EXAMPLE);
    await page.getByRole("button", { name: "Составить протокол" }).click();

    await expect(page.locator(".error-state")).toContainText("Не получилось составить протокол");
    await expect(page.locator(".error-state")).toContainText(
      "Не удалось связаться с моделью. Попробуйте ещё раз через несколько секунд.",
    );
    await expect(textarea).toHaveValue(EXAMPLE);

    await page.getByRole("button", { name: "Повторить" }).click();
    await expect(page.getByRole("heading", { name: "Резюме встречи" })).toBeVisible();
    expect(attempts).toBe(2);
  });

  test("сетевой сбой тоже даёт понятную ошибку и сохраняет текст", async ({ page }) => {
    await page.route("**/api/summarize", (route) => route.abort("failed"));
    await page.goto("/");

    const textarea = page.getByLabel("Текст встречи");
    await textarea.fill(EXAMPLE);
    await page.getByRole("button", { name: "Составить протокол" }).click();

    await expect(page.locator(".error-state")).toContainText("Проверьте соединение и попробуйте ещё раз.");
    await expect(textarea).toHaveValue(EXAMPLE);
  });

  test("изменение текста после результата помечает протокол устаревшим и даёт обновить", async ({ page }) => {
    let body: unknown = SUCCESS_BODY;
    await page.route("**/api/summarize", async (route) => {
      await route.fulfill(jsonResponse(body));
    });
    await page.goto("/");

    const textarea = page.getByLabel("Текст встречи");
    await textarea.fill(EXAMPLE);
    await page.getByRole("button", { name: "Составить протокол" }).click();
    await expect(page.getByRole("heading", { name: "Резюме встречи" })).toBeVisible();

    await textarea.fill(`${EXAMPLE} Добавили новые детали.`);
    await expect(page.locator(".stale-banner")).toContainText("Текст встречи изменился");
    await expect(page.getByRole("button", { name: "Копировать", exact: true })).toHaveCount(0);

    body = NO_TASKS_BODY;
    await page.getByRole("button", { name: "Обновить" }).click();
    await expect(page.locator(".no-tasks")).toHaveText("На встрече не обсуждали задачи.");
    await expect(page.locator(".stale-banner")).toHaveCount(0);
  });

  test("очистка поля обратима", async ({ page }) => {
    await page.goto("/");
    const textarea = page.getByLabel("Текст встречи");
    await textarea.fill(EXAMPLE);
    await page.getByRole("button", { name: "Очистить" }).click();
    await expect(textarea).toHaveValue("");
    await expect(page.getByText("Поле очищено.")).toBeVisible();
    await page.locator(".toast").getByRole("button", { name: "Вернуть" }).click();
    await expect(textarea).toHaveValue(EXAMPLE);
  });

  test("Ctrl/Cmd+Enter запускает обработку", async ({ page }) => {
    const mock = await mockSuccess(page);
    await page.goto("/");

    const textarea = page.getByLabel("Текст встречи");
    await textarea.fill(EXAMPLE);
    await textarea.press("Control+Enter");

    await expect(page.getByRole("heading", { name: "Резюме встречи" })).toBeVisible();
    expect(mock.count).toBe(1);
  });

  test("действия видны сразу: копирование, скачивание и «Поделиться» работают", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const mock = await mockSuccess(page);
    await page.goto("/");

    await page.getByLabel("Текст встречи").fill(EXAMPLE);
    await page.getByLabel("Текст встречи").press("Control+Enter");
    await expect(page.getByRole("heading", { name: "Резюме встречи" })).toBeVisible();

    await expect(page.getByRole("button", { name: "Копировать", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Скачать", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Поделиться", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Другие/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Скопировать только задачи" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Планёрка" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Без задач" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Со сроками" })).toHaveCount(0);

    await page.getByRole("button", { name: "Копировать", exact: true }).click();
    await expect(page.getByText("Протокол скопирован.")).toBeVisible();
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain("Резюме встречи");
    expect(clipboard).toContain("1. Подготовить макет — Аня");
    expect(clipboard).not.toContain("**");

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Скачать", exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^protokol-vstrechi-\d{4}-\d{2}-\d{2}\.md$/);
    const stream = await download.createReadStream();
    let markdown = "";
    for await (const chunk of stream) markdown += chunk.toString();
    expect(markdown).toContain("# Протокол встречи");
    expect(markdown).toContain("1. **Подготовить макет** — Аня");

    await page.getByRole("button", { name: "Поделиться", exact: true }).click();
    await expect(
      page.getByText("Текст протокола скопирован — вставьте его в чат или письмо."),
    ).toBeVisible();
    const shared = await page.evaluate(() => navigator.clipboard.readText());
    expect(shared).toContain("Резюме встречи");
    expect(shared).toContain("1. Подготовить макет — Аня");
    await expect(page.getByText("Протокол отправлен.")).toHaveCount(0);
    expect(mock.count).toBe(1);
  });
});
