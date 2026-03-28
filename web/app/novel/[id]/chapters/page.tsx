import { prisma } from "@/lib/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import DeleteChapterButton from "@/components/DeleteChapterButton";
import RetranslateButton from "@/components/RetranslateButton";
import RetranslateAllButton from "@/components/RetranslateAllButton";

const PAGE_SIZE = 20;

export default async function ChaptersPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { id: novelId } = await params;
  const { page: pageParam } = await searchParams;

  const novel = await prisma.novel.findUnique({
    where: { id: novelId },
    select: { id: true, name: true },
  });

  if (!novel) notFound();

  const currentPage = Math.max(1, parseInt(pageParam ?? "1", 10) || 1);
  const skip = (currentPage - 1) * PAGE_SIZE;

  const [chapters, totalCount] = await Promise.all([
    prisma.chapter.findMany({
      where: { novelId },
      orderBy: [{ chapterNumber: "asc" }, { chapterId: "asc" }],
      skip,
      take: PAGE_SIZE,
    }),
    prisma.chapter.count({ where: { novelId } }),
  ]);

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  // For RetranslateAllButton, we need all chapter IDs (lightweight query)
  const allChaptersForRetranslate = await prisma.chapter.findMany({
    where: { novelId },
    orderBy: [{ chapterNumber: "asc" }, { chapterId: "asc" }],
    select: {
      id: true,
      chapterId: true,
      title: true,
      status: true,
      translatedAt: true,
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/novel/${novelId}`}
          className="text-sm text-dim hover:text-bright transition-colors"
        >
          ← {novel.name}
        </Link>
        <div className="mt-2 flex items-center justify-between">
          <h1 className="text-xl font-semibold text-bright">
            Chapters ({totalCount})
          </h1>
          <RetranslateAllButton
            chapters={allChaptersForRetranslate.map((c) => ({
              id: c.id,
              chapterId: c.chapterId,
              title: c.title,
              status: c.status,
              translatedAt: c.translatedAt?.toISOString() ?? null,
            }))}
          />
        </div>
      </div>

      {chapters.length === 0 ? (
        <p className="text-sm text-dim">No chapters yet.</p>
      ) : (
        <div className="divide-y divide-line rounded border border-line bg-card">
          {chapters.map((chapter) => (
            <div
              key={chapter.id}
              className="flex flex-col gap-2 px-4 py-3 hover:bg-hover transition-colors sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-medium text-bright">
                  {chapter.title ?? `Chapter ${chapter.chapterId}`}
                </p>
                {chapter.translatedAt && (
                  <p className="text-xs text-dim mt-0.5">
                    {new Date(chapter.translatedAt).toLocaleDateString()}
                    {chapter.modelUsed && ` · ${chapter.modelUsed}`}
                  </p>
                )}
                {chapter.status === "error" && chapter.errorMessage && (
                  <p className="text-xs text-accent mt-0.5">
                    {chapter.errorMessage}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3">
                <StatusBadge status={chapter.status} />
                {chapter.status === "done" && (
                  <Link
                    href={`/novel/${novelId}/chapter/${chapter.id}`}
                    className="text-sm font-medium text-dim hover:text-bright transition-colors"
                  >
                    Read →
                  </Link>
                )}
                {(chapter.status === "error" || chapter.status === "pending") && (
                  <RetranslateButton chapterId={chapter.id} />
                )}
                <DeleteChapterButton chapterId={chapter.id} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          {currentPage > 1 && (
            <Link
              href={`/novel/${novelId}/chapters?page=${currentPage - 1}`}
              className="rounded border border-line px-3 py-1.5 text-sm text-dim hover:text-bright hover:bg-hover transition-colors"
            >
              ← Prev
            </Link>
          )}
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <Link
              key={p}
              href={`/novel/${novelId}/chapters?page=${p}`}
              className={`rounded px-3 py-1.5 text-sm transition-colors ${
                p === currentPage
                  ? "bg-accent text-white"
                  : "border border-line text-dim hover:text-bright hover:bg-hover"
              }`}
            >
              {p}
            </Link>
          ))}
          {currentPage < totalPages && (
            <Link
              href={`/novel/${novelId}/chapters?page=${currentPage + 1}`}
              className="rounded border border-line px-3 py-1.5 text-sm text-dim hover:text-bright hover:bg-hover transition-colors"
            >
              Next →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    done: "bg-[#1a3a1a] text-[#5aad5a] border border-[#2a5a2a]",
    translating: "bg-[#3a2e00] text-gold border border-[#5a4a00]",
    error: "bg-[#3a0a0a] text-accent border border-[#5a1a1a]",
    pending: "bg-hover text-dim border border-line",
  };
  return (
    <span
      className={`rounded px-2 py-0.5 text-xs font-medium ${styles[status] ?? styles.pending}`}
    >
      {status}
    </span>
  );
}
