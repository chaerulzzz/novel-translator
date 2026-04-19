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
      title: string | null;
    }
  | {
      // Waiting for extension to extract Kakao Page text
      type: "waiting-extension";
      site: string;
      seriesId: string;
      chapterId: string;
      sourceLanguage: string;
      novelId: string | null; // null = new novel (need naming step after)
    }
  | { type: "error"; message: string };

const SIDE_STORY_RE = /외전/;
const EPISODE_NUM_RE = /^(\d+)\s*[화회]/;

function parseChapterNumber(title: string): number | null {
  const numMatch = title.match(EPISODE_NUM_RE);
  if (numMatch) {
    const num = parseInt(numMatch[1], 10);
    // Side stories like "외전 1화" get offset so they sort after main chapters
    if (SIDE_STORY_RE.test(title)) return 10000 + num;
    return num;
  }
  // Pure text title with no episode number — check if it's a side story
  if (SIDE_STORY_RE.test(title)) {
    const anyNum = title.match(/\d+/);
    return anyNum ? 10000 + parseInt(anyNum[0], 10) : 10000;
  }
  // No recognizable pattern
  const anyNum = title.match(/\d+/);
  return anyNum ? parseInt(anyNum[0], 10) : null;
}

async function readJsonResponse<T>(
  response: Response,
  fallback: string
): Promise<T> {
  const text = await response.text();

  if (!text.trim()) {
    const status = response.status
      ? ` (${response.status}${response.statusText ? ` ${response.statusText}` : ""})`
      : "";
    throw new Error(`${fallback}${status}`);
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    const status = response.status
      ? ` (${response.status}${response.statusText ? ` ${response.statusText}` : ""})`
      : "";
    throw new Error(`${fallback}${status}`);
  }
}

async function readResponseError(
  response: Response,
  fallback: string
): Promise<string> {
  const text = await response.text();
  if (!text.trim()) return fallback;

  try {
    const data = JSON.parse(text) as { error?: unknown };
    return typeof data.error === "string" && data.error.trim()
      ? data.error
      : fallback;
  } catch {
    return fallback;
  }
}

