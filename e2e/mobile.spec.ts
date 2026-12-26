import { expect, test, type Page } from "@playwright/test";

const SUCCESS_BODY = {
  summary: "Команда договорилась выпустить первую версию в пятницу.",
  tasks: [
    { task: "Подготовить макет", assignee: "Аня", due: null, dueDate: null },
    { task: "Проверить форму", assignee: "Борис", due: null, dueDate: null },
  ],
  meta: { model: "deepseek-v4.1-flash", durationMs: 1840 },
};

const MISSING_BODY = {
  summary: "Договорились отменить рассылку и проверить договор к пятнице.",
  tasks: [
    { task: "Проверить договор", assignee: null, due: "к пятнице", dueDate: "2027-01-01" },
    { task: "Согласовать смету", assignee: "Аня", due: null, dueDate: null },
  ],
  meta: { model: "deepseek-v4.1-flash", durationMs: 1600 },
};

const EXAMPLE =
  "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.";

const LONG_BODY = {
  summary:
    "Команда обсудила запуск нового направления и распределила ответственность между участниками встречи. " +
    "Отдельно отметили интеграцию с внешним сервисом-партнёром-с-очень-длинным-идентификатором-1234567890 и необходимость проверить её до конца месяца. " +
    "Решили, что отчёт по итогам пилота подготовят к следующей встрече, а спорные формулировки в договоре согласует юридический отдел.",
  tasks: Array.from({ length: 8 }, (_, index) => ({
    task: `Задача ${index + 1}: проверить интеграцию с внешним сервисом и длинным-длинным-идентификатором-без-пробелов-${index + 1}234567890`,
    assignee: index % 2 === 0 ? "Александра-Мария" : null,
    due: index % 3 === 0 ? "к следующей среде" : null,
    dueDate: index % 3 === 0 ? "2026-12-30" : null,
  })),
  meta: { model: "deepseek-v4.1-flash", durationMs: 2500 },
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
  await page.route("**/api/summarize", async (route) => {
    requestCount += 1;
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    await route.fulfill(jsonResponse(body));
  });
  return {
    get count() {
      return requestCount;
    },
  };
}

async function expectMobileResult(page: Page) {
  await expect(page.locator(".sheet-stage")).toHaveAttribute("data-phase", "result");
  await expect(page.locator(".sheet-stage")).toHaveAttribute("data-view", "back");
  await expect(page.locator(".sheet-stage")).toHaveAttribute("data-transition", "fade");
  await expect(page.getByRole("heading", { name: "Протокол встречи", level: 2 })).toBeVisible();
}

async function horizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

