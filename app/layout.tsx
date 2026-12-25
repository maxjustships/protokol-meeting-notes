import type { Metadata, Viewport } from "next";
import "@fontsource-variable/onest";
import "@fontsource-variable/literata";
import "@fontsource-variable/literata/wght-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Протокол — итоги встречи и задачи из расшифровки",
  description:
    "Вставьте текст встречи и получите короткое резюме и список задач. Только то, что прозвучало: без выдуманных сроков и ответственных.",
  applicationName: "Протокол",
  authors: [{ name: "Max", url: "https://maxjustships.dev" }],
  keywords: ["протокол встречи", "резюме встречи", "задачи из встречи", "расшифровка", "DeepSeek"],
  openGraph: {
    title: "Протокол — итоги встречи и задачи из расшифровки",
    description:
      "Вставьте текст встречи и получите короткое резюме и список задач. Без выдуманных сроков и ответственных.",
    type: "website",
    locale: "ru_RU",
    siteName: "Протокол",
  },
  twitter: {
    card: "summary_large_image",
    title: "Протокол — итоги встречи и задачи из расшифровки",
    description:
      "Вставьте текст встречи и получите короткое резюме и список задач. Без выдуманных сроков и ответственных.",
  },
};

export const viewport: Viewport = {
  themeColor: "#10271f",
  colorScheme: "light",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
