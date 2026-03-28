"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function DeleteNovelButton({ novelId }: { novelId: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    setDeleting(true);
    try {
      await fetch(`/api/novels/${novelId}`, { method: "DELETE" });
      router.push("/");
      router.refresh();
    } catch {
      setDeleting(false);
      setConfirming(false);
    }
  }

  if (deleting) {
    return <span className="text-xs text-dim">Deleting novel…</span>;
  }

  if (confirming) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-xs text-dim">Delete novel and all chapters?</span>
        <button
          onClick={handleDelete}
          className="text-xs text-accent hover:underline font-medium"
        >
          Yes, delete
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
      className="rounded border border-line px-3 py-1 text-xs text-dim hover:text-accent hover:border-accent transition-colors"
    >
      Delete Novel
    </button>
  );
}
