import { prisma } from "@/lib/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import DeleteChapterButton from "@/components/DeleteChapterButton";
import RetranslateButton from "@/components/RetranslateButton";
import RetranslateAllButton from "@/components/RetranslateAllButton";
import { PendingNavigationLink } from "@/components/PendingNavigationLink";
import ChapterTitleEditor from "@/components/ChapterTitleEditor";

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

  const requestedPage = Math.max(1, parseInt(pageParam ?? "1", 10) || 1);
  const totalCount = await prisma.chapter.count({ where: { novelId } });
  const totalPages = Math.ceil(totalCount / PAGE_SIZE);
  const safeCurrentPage =
    totalPages > 0 ? Math.min(requestedPage, totalPages) : 1;
  const skip = (safeCurrentPage - 1) * PAGE_SIZE;

  const [chapters, allChaptersForRetranslate] = await Promise.all([
    prisma.chapter.findMany({
      where: { novelId },
      orderBy: [{ chapterNumber: "asc" }, { chapterId: "asc" }],
      skip,
      take: PAGE_SIZE,
    }),
    // For RetranslateAllButton, we need all chapter IDs (lightweight query).
    prisma.chapter.findMany({
      where: { novelId },
      orderBy: [{ chapterNumber: "asc" }, { chapterId: "asc" }],
      select: {
        id: true,
        chapterId: true,
        title: true,
        status: true,
        translatedAt: true,
      },
    }),
  ]);

  const paginationItems = buildPaginationItems(safeCurrentPage, totalPages);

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
                <ChapterTitleEditor
                  chapterId={chapter.id}
                  initialTitle={chapter.title}
                  compact
                />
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
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {safeCurrentPage > 1 && (
              <PendingNavigationLink
                href={`/novel/${novelId}/chapters?page=${safeCurrentPage - 1}`}
                className="rounded border border-line px-3 py-1.5 text-sm text-dim hover:text-bright hover:bg-hover transition-colors"
                loadingLabel="Loading..."
              >
                ← Prev
              </PendingNavigationLink>
            )}
            {paginationItems.map((item, index) =>
              item === "..." ? (
                <span
                  key={`ellipsis-${index}`}
                  className="px-1 text-sm text-dim"
                  aria-hidden="true"
                >
                  ...
                </span>
              ) : item === safeCurrentPage ? (
                <span
                  key={`page-${item}`}
                  className="rounded bg-accent px-3 py-1.5 text-sm text-white"
                  aria-current="page"
                >
                  {item}
                </span>
              ) : (
                <PendingNavigationLink
                  key={`page-${item}`}
                  href={`/novel/${novelId}/chapters?page=${item}`}
                  className="rounded border border-line px-3 py-1.5 text-sm text-dim hover:text-bright hover:bg-hover transition-colors"
                  loadingLabel="Loading..."
                >
                  {item}
                </PendingNavigationLink>
              )
            )}
            {safeCurrentPage < totalPages && (
              <PendingNavigationLink
                href={`/novel/${novelId}/chapters?page=${safeCurrentPage + 1}`}
                className="rounded border border-line px-3 py-1.5 text-sm text-dim hover:text-bright hover:bg-hover transition-colors"
                loadingLabel="Loading..."
              >
                Next →
              </PendingNavigationLink>
            )}
          </div>

          <form
            method="get"
            action={`/novel/${novelId}/chapters`}
            className="flex flex-wrap items-center justify-center gap-2 text-sm"
          >
            <label htmlFor="chapter-page-input" className="text-dim">
              Go to page
            </label>
            <input
              id="chapter-page-input"
              name="page"
              type="number"
              inputMode="numeric"
              min={1}
              max={Math.max(totalPages, 1)}
              defaultValue={safeCurrentPage}
              className="w-20 rounded border border-line bg-base px-2 py-1.5 text-sm text-bright focus:border-dim focus:outline-none"
            />
            <button
              type="submit"
              className="rounded border border-line px-3 py-1.5 text-sm text-dim hover:text-bright hover:bg-hover transition-colors"
            >
              Go
            </button>
            <span className="text-xs text-dim">
              1–{Math.max(totalPages, 1)}
            </span>
          </form>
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

function buildPaginationItems(
  currentPage: number,
  totalPages: number
): Array<number | "..."> {
  if (totalPages <= 1) return [];

  const safeCurrentPage = Math.min(Math.max(currentPage, 1), totalPages);
  const pages = new Set<number>([
    1,
    totalPages,
    safeCurrentPage - 1,
    safeCurrentPage,
    safeCurrentPage + 1,
  ]);

  if (safeCurrentPage <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  }

  if (safeCurrentPage >= totalPages - 2) {
    pages.add(totalPages - 1);
    pages.add(totalPages - 2);
    pages.add(totalPages - 3);
  }

  const sortedPages = [...pages]
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((a, b) => a - b);

  const items: Array<number | "..."> = [];
  for (let i = 0; i < sortedPages.length; i++) {
    if (i > 0 && sortedPages[i] - sortedPages[i - 1] > 1) {
      items.push("...");
    }
    items.push(sortedPages[i]);
  }

  return items;
}
