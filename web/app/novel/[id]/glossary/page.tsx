import { prisma } from "@/lib/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GlossaryEditor } from "@/components/GlossaryEditor";
import { ExtractGlossaryButton } from "@/components/ExtractGlossaryButton";

export default async function GlossaryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: novelId } = await params;

  const novel = await prisma.novel.findUnique({
    where: { id: novelId },
    select: { id: true, name: true },
  });

  if (!novel) notFound();

  const totalEntries = await prisma.glossaryEntry.count({
    where: { novelId },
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
        <h1 className="mt-2 text-xl font-semibold text-bright">
          Glossary ({totalEntries})
        </h1>
      </div>

      <ExtractGlossaryButton novelId={novelId} />

      <GlossaryEditor novelId={novelId} />
    </div>
  );
}
