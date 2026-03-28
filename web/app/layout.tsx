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
      <body className="min-h-full bg-base text-bright font-sans">
        <header className="border-b border-line bg-[#212529]">
          <div className="mx-auto max-w-4xl flex items-center justify-between px-4 py-3">
            <Link href="/" className="font-semibold text-lg tracking-tight text-bright hover:text-accent transition-colors">
              Novel Translator
            </Link>
            <Link
              href="/settings"
              className="text-sm text-dim hover:text-bright transition-colors"
            >
              Settings
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-4xl px-3 py-6 sm:px-4 sm:py-8">{children}</main>
      </body>
    </html>
  );
}
