"use client";

import Link from "next/link";
import { useReaderPrefs } from "@/components/ReaderSettings";
import ChapterBody from "@/components/ChapterBody";
import { PendingNavigationLink } from "@/components/PendingNavigationLink";
import ReaderNavbar, { type NavChapter } from "@/components/ReaderNavbar";
import ScrollBar from "@/components/ScrollBar";

export default function ChapterView({
  translatedText,
  chapterId,
  chapterTitle,
  chapterIndex,
  totalChapters,
  novelId,
  prevChapter,
  nextChapter,
}: {
  translatedText: string;
  chapterId: string;
  chapterTitle: string;
  chapterIndex: number;
  totalChapters: number;
  novelId: string;
  prevChapter: NavChapter | null;
  nextChapter: NavChapter | null;
}) {
  const { prefs, update, loaded } = useReaderPrefs();

  const canGoPrev = prevChapter && prevChapter.status === "done";
  const canGoNext = nextChapter && nextChapter.status === "done";

  return (
    <>
      <ChapterBody
        translatedText={translatedText}
        chapterId={chapterId}
        chapterIndex={chapterIndex}
        totalChapters={totalChapters}
        prefs={prefs}
        loaded={loaded}
        onPrefsChange={update}
      />

      {/* Desktop: static footer nav (hidden on mobile) */}
      <div className="hidden md:flex items-center justify-between border-t border-line pt-6 pb-2">
        <div>
          {canGoPrev ? (
            <PendingNavigationLink
              href={`/novel/${novelId}/chapter/${prevChapter.id}`}
              className="text-sm text-dim hover:text-bright transition-colors"
              loadingLabel="Loading previous..."
            >
              ← {prevChapter.title ?? `Chapter ${prevChapter.chapterId}`}
            </PendingNavigationLink>
          ) : (
            <span className="text-sm text-dim opacity-30">← Previous</span>
          )}
        </div>
        <Link
          href={`/novel/${novelId}`}
          className="text-xs text-dim hover:text-bright transition-colors"
        >
          Chapter list
        </Link>
        <div>
          {canGoNext ? (
            <PendingNavigationLink
              href={`/novel/${novelId}/chapter/${nextChapter.id}`}
              className="text-sm text-dim hover:text-bright transition-colors"
              loadingLabel="Loading next..."
            >
              {nextChapter.title ?? `Chapter ${nextChapter.chapterId}`} →
            </PendingNavigationLink>
          ) : (
            <span className="text-sm text-dim opacity-30">Next →</span>
          )}
        </div>
      </div>

      {/* Mobile: bottom navbar + custom scrollbar */}
      <ReaderNavbar
        novelId={novelId}
        chapterTitle={chapterTitle}
        prevChapter={prevChapter}
        nextChapter={nextChapter}
        prefs={prefs}
        onPrefsChange={update}
      />
      <ScrollBar />

      {/* Bottom padding on mobile so content isn't hidden behind navbar */}
      <div className="h-14 md:hidden" />
    </>
  );
}
