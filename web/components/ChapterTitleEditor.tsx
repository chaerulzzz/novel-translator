"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ChapterTitleEditor({
  chapterId,
  initialTitle,
  compact = false,
}: {
  chapterId: string;
  initialTitle: string | null;
  compact?: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(initialTitle ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function saveTitle() {
    setSaving(true);
    setError(null);

    try {
      const cleanTitle = title.trim();
      const res = await fetch(`/api/chapters/${chapterId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: cleanTitle.length > 0 ? cleanTitle : null }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "Failed to update title");
      }

      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update title");
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="text-xs text-dim hover:text-bright transition-colors"
      >
        Edit title
      </button>
    );
  }

  return (
    <div className={compact ? "space-y-1" : "mt-3 space-y-2"}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Chapter title"
          className="w-full rounded border border-line bg-bg px-3 py-1.5 text-sm text-bright outline-none focus:border-accent"
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={saveTitle}
            disabled={saving}
            className="rounded border border-line px-3 py-1.5 text-xs text-bright hover:bg-hover disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save"}
          </button>
          <button
            type="button"
            onClick={() => {
              setTitle(initialTitle ?? "");
              setEditing(false);
              setError(null);
            }}
            disabled={saving}
            className="text-xs text-dim hover:text-bright disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
      {error && <p className="text-xs text-accent">{error}</p>}
    </div>
  );
}
