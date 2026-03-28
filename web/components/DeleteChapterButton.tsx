"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function DeleteChapterButton({ chapterId }: { chapterId: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    setDeleting(true);
    try {
      await fetch(`/api/chapters/${chapterId}`, { method: "DELETE" });
      router.refresh();
    } catch {
      setDeleting(false);
      setConfirming(false);
    }
  }

  if (deleting) {
    return <span className="text-xs text-dim">Deleting…</span>;
  }

  if (confirming) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-xs text-dim">Sure?</span>
        <button
          onClick={handleDelete}
          className="text-xs text-accent hover:underline"
        >
          Yes
        </button>
        <button
          onClick={() => setConfirming(false)}
          className="text-xs text-dim hover:text-bright"
        >
          No
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={() => setConfirming(true)}
      className="text-xs text-dim hover:text-accent transition-colors"
    >
      Delete
    </button>
  );
}
