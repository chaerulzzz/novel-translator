import { prisma } from "@/lib/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import DeleteChapterButton from "@/components/DeleteChapterButton";
import { GlossaryEditor } from "@/components/GlossaryEditor";

export default async function NovelPage({
  params,
}: {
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
      <div>
        <Link href="/" className="text-sm text-dim hover:text-bright transition-colors">
          ← Home
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-bright">{novel.name}</h1>
        <p className="text-sm text-dim mt-1">
          {novel.site} · {novel.sourceLanguage.toUpperCase()}
        </p>
      </div>

      <section>
        <h2 className="mb-3 text-xs font-semibold text-dim uppercase tracking-widest">
          Chapters ({novel.chapters.length})
        </h2>

        {novel.chapters.length === 0 ? (
          <p className="text-sm text-dim">No chapters yet.</p>
        ) : (
          <div className="divide-y divide-line rounded border border-line bg-card">
            {novel.chapters.map((chapter) => (
              <div
                key={chapter.id}
                className="flex items-center justify-between px-4 py-3 hover:bg-hover transition-colors"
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
                      href={`/novel/${novel.id}/chapter/${chapter.id}`}
                      className="text-sm font-medium text-dim hover:text-bright transition-colors"
                    >
                      Read →
                    </Link>
                  )}
                  <DeleteChapterButton chapterId={chapter.id} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <GlossaryEditor novelId={novel.id} />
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
    <span className={`rounded px-2 py-0.5 text-xs font-medium ${styles[status] ?? styles.pending}`}>
      {status}
    </span>
  );
}
