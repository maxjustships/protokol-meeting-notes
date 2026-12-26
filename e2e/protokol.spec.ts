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
    { task: "Подготовить макет", assignee: "Аня", due: null, dueDate: null },
    { task: "Проверить форму", assignee: "Борис", due: null, dueDate: null },
  ],
  meta: { model: "deepseek-v4.1-flash", durationMs: 1840 },
};

const DEADLINES_BODY = {
  summary: "Запуск лендинга запланировали на конец месяца.",
  tasks: [
    {
      task: "Подготовить тексты",
      assignee: "Аня",
      due: "к следующей среде",
      dueDate: "2026-12-30",
    },
    { task: "Собрать вёрстку", assignee: "Борис", due: "к пятнице", dueDate: "2027-01-01" },
    { task: "Проверить формы на мобильных", assignee: null, due: null, dueDate: null },
  ],
  meta: { model: "deepseek-v4.1-flash", durationMs: 2120 },
};

const MISSING_FIELDS_BODY = {
  summary: "Отменить рассылку и проверить договор.",
  tasks: [
    { task: "Отменить рассылку", assignee: null, due: null, dueDate: null },
    { task: "Проверить договор", assignee: null, due: "к пятнице", dueDate: "2027-01-01" },
    { task: "Согласовать смету", assignee: "Аня", due: null, dueDate: null },
    { task: "Сдать отчёт", assignee: "Борис", due: "до четверга", dueDate: "2026-12-31" },
  ],
  meta: { model: "deepseek-v4.1-flash", durationMs: 1720 },
};

const NO_TASKS_BODY = {
  summary: "Обсудили итоги квартала и решили не менять цены до конца года.",
  tasks: [],
  meta: { model: "deepseek-v4.1-flash", durationMs: 1550 },
};

const LONG_BODY = {
  summary:
    "Команда обсудила запуск нового направления, распределила ответственность между участниками и договорилась вернуться к вопросу ценообразования после первых продаж. " +
    "Отдельно отметили, что интеграцию с внешним сервисом-партнёром-с-очень-длинным-идентификатором-1234567890 нужно проверить до конца месяца, а коммуникацию с клиентами выстроить заранее. " +
    "Также решили, что отчёт по итогам пилота будет готов к следующей встрече, а спорные формулировки в договоре согласует юридический отдел.",
  tasks: Array.from({ length: 12 }, (_, index) => ({
    task: `Задача ${index + 1}: подготовить материалы и проверить интеграцию с внешним сервисом-партнёром-с-очень-длинным-идентификатором-${index + 1}`,
    assignee: index % 2 === 0 ? "Александра-Мария" : null,
    due: index % 3 === 0 ? "к следующей среде" : null,
  })),
  meta: { model: "deepseek-v4.1-flash", durationMs: 2600 },
};

