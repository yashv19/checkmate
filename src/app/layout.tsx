import type { Metadata } from "next";
import { Sidebar } from "@/features/notes/sidebar";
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
    <html lang="en">
      <body className="antialiased">
        <InputModality />
        <div className="grid h-dvh grid-cols-1 grid-rows-[auto_minmax(0,1fr)] gap-4 overflow-hidden p-4 md:grid-cols-[auto_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]">
          <Sidebar />
          <main className="relative min-h-0 min-w-0 overflow-auto overscroll-contain rounded-xl border p-4">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
