"use client";
// URLInputForm — Client Component.
// Handles the full flow: paste URL → extract text → check/create novel → translate → navigate to reader.
//
// State machine (step):
//   idle      → user sees the URL input
//   loading   → waiting for an API call (extract, translate, etc.)
//   naming    → new novel detected, waiting for user to enter a name
//   error     → something failed, user can retry

import { useState } from "react";
import { useRouter } from "next/navigation";

// The "step" type describes which screen to show.
type Step =
  | { type: "idle" }
  | { type: "loading"; message: string }
  | {
      type: "naming";
      // All the data we need once the user provides a name.
      seriesId: string;
      site: string;
      chapterId: string;
      text: string;
      sourceLanguage: string;
    }
  | { type: "error"; message: string };

export default function URLInputForm() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [novelName, setNovelName] = useState("");
  const [step, setStep] = useState<Step>({ type: "idle" });

  // Step 1: User submits a URL. Extract text, then check if the novel already exists.
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;

    setStep({ type: "loading", message: "Extracting chapter text…" });

    try {
      const extractRes = await fetch(
        `/api/extract?url=${encodeURIComponent(url)}`
      );
      const extractData = await extractRes.json();
      if (!extractRes.ok)
        throw new Error(extractData.error || "Failed to extract text");

      const { text, seriesId, chapterId, site, sourceLanguage } = extractData;

      // Check if we already have a novel for this site + seriesId.
      const novelsRes = await fetch("/api/novels");
      const novels: { id: string; site: string; seriesId: string }[] =
        await novelsRes.json();
      const existing = novels.find(
        (n) => n.site === site && n.seriesId === seriesId
      );

      if (existing) {
        // Novel found — go straight to translate.
        await translateAndNavigate(existing.id, chapterId, text);
      } else {
        // Novel not found — ask for a name before creating.
        setStep({ type: "naming", seriesId, site, chapterId, text, sourceLanguage });
      }
    } catch (err) {
      setStep({
        type: "error",
        message: err instanceof Error ? err.message : "Something went wrong",
      });
    }
  }

  // Step 2 (only for new novels): User provides a name → create novel → translate.
  async function handleConfirmName(e: React.FormEvent) {
    e.preventDefault();
    if (step.type !== "naming" || !novelName.trim()) return;

    const { seriesId, site, chapterId, text, sourceLanguage } = step;

    setStep({ type: "loading", message: "Creating novel…" });

    try {
      const novelRes = await fetch("/api/novels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: novelName, site, seriesId, sourceLanguage }),
      });
      const novel = await novelRes.json();
      if (!novelRes.ok) throw new Error(novel.error || "Failed to create novel");

      await translateAndNavigate(novel.id, chapterId, text);
    } catch (err) {
      setStep({
        type: "error",
        message: err instanceof Error ? err.message : "Something went wrong",
      });
    }
  }

  // Core flow: given a novelId + chapterId + text, create the chapter (if needed) and translate it.
  async function translateAndNavigate(
    novelId: string,
    chapterId: string,
    text: string
  ) {
    setStep({ type: "loading", message: "Saving chapter…" });

    // Check if this chapter was already translated.
    const chaptersRes = await fetch(`/api/chapters?novelId=${novelId}`);
    const chapters: { id: string; chapterId: string; status: string }[] =
      await chaptersRes.json();
    let chapter = chapters.find((c) => c.chapterId === chapterId);

    if (!chapter) {
      const createRes = await fetch("/api/chapters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ novelId, chapterId, originalText: text }),
      });
      const created = await createRes.json();
      if (!createRes.ok)
        throw new Error(created.error || "Failed to save chapter");
      chapter = created;
    }

    // If already translated, skip to reader.
    if (chapter!.status === "done") {
      router.push(`/novel/${novelId}/chapter/${chapter!.id}`);
      return;
    }

    setStep({ type: "loading", message: "Translating… this may take a moment" });

    const translateRes = await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chapterId: chapter!.id }),
    });
    const translateData = await translateRes.json();
    if (!translateRes.ok)
      throw new Error(translateData.error || "Translation failed");

    router.push(`/novel/${novelId}/chapter/${chapter!.id}`);
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  if (step.type === "loading") {
    return (
      <div className="rounded-lg border border-zinc-200 bg-white px-4 py-6 text-center">
        <p className="text-sm text-zinc-500 animate-pulse">{step.message}</p>
      </div>
    );
  }

  if (step.type === "naming") {
    return (
      <form
        onSubmit={handleConfirmName}
        className="rounded-lg border border-zinc-200 bg-white p-5 space-y-4"
      >
        <p className="text-sm text-zinc-600">
          New novel detected (
          <span className="font-mono text-xs bg-zinc-100 px-1 py-0.5 rounded">
            {step.seriesId}
          </span>
          ). Give it a name:
        </p>
        <input
          type="text"
          value={novelName}
          onChange={(e) => setNovelName(e.target.value)}
          placeholder="e.g. The Lady Wants to Rest"
          className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-400"
          autoFocus
        />
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={!novelName.trim()}
            className="rounded bg-zinc-900 px-4 py-2 text-sm text-white hover:bg-zinc-700 disabled:opacity-40 transition-colors"
          >
            Translate
          </button>
          <button
            type="button"
            onClick={() => { setStep({ type: "idle" }); setNovelName(""); }}
            className="rounded border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>
    );
  }

  // idle or error — show the URL input
  return (
    <div className="space-y-2">
      {step.type === "error" && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">
          {step.message}
        </p>
      )}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://ncode.syosetu.com/n5091lx/3/"
          className="flex-1 rounded border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-400"
        />
        <button
          type="submit"
          disabled={!url.trim()}
          className="rounded bg-zinc-900 px-4 py-2 text-sm text-white hover:bg-zinc-700 disabled:opacity-40 transition-colors"
        >
          Translate
        </button>
      </form>
    </div>
  );
}