function appendExtractionTrigger(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.hash = parsed.hash
      ? `${parsed.hash}&_nt_extract=1`
      : "_nt_extract";
    return parsed.toString();
  } catch {
    const separator = rawUrl.includes("#") ? "&_nt_extract=1" : "#_nt_extract";
    return rawUrl + separator;
  }
}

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
      const extractData = await readJsonResponse<{
        error?: string;
        needsExtension?: boolean;
        site: string;
        seriesId: string;
        chapterId: string;
        text: string;
        sourceLanguage: string;
      }>(extractRes, "Failed to extract text");

      // Site needs the Chrome extension (Kakao Page, or 403-blocked sites)
      if (!extractRes.ok && extractData.needsExtension) {
        await handleExtensionExtraction(url, extractData);
        return;
      }

      if (!extractRes.ok)
        throw new Error(extractData.error || "Failed to extract text");

      const { text, seriesId, chapterId, site, sourceLanguage } = extractData;
      await routeToNovel(seriesId, site, chapterId, text, sourceLanguage);
    } catch (err) {
      setStep({
        type: "error",
        message: err instanceof Error ? err.message : "Something went wrong",
      });
    }
  }

  /**
   * Extension-based extraction flow (Kakao Page, Cloudflare-blocked sites, etc.):
   * 1. Get seriesId + chapterId from the extract API response (or parse client-side for Kakao).
   * 2. Open the chapter in a new tab — the extension extracts and POSTs to /api/receive-text.
   * 3. Poll /api/receive-text until text arrives (up to 90 s).
   * 4. Once received, proceed with the normal novel → translate → navigate flow.
   */
  async function handleExtensionExtraction(
    rawUrl: string,
    extractData: { site: string; seriesId?: string; chapterId?: string }
  ) {
    const site = extractData.site;
    let seriesId: string;
    let chapterId: string;

    if (site === "kakaopage") {
      // Parse from URL for Kakao
      const match = rawUrl.match(/\/content\/(\d+)\/viewer\/(\d+)/);
      if (!match) {
        setStep({ type: "error", message: "Could not parse Kakao Page URL." });
        return;
      }
      seriesId = match[1];
      chapterId = match[2];
    } else if (extractData.seriesId && extractData.chapterId) {
      // Server already parsed these for us (generic adapter 403 fallback)
      seriesId = extractData.seriesId;
      chapterId = extractData.chapterId;
    } else {
      setStep({ type: "error", message: "Could not determine series/chapter from URL." });
      return;
    }

    const sourceLanguage = site === "kakaopage" ? "ko" : "auto";

    // Check if novel already exists
    const novelsRes = await fetch("/api/novels");
    const novels: { id: string; site: string; seriesId: string }[] =
      await readJsonResponse(
        novelsRes,
        "Failed to load novels"
      );
    const existing = novels.find(
      (n) => n.site === site && n.seriesId === seriesId
    );

    // Open the URL in a new tab. For non-Kakao sites, append #_nt_extract
    // so the generic content script knows to activate.
    if (site === "kakaopage") {
      window.open(rawUrl, "_blank");
    } else {
      window.open(appendExtractionTrigger(rawUrl), "_blank", "noopener,noreferrer");
    }

    setStep({
      type: "waiting-extension",
      site,
      seriesId,
      chapterId,
      sourceLanguage,
      novelId: existing?.id ?? null,
    });

    // Poll for the text
    const result = await pollForExtractedText(site, seriesId, chapterId, 90_000);

    if (!result) {
      setStep({
        type: "error",
        message:
          "Extension did not send any text within 90 seconds. Make sure the Novel Translator extension is installed and the tab has finished loading.",
      });
      return;
    }

    const { text, title, sourceLanguage: detectedSourceLanguage } = result;
    const finalSourceLanguage = detectedSourceLanguage ?? sourceLanguage;

    if (existing) {
      await translateAndNavigate(existing.id, chapterId, text, title);
    } else {
      // Need a name — transition to naming step
      setStep({
        type: "naming",
        seriesId,
        site,
        chapterId,
        text,
        sourceLanguage: finalSourceLanguage,
        title,
      });
    }
  }

  /**
   * Polls GET /api/receive-text every second until text is ready or timeout.
   */
  async function pollForExtractedText(
    site: string,
    seriesId: string,
    chapterId: string,
    timeoutMs: number
  ): Promise<{ text: string; title: string | null; sourceLanguage: string | null } | null> {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      await sleep(1000);
      try {
        const res = await fetch(
          `/api/receive-text?site=${site}&seriesId=${encodeURIComponent(seriesId)}&chapterId=${encodeURIComponent(chapterId)}`
        );
        const data = await readJsonResponse<{
          ready?: boolean;
          text?: string;
          title?: string | null;
          sourceLanguage?: string | null;
        }>(res, "Failed to read extension result");

        if (data.ready && data.text) {
          return {
            text: data.text as string,
            title: data.title ?? null,
            sourceLanguage: typeof data.sourceLanguage === "string" ? data.sourceLanguage : null,
          };
        }
      } catch {
        // ignore transient fetch errors during polling
      }
    }

    return null;
  }

  async function routeToNovel(
    seriesId: string,
    site: string,
    chapterId: string,
    text: string,
    sourceLanguage: string
  ) {
    const novelsRes = await fetch("/api/novels");
    const novels: { id: string; site: string; seriesId: string }[] =
      await readJsonResponse(
        novelsRes,
        "Failed to load novels"
      );
    const existing = novels.find(
      (n) => n.site === site && n.seriesId === seriesId
    );

    if (existing) {
      await translateAndNavigate(existing.id, chapterId, text, null);
    } else {
      setStep({ type: "naming", seriesId, site, chapterId, text, sourceLanguage, title: null });
    }
  }

  async function handleConfirmName(e: { preventDefault(): void }) {
    e.preventDefault();
    if (step.type !== "naming" || !novelName.trim()) return;

    const { seriesId, site, chapterId, text, sourceLanguage, title } = step;
    setStep({ type: "loading", message: "Creating novel…" });

    try {
      const novelRes = await fetch("/api/novels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: novelName, site, seriesId, sourceLanguage }),
      });
      const novel = await readJsonResponse<{ id: string; error?: string }>(
        novelRes,
        "Failed to create novel"
      );
      if (!novelRes.ok) throw new Error(novel.error || "Failed to create novel");

      await translateAndNavigate(novel.id, chapterId, text, title);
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
    text: string,
    title: string | null
  ) {
    setStep({ type: "loading", message: "Saving chapter…" });

    const chaptersRes = await fetch(`/api/chapters?novelId=${novelId}`);
    const chapters: { id: string; chapterId: string; status: string }[] =
      await readJsonResponse(
        chaptersRes,
        "Failed to load chapters"
      );
    let chapter = chapters.find((c) => c.chapterId === chapterId);

    if (!chapter) {
      // Parse chapter number from title like "121화" → 121
      // Side stories (외전) get offset by 10000 so they sort after main chapters
      const chapterNumber = title ? parseChapterNumber(title) : null;

      const createRes = await fetch("/api/chapters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ novelId, chapterId, originalText: text, title, chapterNumber }),
      });
      const created = await readJsonResponse<{
        id: string;
        chapterId: string;
        status: string;
        error?: string;
      }>(createRes, "Failed to save chapter");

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
    if (!translateRes.ok) {
      const message = await readResponseError(translateRes, "Translation failed");
      throw new Error(message);
    }

    router.push(`/novel/${novelId}/chapter/${chapter!.id}`);
  }

  // ── Render ────────────────────────────────────────────────────────────────

  if (step.type === "loading") {
    return (
      <div className="rounded border border-line bg-card px-4 py-6 text-center">
        <p className="text-sm text-dim animate-pulse">{step.message}</p>
      </div>
    );
  }

  if (step.type === "waiting-extension") {
    return (
      <div className="rounded border border-line bg-card px-4 py-8 text-center space-y-3">
        <p className="text-sm text-bright font-medium">
          Waiting for the extension to extract chapter text…
        </p>
        <p className="text-xs text-dim">
          {step.site === "kakaopage"
            ? "A Kakao Page tab was opened. Flip past the cover page to the first text page — the extension will extract and send the text automatically."
            : "A new tab was opened. The extension will extract text from the page once it finishes loading."}
          {" "}This page will continue once it receives the text (up to 90 s).
        </p>
        <p className="text-xs text-dim animate-pulse">Polling…</p>
        <button
          type="button"
          onClick={() => setStep({ type: "idle" })}
          className="mt-2 rounded border border-line px-4 py-2 text-xs text-dim hover:text-bright hover:bg-hover transition-colors"
        >
          Cancel
        </button>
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
          placeholder="https://ncode.syosetu.com/n5091lx/3/ or https://page.kakao.com/content/…"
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
