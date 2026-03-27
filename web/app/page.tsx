// Home page — Server Component.
// Fetches the novel list directly from Prisma (no API round-trip needed on the server).
// The URL input form is a separate Client Component because it needs interactivity.

import { prisma } from "@/lib/db";
import Link from "next/link";
import URLInputForm from "@/components/URLInputForm";

export default async function HomePage() {
  const novels = await prisma.novel.findMany({
    orderBy: { updatedAt: "desc" },
    include: { _count: { select: { chapters: true } } },
  });

  return (
    <div className="space-y-10">
      {/* URL input section */}
      <section>
        <h2 className="mb-3 text-xs font-semibold text-zinc-500 uppercase tracking-widest">
          Translate a chapter
        </h2>
        <URLInputForm />
      </section>

      {/* Novel list */}
      <section>
        <h2 className="mb-4 text-xs font-semibold text-zinc-500 uppercase tracking-widest">
          Your novels
        </h2>
        {novels.length === 0 ? (
          <p className="text-zinc-400 text-sm">
            No novels yet. Paste a chapter URL above to get started.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {novels.map((novel) => (
              <Link
                key={novel.id}
                href={`/novel/${novel.id}`}
                className="rounded-lg border border-zinc-200 bg-white p-4 hover:border-zinc-400 transition-colors"
              >
                <p className="font-medium text-sm truncate">{novel.name}</p>
                <p className="text-xs text-zinc-400 mt-1">
                  {novel._count.chapters} chapter
                  {novel._count.chapters !== 1 ? "s" : ""}
                </p>
                <p className="text-xs text-zinc-300 mt-1 uppercase tracking-wide">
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