test.describe("Протокол — мобильный экран", () => {
  test("на 390px: один лист, стеклянная загрузка, плавное появление протокола, действия с подписями", async ({
    page,
  }) => {
    const mock = await mockSuccess(page, SUCCESS_BODY, 900);
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "Расшифровка" })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    const sheetBox = await page.locator(".sheet-paper").boundingBox();
    expect(sheetBox?.x ?? 0).toBeGreaterThanOrEqual(12);
    expect(390 - ((sheetBox?.x ?? 0) + (sheetBox?.width ?? 0))).toBeGreaterThanOrEqual(12);

    const repoBox = await page.getByRole("link", { name: /Исходный код/ }).boundingBox();
    expect(repoBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    const textareaBox = await page.getByLabel("Текст встречи").boundingBox();
    expect(textareaBox?.height ?? 0).toBeGreaterThanOrEqual(240);
    await expect(page.locator(".kbd-hint")).toBeHidden();

    const counterBox = await page.locator(".input-meta").boundingBox();
    const buttonBox = await page.locator(".primary-button").boundingBox();
    expect((counterBox?.y ?? 0) + (counterBox?.height ?? 0)).toBeLessThanOrEqual(
      (buttonBox?.y ?? 0) + 1,
    );
    expect(buttonBox?.width ?? 0).toBeGreaterThanOrEqual((sheetBox?.width ?? 0) - 44);

    await page.getByLabel("Текст встречи").fill(EXAMPLE);
    await page.getByRole("button", { name: "Составить протокол" }).click();

    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-phase", "submitting");
    await expect(page.getByLabel("Текст встречи")).toHaveAttribute("readonly", "");
    await expect(page.getByRole("button", { name: /Составляем/ })).toBeDisabled();
    await expect(page.locator(".processing-veil")).toHaveClass(/is-shown/);
    await expect(page.locator(".veil-text")).toHaveText("Составляем протокол…");
    await expect(page.locator(".veil-line")).toBeVisible();
    await expect(page.getByRole("button", { name: "Отменить" })).toBeVisible();

    await expectMobileResult(page);
    await expect(page.getByRole("heading", { name: "Протокол встречи", level: 2 })).toBeFocused();
    await expect(page.locator(".task-item")).toHaveCount(2);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    const backButtonBox = await page.getByRole("button", { name: "К расшифровке" }).boundingBox();
    expect(backButtonBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    for (const name of ["Копировать", "Скачать", "Поделиться"]) {
      const button = page.getByRole("button", { name, exact: true });
      await expect(button).toBeVisible();
      const box = await button.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(391);
    }

    await expect(page.locator(".transcript-input")).toHaveCount(0);
    await expect(page.locator(".loading-state, .empty-state")).toHaveCount(0);

    // Возврат к расшифровке: черновик на месте, клавиатура не открывается.
    await page.getByRole("button", { name: "К расшифровке" }).click();
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-phase", "editing");
    await expect(page.locator(".sheet-stage")).toHaveAttribute("data-view", "front");
    await expect(page.getByLabel("Текст встречи")).toHaveValue(EXAMPLE);
    await expect(page.getByLabel("Текст встречи")).not.toBeFocused();
    await expect(page.locator(".pane-title")).toBeFocused();
    await expect(page.getByRole("button", { name: "Показать протокол" })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    // Кэшированный показ не ходит в сеть.
    await page.getByRole("button", { name: "Показать протокол" }).click();
    await expectMobileResult(page);
    expect(mock.count).toBe(1);
  });

  for (const width of [390, 360]) {
    test(`длинный результат на ${width}px не даёт горизонтального скролла и растёт страницей`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await mockSuccess(page, LONG_BODY, 200);
      await page.goto("/");

      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

      await page.getByLabel("Текст встречи").fill("Проверить интеграцию и длинные задачи.");
      await page.getByRole("button", { name: "Составить протокол" }).click();
      await expectMobileResult(page);

      await expect(page.locator(".task-item")).toHaveCount(8);
      await expect(
        page.getByText(/длинным-длинным-идентификатором-без-пробелов-1/).first(),
      ).toBeVisible();
      await expect(page.getByText("Александра-Мария").first()).toBeVisible();
      await expect(page.getByText("к следующей среде").first()).toBeVisible();
      await expect(page.locator(".meta-date").first()).toHaveText("30.12.2026");
      await expect(page.locator(".meta-missing").first()).toBeVisible();

      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

      const backBox = await page.locator(".face-back").boundingBox();
      expect(backBox?.height ?? 0).toBeGreaterThan(640);

      const backScroll = await page.locator(".face-back").evaluate((node) => ({
        overflowY: getComputedStyle(node).overflowY,
        inner: node.scrollHeight - node.clientHeight,
      }));
      expect(["visible", "clip"]).toContain(backScroll.overflowY);
      expect(backScroll.inner).toBeLessThanOrEqual(1);

      // Документ растёт страницей, а не внутренним скроллом.
      const pageScroll = await page.evaluate(
        () => document.documentElement.scrollHeight - window.innerHeight,
      );
      expect(pageScroll).toBeGreaterThan(50);

      const backButtonBox = await page.getByRole("button", { name: "К расшифровке" }).boundingBox();
      expect(backButtonBox?.height ?? 0).toBeGreaterThanOrEqual(44);

      for (const name of ["Копировать", "Скачать", "Поделиться"]) {
        const button = page.getByRole("button", { name, exact: true });
        await expect(button).toBeVisible();
        const box = await button.boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
        expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width + 1);
      }

      await expect(page.getByRole("heading", { name: "Задачи" })).toBeVisible();
      await expect(page.locator(".no-tasks")).toHaveCount(0);
    });
  }

  test("на 360px пропуски и расчётные даты читаются без горизонтального скролла", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mockSuccess(page, MISSING_BODY);
    await page.goto("/");

    await page.getByLabel("Текст встречи").fill("Проверить договор к пятнице и согласовать смету.");
    await page.getByRole("button", { name: "Составить протокол" }).click();
    await expectMobileResult(page);

    await expect(page.locator(".task-item")).toHaveCount(2);
    await expect(page.locator(".task-gap-summary")).toContainText(
      "2 из 2 задач без ответственного или срока",
    );
    await expect(page.locator(".task-item").nth(0)).toContainText("Без ответственного");
    await expect(page.locator(".task-item").nth(0).locator(".meta-date")).toHaveText("01.01.2027");
    await expect(page.locator(".task-item").nth(1)).toContainText("Без срока");
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    const summaryBox = await page.locator(".task-gap-summary").boundingBox();
    expect((summaryBox?.x ?? 0) + (summaryBox?.width ?? 0)).toBeLessThanOrEqual(361);
  });

  test("на 360px ошибка не ломает раскладку, «Повторить» приводит к протоколу", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    let fail = true;
    await page.route("**/api/summarize", async (route) => {
      if (fail) {
        await route.fulfill(
          jsonResponse(
            {
              error: {
                code: "UPSTREAM",
                message:
                  "Не удалось связаться с моделью. Попробуйте ещё раз через несколько секунд.",
              },
            },
            502,
          ),
        );
        return;
      }
      await route.fulfill(jsonResponse(SUCCESS_BODY));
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
    await expect(textarea).toHaveValue(EXAMPLE);
    await expect(page.locator(".face-back")).toHaveCount(0);
    await expect(page.locator(".processing-veil")).toHaveCount(0);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    const retryBox = await page.getByRole("button", { name: "Повторить" }).boundingBox();
    expect(retryBox?.height ?? 0).toBeGreaterThanOrEqual(40);
    expect((retryBox?.x ?? 0) + (retryBox?.width ?? 0)).toBeLessThanOrEqual(361);

    fail = false;
    await page.getByRole("button", { name: "Повторить" }).click();
    await expectMobileResult(page);
    await expect(page.locator(".task-item")).toHaveCount(2);
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
  });
});
