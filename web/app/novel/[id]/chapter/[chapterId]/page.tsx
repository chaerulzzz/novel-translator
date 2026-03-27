import { prisma } from "@/lib/db";
import Link from "next/link";
import { notFound } from "next/navigation";

export default async function ChapterPage({
  params,
}: {
  params: Promise<{ id: string; chapterId: string }>;
}) {
  const { id: novelId, chapterId } = await params;

  const chapter = await prisma.chapter.findUnique({
    where: { id: chapterId },
    include: { novel: true },
  });

  if (!chapter || chapter.novelId !== novelId) notFound();

  // Fetch all chapter IDs for this novel ordered by chapterId (numeric string sort)
  const allChapters = await prisma.chapter.findMany({
    where: { novelId },
    orderBy: [{ chapterNumber: "asc" }, { chapterId: "asc" }],
    select: { id: true, chapterId: true, status: true },
  });

  const currentIndex = allChapters.findIndex((c) => c.id === chapterId);
  const prevChapter = currentIndex > 0 ? allChapters[currentIndex - 1] : null;
  const nextChapter =
    currentIndex < allChapters.length - 1
      ? allChapters[currentIndex + 1]
      : null;

  return (
    <div className="max-w-2xl space-y-6">
      {/* Header */}
      <div>
        <Link
          href={`/novel/${novelId}`}
          className="text-sm text-dim hover:text-bright transition-colors"
        >
          ← {chapter.novel.name}
        </Link>
        <h1 className="mt-2 text-xl font-semibold text-bright">
          {chapter.title ?? `Chapter ${chapter.chapterId}`}
        </h1>
        {chapter.modelUsed && (
          <p className="text-xs text-dim mt-1">
            Translated by {chapter.modelUsed}
            {chapter.translatedAt &&
              ` · ${new Date(chapter.translatedAt).toLocaleDateString()}`}
          </p>
        )}
      </div>

      {/* Error state */}
      {chapter.status === "error" && (
        <div className="rounded border border-[#5a1a1a] bg-[#3a0a0a] px-4 py-3 text-sm text-accent">
          Translation failed: {chapter.errorMessage}
        </div>
      )}

      {/* Chapter body */}
      {chapter.translatedText ? (
        <div className="space-y-4">
          {chapter.translatedText.split("\n").map((paragraph, i) =>
            paragraph.trim() ? (
              <p key={i} className="text-bright leading-8 text-[15px]">
                {paragraph}
              </p>
            ) : null
          )}
        </div>
      ) : (
        <p className="text-dim">No translated text available.</p>
      )}

      {/* Prev / Next navigation */}
      <div className="flex items-center justify-between border-t border-line pt-6 pb-2">
        <div>
          {prevChapter && prevChapter.status === "done" ? (
            <Link
              href={`/novel/${novelId}/chapter/${prevChapter.id}`}
              className="text-sm text-dim hover:text-bright transition-colors"
            >
              ← Chapter {prevChapter.chapterId}
            </Link>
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
          {nextChapter && nextChapter.status === "done" ? (
            <Link
              href={`/novel/${novelId}/chapter/${nextChapter.id}`}
              className="text-sm text-dim hover:text-bright transition-colors"
            >
              Chapter {nextChapter.chapterId} →
            </Link>
          ) : (
            <span className="text-sm text-dim opacity-30">Next →</span>
          )}
        </div>
      </div>
    </div>
  );
}
