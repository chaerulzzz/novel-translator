// Reader view — Server Component.
// Displays the full translated chapter text.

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

  // Safety check: make sure the chapter belongs to the novel in the URL.
  if (!chapter || chapter.novelId !== novelId) notFound();

  return (
    <div className="max-w-2xl space-y-6">
      {/* Header */}
      <div>
        <Link
          href={`/novel/${novelId}`}
          className="text-sm text-zinc-400 hover:text-zinc-600"
        >
          ← {chapter.novel.name}
        </Link>
        <h1 className="mt-2 text-xl font-semibold">
          {chapter.title ?? `Chapter ${chapter.chapterId}`}
        </h1>
        {chapter.modelUsed && (
          <p className="text-xs text-zinc-400 mt-1">
            Translated by {chapter.modelUsed}
            {chapter.translatedAt &&
              ` on ${new Date(chapter.translatedAt).toLocaleDateString()}`}
          </p>
        )}
      </div>

      {/* Error state */}
      {chapter.status === "error" && (
        <div className="rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Translation failed: {chapter.errorMessage}
        </div>
      )}

      {/* Translated text */}
      {chapter.translatedText ? (
        <div className="space-y-4">
          {chapter.translatedText.split("\n").map((paragraph, i) =>
            paragraph.trim() ? (
              <p key={i} className="text-zinc-800 leading-7">
                {paragraph}
              </p>
            ) : null
          )}
        </div>
      ) : (
        <p className="text-zinc-400">No translated text available.</p>
      )}
    </div>
  );
}
