import type { Metadata } from "next";
import { Sidebar } from "@/features/notes/sidebar";
import { themeScript } from "@/lib/theme";
import { InputModality } from "./input-modality";
import "./globals.css";

export const metadata: Metadata = {
  title: "Checkmate",
  description: "A todo list and rich-text notebook.",
  icons: { icon: "/favicon.png" },
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#ffffff" suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="antialiased">
        <InputModality />
        <div className="grid h-dvh grid-cols-1 grid-rows-[auto_minmax(0,1fr)] overflow-hidden md:grid-cols-[auto_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)] md:gap-4 md:p-4">
          <Sidebar />
          <main className="relative min-h-0 min-w-0 overflow-auto overscroll-contain p-2 md:rounded-xl md:border md:p-4">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
