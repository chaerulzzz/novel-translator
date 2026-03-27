import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import Link from "next/link";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });

export const metadata: Metadata = {
  title: "Novel Translator",
  description: "Personal web novel translation tool",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${geist.variable} h-full`}>
      <body className="min-h-full bg-zinc-50 text-zinc-900 font-sans">
        <header className="border-b border-zinc-200 bg-white">
          <div className="mx-auto max-w-4xl flex items-center justify-between px-4 py-3">
            <Link href="/" className="font-semibold text-lg tracking-tight">
              Novel Translator
            </Link>
            <Link
              href="/settings"
              className="text-sm text-zinc-500 hover:text-zinc-800 transition-colors"
            >
              Settings
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-4xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
