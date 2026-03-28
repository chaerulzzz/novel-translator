"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Props = {
  novelId: string;
  site: string;
  seriesId: string;
  currentChapterId: string; // the source chapter ID (e.g. "3" for Syosetu)
};

export default function FetchNextChapterButton({
  novelId,
  site,
  seriesId,
  currentChapterId,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only Syosetu has sequential numeric chapter IDs
  const nextChapterNum = parseInt(currentChapterId, 10) + 1;
  const canFetchNext = site === "syosetu" && !isNaN(nextChapterNum);

  if (!canFetchNext) return null;

  const nextUrl = `https://ncode.syosetu.com/${seriesId}/${nextChapterNum}/`;

  async function handleFetch() {
    setLoading(true);
    setError(null);

    try {
      // Step 1: Extract text from next chapter
      const extractRes = await fetch(
        `/api/extract?url=${encodeURIComponent(nextUrl)}`
      );
      const extractData = await extractRes.json();

      if (!extractRes.ok) {
        throw new Error(extractData.error || "Failed to extract chapter");
      }

      const { text, chapterId } = extractData;

      // Step 2: Check if chapter already exists
      const chaptersRes = await fetch(`/api/chapters?novelId=${novelId}`);
      const chapters: { id: string; chapterId: string; status: string }[] =
        await chaptersRes.json();
      let chapter = chapters.find((c) => c.chapterId === chapterId);

      // Step 3: Create chapter if it doesn't exist
      if (!chapter) {
        const createRes = await fetch("/api/chapters", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            novelId,
            chapterId,
            originalText: text,
            chapterNumber: nextChapterNum,
          }),
        });
        const created = await createRes.json();
        if (!createRes.ok) {
          throw new Error(created.error || "Failed to save chapter");
        }
        chapter = created;
      }

      // Step 4: If already translated, navigate directly
      if (chapter!.status === "done") {
        router.push(`/novel/${novelId}/chapter/${chapter!.id}`);
        return;
      }

      // Step 5: Translate
      const translateRes = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId: chapter!.id }),
      });
      const translateData = await translateRes.json();
      if (!translateRes.ok) {
        throw new Error(translateData.error || "Translation failed");
      }

      router.push(`/novel/${novelId}/chapter/${chapter!.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <span className="text-xs text-dim animate-pulse">
        Fetching & translating chapter {nextChapterNum}…
      </span>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={handleFetch}
        className="rounded border border-line px-3 py-1 text-xs text-dim hover:text-bright hover:bg-hover transition-colors"
      >
        Fetch & Translate Chapter {nextChapterNum}
      </button>
      {error && (
        <span className="text-xs text-accent">{error}</span>
      )}
    </div>
  );
}
