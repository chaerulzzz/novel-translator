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

  return (
    <div className="max-w-2xl space-y-6">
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

      {chapter.status === "error" && (
        <div className="rounded border border-[#5a1a1a] bg-[#3a0a0a] px-4 py-3 text-sm text-accent">
          Translation failed: {chapter.errorMessage}
        </div>
      )}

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
    </div>
  );
}
