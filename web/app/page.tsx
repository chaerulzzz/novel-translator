import { prisma } from "@/lib/db";
import Link from "next/link";
import URLInputForm from "@/components/URLInputForm";
import { EpubImportForm } from "@/components/EpubImportForm";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const novels = await prisma.novel.findMany({
    orderBy: { updatedAt: "desc" },
    include: { _count: { select: { chapters: true } } },
  });

  return (
    <div className="space-y-10">
      <section>
        <h2 className="mb-3 text-xs font-semibold text-dim uppercase tracking-widest">
          Translate a chapter
        </h2>
        <URLInputForm />
      </section>

      <section>
        <h2 className="mb-3 text-xs font-semibold text-dim uppercase tracking-widest">
          Import an EPUB
        </h2>
        <EpubImportForm />
      </section>

      <section>
        <h2 className="mb-4 text-xs font-semibold text-dim uppercase tracking-widest">
          Your novels
        </h2>
        {novels.length === 0 ? (
          <p className="text-dim text-sm">
            No novels yet. Paste a chapter URL above to get started.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {novels.map((novel) => (
              <Link
                key={novel.id}
                href={`/novel/${novel.id}`}
                className="rounded border border-line bg-card p-4 hover:border-dim hover:bg-hover transition-colors"
              >
                <p className="font-medium text-sm text-bright truncate">{novel.name}</p>
                <p className="text-xs text-dim mt-1">
                  {novel._count.chapters} chapter
                  {novel._count.chapters !== 1 ? "s" : ""}
                </p>
                <p className="text-xs text-[#555] mt-1 uppercase tracking-wide">
                  {novel.site}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
