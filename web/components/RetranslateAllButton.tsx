"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Chapter = {
  id: string;
  chapterId: string;
  title: string | null;
  status: string;
  translatedAt: string | null;
};

export default function RetranslateAllButton({
  chapters,
}: {
  chapters: Chapter[];
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);

  const TEN_MINUTES = 10 * 60 * 1000;

  const allEligible = chapters.filter(
    (c) => c.status === "done" || c.status === "error" || c.status === "pending"
  );

  const translatable = allEligible.filter((c) => {
    if (c.translatedAt) {
      const age = Date.now() - new Date(c.translatedAt).getTime();
      if (age < TEN_MINUTES) return false;
    }
    return true;
  });

  const skippedCount = allEligible.length - translatable.length;

  if (allEligible.length === 0) return null;

  const CONCURRENCY = 3;

  async function handleRetranslateAll() {
    setRunning(true);
    setError(null);

    const total = translatable.length;
    let completed = 0;
    const errors: string[] = [];

    setProgress({ done: 0, total });

    for (let i = 0; i < total; i += CONCURRENCY) {
      const batch = translatable.slice(i, i + CONCURRENCY);

      const results = await Promise.allSettled(
        batch.map(async (chapter) => {
          const res = await fetch("/api/translate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chapterId: chapter.id }),
          });

          if (!res.ok) {
            const data = await res.json();
            throw new Error(
              data.error ||
                `Failed: "${chapter.title ?? `Chapter ${chapter.chapterId}`}"`
            );
          }
        })
      );

      for (const result of results) {
        completed++;
        if (result.status === "rejected") {
          errors.push(
            result.reason instanceof Error
              ? result.reason.message
              : "Unknown error"
          );
        }
      }

      setProgress({ done: completed, total });
    }

    if (errors.length > 0) {
      setError(`${errors.length} failed: ${errors[0]}${errors.length > 1 ? ` (+${errors.length - 1} more)` : ""}`);
    }

    setRunning(false);
    setConfirming(false);
    router.refresh();
  }

  if (running) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-xs text-dim animate-pulse">
          Retranslating… {progress.done}/{progress.total} done (3 parallel)
        </span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-xs text-accent">{error}</span>
        <button
          onClick={() => setError(null)}
          className="text-xs text-dim hover:text-bright"
        >
          Dismiss
        </button>
      </div>
    );
  }

  if (confirming) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-xs text-dim">
          Retranslate {translatable.length} chapter{translatable.length !== 1 ? "s" : ""} with current settings?{skippedCount > 0 ? ` (${skippedCount} recently translated, skipped)` : ""}
        </span>
        <button
          onClick={handleRetranslateAll}
          className="text-xs text-accent hover:underline font-medium"
        >
          Yes, retranslate all
        </button>
        <button
          onClick={() => setConfirming(false)}
          className="text-xs text-dim hover:text-bright"
        >
          Cancel
        </button>
      </div>
    );
  }

  if (translatable.length === 0) {
    return (
      <span className="text-xs text-dim">
        All {skippedCount} chapters recently translated
      </span>
    );
  }

  return (
    <button
      onClick={() => setConfirming(true)}
      className="rounded border border-line px-3 py-1 text-xs text-dim hover:text-bright hover:bg-hover transition-colors"
    >
      Retranslate All ({translatable.length}{skippedCount > 0 ? `, ${skippedCount} skipped` : ""})
    </button>
  );
}
