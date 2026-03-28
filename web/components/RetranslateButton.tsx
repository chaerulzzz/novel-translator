"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RetranslateButton({ chapterId }: { chapterId: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRetranslate() {
    setTranslating(true);
    setError(null);

    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Translation failed");
      }

      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Translation failed");
    } finally {
      setTranslating(false);
      setConfirming(false);
    }
  }

  if (translating) {
    return (
      <span className="text-xs text-dim animate-pulse">
        Retranslating… this may take a moment
      </span>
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
        <span className="text-xs text-dim">Retranslate with current settings?</span>
        <button
          onClick={handleRetranslate}
          className="text-xs text-accent hover:underline font-medium"
        >
          Yes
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

  return (
    <button
      onClick={() => setConfirming(true)}
      className="rounded border border-line px-3 py-1 text-xs text-dim hover:text-bright hover:bg-hover transition-colors"
    >
      Retranslate
    </button>
  );
}
