// Novel detail page — Server Component.
// Shows the chapter list for a novel. Fetches data directly from Prisma.

import { prisma } from "@/lib/db";
import Link from "next/link";
import { notFound } from "next/navigation";

export default async function NovelPage({
  params,
}: {
  // In Next.js 15+, dynamic route params are wrapped in a Promise.
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const novel = await prisma.novel.findUnique({
    where: { id },
    include: {
      chapters: {
        orderBy: [{ chapterNumber: "asc" }, { chapterId: "asc" }],
      },
    },
  });

  if (!novel) notFound();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <Link href="/" className="text-sm text-zinc-400 hover:text-zinc-600">
          ← Home
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">{novel.name}</h1>
        <p className="text-sm text-zinc-400 mt-1">
          {novel.site} · {novel.sourceLanguage.toUpperCase()}
        </p>
      </div>

      {/* Chapter list */}
      <section>
        <h2 className="mb-3 text-xs font-semibold text-zinc-500 uppercase tracking-widest">
          Chapters ({novel.chapters.length})
        </h2>

        {novel.chapters.length === 0 ? (
          <p className="text-sm text-zinc-400">No chapters yet.</p>
        ) : (
          <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 bg-white">
            {novel.chapters.map((chapter) => (
              <div
                key={chapter.id}
                className="flex items-center justify-between px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium">
                    {chapter.title ?? `Chapter ${chapter.chapterId}`}
                  </p>
                  {chapter.translatedAt && (
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {new Date(chapter.translatedAt).toLocaleDateString()}
                      {chapter.modelUsed && ` · ${chapter.modelUsed}`}
                    </p>
                  )}
                  {chapter.status === "error" && chapter.errorMessage && (
                    <p className="text-xs text-red-500 mt-0.5">
                      {chapter.errorMessage}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <StatusBadge status={chapter.status} />
                  {chapter.status === "done" && (
                    <Link
                      href={`/novel/${novel.id}/chapter/${chapter.id}`}
                      className="text-sm font-medium text-zinc-600 hover:text-zinc-900 transition-colors"
                    >
                      Read →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    done: "bg-green-100 text-green-700",
    translating: "bg-yellow-100 text-yellow-700",
    error: "bg-red-100 text-red-700",
    pending: "bg-zinc-100 text-zinc-500",
  };
  return (
    <span
      className={`rounded px-2 py-0.5 text-xs font-medium ${styles[status] ?? styles.pending}`}
    >
      {status}
    </span>
  );
}
