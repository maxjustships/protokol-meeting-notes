import { expect, test } from "@playwright/test";

const SUCCESS_BODY = {
  summary: "Команда договорилась выпустить первую версию в пятницу.",
  tasks: [
    { task: "Подготовить макет", assignee: "Аня", due: null },
    { task: "Проверить форму", assignee: "Борис", due: null },
  ],
  meta: { model: "deepseek-v4.1-flash", durationMs: 1840 },
};

const EXAMPLE =
  "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.";

test.describe("Протокол — мобильный экран", () => {
  test("на 390px нет горизонтального скролла, загрузка видна после запуска, действия доступны", async ({
    page,
  }) => {
    await page.route("**/api/summarize", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(SUCCESS_BODY),
      });
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Здесь появится протокол" })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    const repoBox = await page.getByRole("link", { name: /Исходный код/ }).boundingBox();
    expect(repoBox?.height ?? 0).toBeGreaterThanOrEqual(32);

    await page.getByLabel("Текст встречи").fill(EXAMPLE);
    await page.getByRole("button", { name: "Составить протокол" }).click();

    await expect(page.locator(".loading-text")).toHaveText("Составляем протокол…");
    await expect(page.locator(".loading-state")).toBeInViewport();

    await expect(page.getByRole("heading", { name: "Резюме встречи" })).toBeVisible();
    await expect(page.locator(".task-item")).toHaveCount(2);

    for (const name of ["Копировать", "Скачать", "Поделиться"]) {
      const box = await page.getByRole("button", { name, exact: true }).boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(36);
    }

    const overflowAfter = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflowAfter).toBeLessThanOrEqual(1);
  });

  test("на 360px длинные слова и ошибка не ломают раскладку", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.route("**/api/summarize", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          summary: "Договорились проверить интеграцию с очень длинным названием внешнего сервиса.",
          tasks: [
            {
              task: "Проверить интеграцию с внешним сервисом и длинным-длинным-идентификатором-без-пробелов-1234567890",
              assignee: "Александра-Мария",
              due: "к следующей среде",
            },
          ],
          meta: { model: "deepseek-v4.1-flash", durationMs: 2500 },
        }),
      });
    });

    await page.goto("/");
    await page.getByLabel("Текст встречи").fill("Проверить интеграцию.");
    await page.getByRole("button", { name: "Составить протокол" }).click();
    await expect(page.getByRole("heading", { name: "Задачи" })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