const INSUFFICIENT_BODY = {
  error: {
    code: "INSUFFICIENT_CONTENT",
    message: "Не удалось выделить содержание встречи. Проверьте расшифровку.",
  },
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

async function expectResult(page: Page) {
  await expect(page.locator(".sheet-stage")).toHaveAttribute("data-phase", "result");
  await expect(page.locator(".sheet-stage")).toHaveAttribute("data-view", "back");
  await expect(page.getByRole("heading", { name: "Протокол встречи", level: 2 })).toBeVisible();
}

test.describe("Протокол — основной сценарий", () => {
  test("пустой ввод и пробелы показывают подсказку без запроса к серверу", async ({ page }) => {
    let requests = 0;
    await page.route("**/api/summarize", async (route) => {
      requests += 1;
      await route.fulfill(jsonResponse(SUCCESS_BODY));
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Расшифровка" })).toBeVisible();
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-view", "front");

    await page.getByRole("button", { name: "Составить протокол" }).click();
    await expect(page.locator(".field-error")).toHaveText(
      "Вставьте текст встречи, чтобы составить протокол.",
    );
    await expect(page.getByLabel("Текст встречи")).toBeFocused();
    expect(requests).toBe(0);
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-phase", "editing");

    await page.getByLabel("Текст встречи").fill("   \n\t  ");
    await page.getByRole("button", { name: "Составить протокол" }).click();
    await expect(page.locator(".field-error")).toHaveText(
      "Вставьте текст встречи, чтобы составить протокол.",
    );
    expect(requests).toBe(0);
    await expect(page.locator(".processing-veil")).toHaveCount(0);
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
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-phase", "editing");
  });

  test("стеклянная обработка блокирует поле, затем лист переворачивается к протоколу", async ({
    page,
  }) => {
    const mock = await mockSuccess(page, SUCCESS_BODY, 900);
    await page.goto("/");

    const textarea = page.getByLabel("Текст встречи");
    await textarea.fill(EXAMPLE);
    await page.getByRole("button", { name: "Составить протокол" }).click();

    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-phase", "submitting");
    await expect(page.locator(".transcript-form")).toHaveAttribute("aria-busy", "true");
    await expect(textarea).toHaveAttribute("readonly", "");
    const submitButton = page.getByRole("button", { name: /Составляем/ });
    await expect(submitButton).toBeDisabled();

    const veil = page.locator(".processing-veil");
    await expect(veil).toHaveClass(/is-shown/);
    await expect(page.locator(".veil-text")).toHaveText("Составляем протокол…");
    await expect(page.locator(".veil-line")).toBeVisible();
    await expect(page.getByRole("button", { name: "Отменить" })).toBeEnabled();
    await expect(page.locator(".veil-sweep")).toHaveCount(1);

    await expectResult(page);
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-transition", "flip");
    await expect(page.locator(".sheet-stage")).not.toHaveAttribute("data-transition", "fade");
    await expect(page.getByRole("button", { name: "К расшифровке" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Резюме встречи" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Задачи" })).toBeVisible();
    await expect(
      page.getByText("Команда договорилась выпустить первую версию в пятницу."),
    ).toBeVisible();

    const taskItems = page.locator(".task-item");
    await expect(taskItems).toHaveCount(2);
    await expect(taskItems.nth(0)).toContainText("Подготовить макет");
    await expect(taskItems.nth(0)).toContainText("Аня");
    await expect(taskItems.nth(1)).toContainText("Проверить форму");
    await expect(taskItems.nth(1)).toContainText("Борис");
    await expect(page.locator(".task-meta .meta-due")).toHaveCount(0);
    await expect(page.locator(".task-meta .meta-missing")).toHaveCount(2);
    await expect(page.locator(".task-meta .meta-missing").nth(0)).toHaveText("!Без срока");
    await expect(page.locator(".task-gap-summary")).toContainText(
      "2 из 2 задач без ответственного или срока",
    );

    const heading = page.getByRole("heading", { name: "Протокол встречи", level: 2 });
    await expect(heading).toBeFocused();
    await expect(heading).toHaveAttribute("tabindex", "-1");
    await expect(page.locator(".stale-banner")).toHaveCount(0);
    await expect(page.locator(".processing-veil")).toHaveCount(0);
    await expect(page.locator(".sr-only[aria-live='polite']")).toHaveText("Протокол готов.");
    await expect(page.locator(".transcript-input")).toHaveCount(0);

    expect(mock.count).toBe(1);
    expect(mock.lastText).toBe(EXAMPLE);
  });

  test("фокус на заголовке протокола и стабильная верхняя кромка листа", async ({ page }) => {
    await mockSuccess(page);
    await page.goto("/");

    const stage = page.locator(".sheet-stage");
    const topBefore = await stage.evaluate((node) => node.getBoundingClientRect().top);

    await page.getByLabel("Текст встречи").fill(EXAMPLE);
    await page.getByRole("button", { name: "Составить протокол" }).click();
    await expectResult(page);
    await expect(page.getByRole("heading", { name: "Протокол встречи", level: 2 })).toBeFocused();

    const topAfter = await stage.evaluate((node) => node.getBoundingClientRect().top);
    expect(Math.abs(topAfter - topBefore)).toBeLessThanOrEqual(1);
  });

  test("показывает сроки с расчётными датами и подсвечивает пропущенные поля", async ({ page }) => {
    await mockSuccess(page, DEADLINES_BODY);
    await page.goto("/");

    await page.getByLabel("Текст встречи").fill(DEADLINES_TEXT);
    await page.getByRole("button", { name: "Составить протокол" }).click();
    await expectResult(page);

    const taskItems = page.locator(".task-item");
    await expect(taskItems).toHaveCount(3);
    await expect(taskItems.nth(0)).toContainText("Аня");
    await expect(taskItems.nth(0)).toContainText("к следующей среде");
    await expect(taskItems.nth(0).locator(".meta-date")).toHaveText("30.12.2026");
    await expect(taskItems.nth(0).locator(".meta-missing")).toHaveCount(0);
    await expect(taskItems.nth(1)).toContainText("Борис");
    await expect(taskItems.nth(1)).toContainText("к пятнице");
    await expect(taskItems.nth(1).locator(".meta-date")).toHaveText("01.01.2027");
    await expect(taskItems.nth(1).locator(".meta-missing")).toHaveCount(0);
    await expect(taskItems.nth(2)).toContainText("Проверить формы на мобильных");
    await expect(taskItems.nth(2).locator(".task-meta")).toHaveCount(1);
    await expect(taskItems.nth(2).locator(".meta-avatar")).toHaveCount(0);
    await expect(taskItems.nth(2).locator(".meta-missing")).toHaveCount(2);
    await expect(taskItems.nth(2)).toContainText("Без ответственного");
    await expect(taskItems.nth(2)).toContainText("Без срока");
    await expect(page.locator(".task-gap-summary")).toContainText(
      "1 из 3 задач без ответственного или срока",
    );
  });

  test("каждый пропуск подписан отдельно: без ответственного или без срока", async ({ page }) => {
    await mockSuccess(page, MISSING_FIELDS_BODY);
    await page.goto("/");

    await page.getByLabel("Текст встречи").fill("Рассылка, договор, смета и отчёт.");
    await page.getByRole("button", { name: "Составить протокол" }).click();
    await expectResult(page);

    const taskItems = page.locator(".task-item");
    await expect(taskItems).toHaveCount(4);
    await expect(taskItems.nth(0).locator(".meta-missing")).toHaveCount(2);
    await expect(taskItems.nth(0)).toContainText("Без ответственного");
    await expect(taskItems.nth(0)).toContainText("Без срока");

    await expect(taskItems.nth(1).locator(".meta-missing")).toHaveCount(1);
    await expect(taskItems.nth(1)).toContainText("Без ответственного");
    await expect(taskItems.nth(1)).not.toContainText("Без срока");
    await expect(taskItems.nth(1).locator(".meta-date")).toHaveText("01.01.2027");

    await expect(taskItems.nth(2).locator(".meta-missing")).toHaveCount(1);
    await expect(taskItems.nth(2)).toContainText("Без срока");
    await expect(taskItems.nth(2)).not.toContainText("Без ответственного");

    await expect(taskItems.nth(3).locator(".meta-missing")).toHaveCount(0);
    await expect(taskItems.nth(3).locator(".meta-date")).toHaveText("31.12.2026");
    await expect(page.locator(".task-gap-summary")).toContainText(
      "3 из 4 задач без ответственного или срока",
    );
  });

  test("если задач нет, прямо сообщает: «Поручений не зафиксировано.»", async ({ page }) => {
    await mockSuccess(page, NO_TASKS_BODY);
    await page.goto("/");

    await page.getByLabel("Текст встречи").fill(NO_TASKS_TEXT);
    await page.getByRole("button", { name: "Составить протокол" }).click();
    await expectResult(page);

    await expect(page.getByRole("heading", { name: "Резюме встречи" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Задачи" })).toBeVisible();
    await expect(page.locator(".no-tasks")).toHaveText("Поручений не зафиксировано.");
    await expect(page.locator(".task-item")).toHaveCount(0);
    await expect(page.getByText("На встрече не обсуждали задачи.")).toHaveCount(0);
  });

  test("ошибка API остаётся на лицевой стороне: текст сохранён, «Повторить» работает", async ({
    page,
  }) => {
    let attempts = 0;
    const texts: Array<string | undefined> = [];
    await page.route("**/api/summarize", async (route) => {
      attempts += 1;
      texts.push((route.request().postDataJSON() as { text?: string }).text);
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

    const alert = page.locator(".request-error[role='alert']");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(
      "Не удалось связаться с моделью. Попробуйте ещё раз через несколько секунд.",
    );
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-phase", "editing");
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-view", "front");
    await expect(page.locator(".face-back")).toHaveCount(0);
    await expect(page.locator(".processing-veil")).toHaveCount(0);
    await expect(textarea).toHaveValue(EXAMPLE);
    await expect(textarea).not.toHaveAttribute("readonly", "");
    await expect(textarea).not.toBeDisabled();

    await page.getByRole("button", { name: "Повторить" }).click();
    await expectResult(page);
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-transition", "flip");
    expect(attempts).toBe(2);
    expect(texts).toEqual([EXAMPLE, EXAMPLE]);
  });

  test("сетевой сбой даёт понятную ошибку на лицевой стороне и сохраняет текст", async ({
    page,
  }) => {
    let fail = true;
    await page.route("**/api/summarize", async (route) => {
      if (fail) {
        await route.abort("failed");
        return;
      }
      await route.fulfill(jsonResponse(SUCCESS_BODY));
    });
    await page.goto("/");

    const textarea = page.getByLabel("Текст встречи");
    await textarea.fill(EXAMPLE);
    await page.getByRole("button", { name: "Составить протокол" }).click();

    const alert = page.locator(".request-error[role='alert']");
    await expect(alert).toContainText("Проверьте соединение и попробуйте ещё раз.");
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-phase", "editing");
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-view", "front");
    await expect(textarea).toHaveValue(EXAMPLE);
    await expect(page.locator(".processing-veil")).toHaveCount(0);

    fail = false;
    await page.getByRole("button", { name: "Повторить" }).click();
    await expectResult(page);
  });

  test("INSUFFICIENT_CONTENT 422 — тихое уведомление без повтора и переворота", async ({
    page,
  }) => {
    let requests = 0;
    await page.route("**/api/summarize", async (route) => {
      requests += 1;
      await route.fulfill(jsonResponse(INSUFFICIENT_BODY, 422));
    });

    await page.goto("/");
    const textarea = page.getByLabel("Текст встречи");
    await textarea.fill(EXAMPLE);
    await page.getByRole("button", { name: "Составить протокол" }).click();

    const notice = page.locator("[data-notice='insufficient']");
    await expect(notice).toBeVisible();
    await expect(notice).toHaveText(
      "Не удалось выделить содержание встречи. Проверьте расшифровку.",
    );
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-phase", "editing");
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-view", "front");
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-transition", "none");
    await expect(page.getByRole("button", { name: "Повторить" })).toHaveCount(0);
    await expect(page.locator(".request-error")).toHaveCount(0);
    await expect(page.locator(".face-back")).toHaveCount(0);
    await expect(page.locator(".processing-veil")).toHaveCount(0);
    await expect(textarea).toHaveValue(EXAMPLE);
    await expect(textarea).not.toHaveAttribute("readonly", "");
    expect(requests).toBe(1);

    // Текст остаётся редактируемым, уведомление уходит при правке.
    await textarea.fill(`${EXAMPLE} Ещё деталь.`);
    await expect(notice).toHaveCount(0);
    await expect(textarea).toHaveValue(`${EXAMPLE} Ещё деталь.`);
  });

  test("возврат к расшифровке сохраняет черновик, фокус и показывает кэш без запроса", async ({
    page,
  }) => {
    const mock = await mockSuccess(page);
    await page.goto("/");

    const textarea = page.getByLabel("Текст встречи");
    await textarea.fill(EXAMPLE);
    await textarea.evaluate((node: HTMLTextAreaElement) => node.setSelectionRange(4, 9));
    await textarea.press("Control+Enter");
    await expectResult(page);
    expect(mock.count).toBe(1);

    await page.getByRole("button", { name: "К расшифровке" }).click();
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-phase", "editing");
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-view", "front");
    await expect(page.getByLabel("Текст встречи")).toHaveValue(EXAMPLE);
    await expect(page.getByLabel("Текст встречи")).toBeFocused();
    const selection = await page
      .getByLabel("Текст встречи")
      .evaluate((node: HTMLTextAreaElement) => ({
        start: node.selectionStart,
        end: node.selectionEnd,
      }));
    expect(selection).toEqual({ start: 4, end: 9 });
    await expect(page.getByRole("button", { name: "Показать протокол" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Составить протокол" })).toHaveCount(0);
    await expect(page.locator(".stale-banner")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Обновить" })).toHaveCount(0);

    await page.getByRole("button", { name: "Показать протокол" }).click();
    await expectResult(page);
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-transition", "flip");
    expect(mock.count).toBe(1);
  });

  test("правка черновика возвращает «Составить протокол», откат — снова «Показать протокол»", async ({
    page,
  }) => {
    const mock = await mockSuccess(page);
    await page.goto("/");

    const textarea = page.getByLabel("Текст встречи");
    await textarea.fill(EXAMPLE);
    await page.getByRole("button", { name: "Составить протокол" }).click();
    await expectResult(page);

    await page.getByRole("button", { name: "К расшифровке" }).click();
    const editor = page.getByLabel("Текст встречи");
    await expect(page.getByRole("button", { name: "Показать протокол" })).toBeVisible();

    await editor.fill(`${EXAMPLE} Добавили новые детали.`);
    await expect(page.getByRole("button", { name: "Составить протокол" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Показать протокол" })).toHaveCount(0);

    await editor.fill(EXAMPLE);
    await expect(page.getByRole("button", { name: "Показать протокол" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Составить протокол" })).toHaveCount(0);

    await page.getByRole("button", { name: "Показать протокол" }).click();
    await expectResult(page);
    expect(mock.count).toBe(1);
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

  test("Ctrl+Enter запускает обработку из редактора", async ({ page }) => {
    const mock = await mockSuccess(page);
    await page.goto("/");

    const textarea = page.getByLabel("Текст встречи");
    await textarea.fill(EXAMPLE);
    await textarea.press("Control+Enter");

    await expectResult(page);
    expect(mock.count).toBe(1);
  });

  test("отмена во время обработки возвращает к редактированию без ошибки", async ({ page }) => {
    let requests = 0;
    await page.route("**/api/summarize", async (route) => {
      requests += 1;
      await new Promise((resolve) => setTimeout(resolve, 1400));
      try {
        await route.fulfill(jsonResponse(SUCCESS_BODY));
      } catch {
        // запрос уже отменён клиентом
      }
    });

    await page.goto("/");
    const textarea = page.getByLabel("Текст встречи");
    await textarea.fill(EXAMPLE);
    await page.getByRole("button", { name: "Составить протокол" }).click();

    await expect(page.locator(".processing-veil")).toHaveClass(/is-shown/);
    await page.getByRole("button", { name: "Отменить" }).click();

    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-phase", "editing");
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-view", "front");
    await expect(page.locator(".processing-veil")).toHaveCount(0);
    await expect(page.locator(".request-error")).toHaveCount(0);
    await expect(textarea).toHaveValue(EXAMPLE);
    await expect(textarea).not.toHaveAttribute("readonly", "");
    await expect(page.getByRole("button", { name: "Составить протокол" })).toBeEnabled();

    // Запоздавший ответ не должен открывать протокол.
    await page.waitForTimeout(1600);
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-phase", "editing");
    await expect(page.locator(".face-back")).toHaveCount(0);
    expect(requests).toBe(1);
  });

  test("действия на обороте видны сразу: копирование, скачивание и «Поделиться» работают", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const mock = await mockSuccess(page);
    await page.goto("/");

    await page.getByLabel("Текст встречи").fill(EXAMPLE);
    await page.getByLabel("Текст встречи").press("Control+Enter");
    await expectResult(page);

    await expect(page.getByRole("button", { name: "Копировать", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Скачать", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Поделиться", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "К расшифровке" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Другие/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Скопировать только задачи" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Планёрка" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Без задач" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Со сроками" })).toHaveCount(0);

    await page.getByRole("button", { name: "Копировать", exact: true }).click();
    await expect(page.getByText("Протокол скопирован.")).toBeVisible();
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain("Резюме встречи");
    expect(clipboard).toContain("1. Подготовить макет — Аня (срок не указан)");
    expect(clipboard).toContain("2. Проверить форму — Борис (срок не указан)");
    expect(clipboard).not.toContain("**");

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Скачать", exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^protokol-vstrechi-\d{4}-\d{2}-\d{2}\.md$/);
    const stream = await download.createReadStream();
    let markdown = "";
    for await (const chunk of stream) markdown += chunk.toString();
    expect(markdown).toContain("# Протокол встречи");
    expect(markdown).toContain("1. **Подготовить макет** — Аня (срок не указан)");

    await page.getByRole("button", { name: "Поделиться", exact: true }).click();
    await expect(
      page.getByText("Текст протокола скопирован — вставьте его в чат или письмо."),
    ).toBeVisible();
    const shared = await page.evaluate(() => navigator.clipboard.readText());
    expect(shared).toContain("Резюме встречи");
    expect(shared).toContain("1. Подготовить макет — Аня (срок не указан)");
    await expect(page.getByText("Протокол отправлен.")).toHaveCount(0);
    expect(mock.count).toBe(1);
  });

  test("длинный результат на десктопе использует плавную замену без 3D-переворота", async ({
    page,
  }) => {
    await mockSuccess(page, LONG_BODY);
    await page.goto("/");

    await page.getByLabel("Текст встречи").fill("Длинная встреча про запуск и интеграции.");
    await page.getByRole("button", { name: "Составить протокол" }).click();
    await expectResult(page);

    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-transition", "fade");
    await expect(page.locator(".task-item")).toHaveCount(12);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    const backOverflow = await page.locator(".face-back").evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        overflowY: style.overflowY,
        innerScroll: node.scrollHeight - node.clientHeight,
      };
    });
    expect(["visible", "clip"]).toContain(backOverflow.overflowY);
    expect(backOverflow.innerScroll).toBeLessThanOrEqual(1);
  });

  test("при prefers-reduced-motion — статичная загрузка и мгновенная замена без переворота", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await mockSuccess(page, SUCCESS_BODY, 700);
    await page.goto("/");

    await page.getByLabel("Текст встречи").fill(EXAMPLE);
    await page.getByRole("button", { name: "Составить протокол" }).click();

    const veil = page.locator(".processing-veil");
    await expect(veil).toHaveClass(/is-shown/);
    await expect(page.locator(".veil-text")).toHaveText("Составляем протокол…");
    const motion = await page.evaluate(() => {
      const sweep = document.querySelector(".veil-sweep");
      const line = document.querySelector(".veil-line");
      return {
        sweepDisplay: sweep ? getComputedStyle(sweep).display : null,
        lineAnimation: line ? getComputedStyle(line, "::after").animationName : null,
      };
    });
    expect(motion.sweepDisplay).toBe("none");
    expect(motion.lineAnimation).toBe("none");

    await expectResult(page);
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-transition", "fade");
    await expect(page.locator(".sheet")).not.toHaveClass(/is-turning/);
    await expect(page.getByRole("heading", { name: "Протокол встречи", level: 2 })).toBeFocused();

    await page.getByRole("button", { name: "К расшифровке" }).click();
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-phase", "editing");
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-view", "front");
    await expect(page.getByLabel("Текст встречи")).toHaveValue(EXAMPLE);
    await expect(page.getByRole("button", { name: "Показать протокол" })).toBeVisible();
  });

  test("старые заглушки и AI-слоп отсутствуют на обеих сторонах листа", async ({ page }) => {
    await mockSuccess(page);
    await page.goto("/");

    for (const text of [
      "Здесь появится протокол",
      "На встрече не обсуждали задачи.",
      "Текст встречи изменился",
      "Искусственный интеллект",
      "Нейросеть",
      "Магия",
    ]) {
      await expect(page.getByText(text)).toHaveCount(0);
    }
    await expect(page.getByRole("button", { name: "Обновить" })).toHaveCount(0);
    await expect(page.locator(".stale-banner, .empty-state, .loading-state")).toHaveCount(0);

    await page.getByLabel("Текст встречи").fill(EXAMPLE);
    await page.getByRole("button", { name: "Составить протокол" }).click();
    await expectResult(page);

    await expect(page.getByText("Здесь появится протокол")).toHaveCount(0);
    await expect(page.getByText("На встрече не обсуждали задачи.")).toHaveCount(0);
    await expect(page.getByText("Текст встречи изменился")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Обновить" })).toHaveCount(0);
    await expect(page.locator(".stale-banner, .empty-state, .loading-state")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Расшифровка" })).toHaveCount(0);
    await expect(page.locator(".transcript-input")).toHaveCount(0);
    await expect(
      page.getByText("Договорились выпустить первую версию в пятницу. Аня подготовит макет"),
    ).toHaveCount(0);
  });
});
