"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Step =
  | { type: "idle" }
  | { type: "loading"; message: string }
  | {
      type: "naming";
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

  async function handleSubmit(e: { preventDefault(): void }) {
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

      const novelsRes = await fetch("/api/novels");
      const novels: { id: string; site: string; seriesId: string }[] =
        await novelsRes.json();
      const existing = novels.find(
        (n) => n.site === site && n.seriesId === seriesId
      );

      if (existing) {
        await translateAndNavigate(existing.id, chapterId, text);
      } else {
        setStep({ type: "naming", seriesId, site, chapterId, text, sourceLanguage });
      }
    } catch (err) {
      setStep({
        type: "error",
        message: err instanceof Error ? err.message : "Something went wrong",
      });
    }
  }

  async function handleConfirmName(e: { preventDefault(): void }) {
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

  async function translateAndNavigate(
    novelId: string,
    chapterId: string,
    text: string
  ) {
    setStep({ type: "loading", message: "Saving chapter…" });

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

  if (step.type === "loading") {
    return (
      <div className="rounded border border-line bg-card px-4 py-6 text-center">
        <p className="text-sm text-dim animate-pulse">{step.message}</p>
      </div>
    );
  }

  if (step.type === "naming") {
    return (
      <form
        onSubmit={handleConfirmName}
        className="rounded border border-line bg-card p-5 space-y-4"
      >
        <p className="text-sm text-dim">
          New novel detected (
          <span className="font-mono text-xs bg-hover px-1.5 py-0.5 rounded text-bright">
            {step.seriesId}
          </span>
          ). Give it a name:
        </p>
        <input
          type="text"
          value={novelName}
          onChange={(e) => setNovelName(e.target.value)}
          placeholder="e.g. The Lady Wants to Rest"
          className="w-full rounded border border-line bg-hover px-3 py-2 text-sm text-bright placeholder-dim focus:outline-none focus:border-dim transition-colors"
          autoFocus
        />
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={!novelName.trim()}
            className="rounded bg-accent px-4 py-2 text-sm text-white font-medium hover:bg-[#c02020] disabled:opacity-40 transition-colors"
          >
            Translate
          </button>
          <button
            type="button"
            onClick={() => { setStep({ type: "idle" }); setNovelName(""); }}
            className="rounded border border-line px-4 py-2 text-sm text-dim hover:text-bright hover:bg-hover transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-2">
      {step.type === "error" && (
        <p className="text-sm text-accent bg-[#59001030] border border-[#59001080] rounded px-3 py-2">
          {step.message}
        </p>
      )}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://ncode.syosetu.com/n5091lx/3/"
          className="flex-1 rounded border border-line bg-card px-3 py-2 text-sm text-bright placeholder-dim focus:outline-none focus:border-dim transition-colors"
        />
        <button
          type="submit"
          disabled={!url.trim()}
          className="rounded bg-accent px-4 py-2 text-sm text-white font-medium hover:bg-[#c02020] disabled:opacity-40 transition-colors"
        >
          Translate
        </button>
      </form>
    </div>
  );
}
