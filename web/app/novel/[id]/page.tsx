import { prisma } from "@/lib/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import DeleteNovelButton from "@/components/DeleteNovelButton";

export default async function NovelPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const novel = await prisma.novel.findUnique({
    where: { id },
    include: {
      _count: { select: { chapters: true, glossary: true } },
      chapters: {
        where: { id: { not: undefined } },
        orderBy: [{ chapterNumber: "desc" }, { chapterId: "desc" }],
        take: 1,
        select: { id: true, chapterId: true, title: true, status: true },
      },
    },
  });

  if (!novel) notFound();

  // Find last-read chapter info if it exists
  let lastReadChapter: { id: string; chapterId: string; title: string | null } | null = null;
  if (novel.lastReadChapterId) {
    const found = await prisma.chapter.findUnique({
      where: { id: novel.lastReadChapterId },
      select: { id: true, chapterId: true, title: true, status: true },
    });
    if (found && found.status === "done") {
      lastReadChapter = found;
    }
  }

  const doneCount = await prisma.chapter.count({
    where: { novelId: id, status: "done" },
  });

  return (
    <div className="space-y-6">
      <div>
        <Link href="/" className="text-sm text-dim hover:text-bright transition-colors">
          ← Home
        </Link>
        <div className="mt-2 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-bright">{novel.name}</h1>
            <p className="text-sm text-dim mt-1">
              {novel.site} · {novel.sourceLanguage.toUpperCase()} · {novel._count.chapters} chapters
            </p>
          </div>
          <DeleteNovelButton novelId={novel.id} />
        </div>
      </div>

      {/* Continue reading banner */}
      {lastReadChapter && (
        <Link
          href={`/novel/${novel.id}/chapter/${lastReadChapter.id}`}
          className="flex items-center justify-between rounded-lg border border-line bg-card px-4 py-3 hover:bg-hover transition-colors group"
        >
          <div>
            <p className="text-xs text-dim">Continue reading</p>
            <p className="text-sm font-medium text-bright mt-0.5">
              {lastReadChapter.title ?? `Chapter ${lastReadChapter.chapterId}`}
            </p>
          </div>
          <span className="text-dim group-hover:text-bright transition-colors">→</span>
        </Link>
      )}

      {/* Navigation cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Link
          href={`/novel/${novel.id}/chapters`}
          className="rounded-lg border border-line bg-card px-4 py-4 hover:bg-hover transition-colors group"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-bright">Chapters</h2>
              <p className="text-xs text-dim mt-1">
                {doneCount} translated · {novel._count.chapters} total
              </p>
            </div>
            <span className="text-dim group-hover:text-bright transition-colors">→</span>
          </div>
        </Link>

        <Link
          href={`/novel/${novel.id}/glossary`}
          className="rounded-lg border border-line bg-card px-4 py-4 hover:bg-hover transition-colors group"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-bright">Glossary</h2>
              <p className="text-xs text-dim mt-1">
                {novel._count.glossary} entries
              </p>
            </div>
            <span className="text-dim group-hover:text-bright transition-colors">→</span>
          </div>
        </Link>
      </div>
    </div>
  );
}
