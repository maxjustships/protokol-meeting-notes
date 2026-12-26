# protokol-meeting-notes

Веб-приложение «Протокол» для тестового задания Robotsguild (J63, Junior Fullstack): текст встречи → краткое резюме и список задач через LLM со строгим JSON.

- Прод: https://protokol-meeting-notes.vercel.app (Vercel, команда `pushisy-llc`, проект `protokol-meeting-notes`)
- Репозиторий: https://github.com/maxjustships/protokol-meeting-notes
- Стек: Next.js 16 (App Router), React 19, TypeScript strict, Zod 4, Vitest 5, Playwright, Vercel.
- Данные/секреты: `.env.local` (в `.gitignore`, права 600); все `LLM_*` заданы в Environment Variables проекта Vercel (Production/Preview/Development), `LLM_API_KEY` — secret. В репозитории секретов нет.

## Запуск

```bash
npm install
cp .env.example .env.local   # заполнить LLM_BASE_URL / LLM_API_KEY / LLM_MODEL (+ session при необходимости)
npm run dev                  # http://localhost:3000
```

## Проверки

```bash
npm run check       # typecheck + lint + unit (Vitest) + production build
npm run test:e2e    # Playwright; сам собирает и поднимает прод-сервер на 3100 (нужен chromium: npx playwright install chromium)
npm run eval        # живой вызов модели, проверяет качество извлечения (нужны env)
```

При точечном запуске E2E вне этого окружения: `E2E_BASE_URL` указывает на уже поднятый стенд, `CHROMIUM_PATH` — путь к локальному Chromium.

## Деплой

```bash
npx vercel deploy --prod --yes   # из app/; проект и env уже привязаны к .vercel и Vercel
```

Прод: https://protokol-meeting-notes.vercel.app. Проект Vercel `pushisy-llc/protokol-meeting-notes` (аккаунт reishmax-8351). Все шесть переменных `LLM_*` заданы в Environment Variables проекта на Production/Preview/Development; ключ — secret. `.vercel/` и `.env.local` в `.gitignore`; `.vercelignore` не даёт загрузить локальные секреты, тесты, docs и артефакты. Cloudflare-деплой убран: в РФ трафик к Cloudflare троттлится (~16 КБ на соединение), JS-чанки приложения больше. Доступность Vercel из РФ проверена через globalping: `/` и чанк 230 КБ — 200 OK из Москвы и СПб.

## Карта

- `app/page.tsx`, `app/layout.tsx` — страница и метаданные.
- `app/api/summarize/route.ts` — единственный API: валидация → LLM → JSON, `no-store`.
- `lib/` — типы, валидация текста, промпт и JSON-схема, вызов LLM с ретраями, расчёт дат из относительных сроков (`due-date.ts`), Zod-разбор, форматирование, ошибки.
- `components/MeetingWorkbench.tsx` — фазы листа (`editing → submitting → revealing → result → returning`), условный переворот, вуаль, отмена, кэш результата, буфер обмена, скачивание, Web Share.
- `components/TranscriptPanel.tsx`, `ProtocolPanel.tsx`, `Toast.tsx`, `Icons.tsx` — UI.
- `app/globals.css` — вся вёрстка и адаптив без Tailwind.
- `tests/` — unit (Vitest), `e2e/` — Playwright, `scripts/eval.ts` — живой eval.
- `docs/` — скриншоты для README.

## Статус

Сдано 25.12.2026, дополнено 26.12.2026: `npm run check` (82 unit-теста), 24 E2E, eval 16/16 кейсов / 67/67 проверок; один лист с условным переворотом, вуалью обработки, отменой и кэшем результата; промпт и сентинел `INSUFFICIENT_CONTENT` для шумных/неразборчивых расшифровок; запреты и отрицательные инструкции не становятся задачами, явная отмена становится задачей «Отменить …»; относительные сроки получают расчётную дату от текущего дня в часовом поясе браузера, задачи без ответственного или срока подсвечиваются бейджами и сводкой. Прод на Vercel проверен (API отвечает, РФ-ноды получают страницу и JS-чанк). Ограничения и идеи развития — в README.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
