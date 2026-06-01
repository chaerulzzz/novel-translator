"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type ExtractResponse = {
  mode?: ExtractMode;
  scannedChapters?: number;
  suggestedTerms?: number;
  createdTerms?: number;
  remainingUnscannedChapters?: number | null;
  warnings?: string[];
  error?: string;
};

type ExtractMode = "first" | "latest" | "range" | "nextUnscanned";

export function ExtractGlossaryButton({ novelId }: { novelId: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<ExtractMode>("first");
  const [batchSize, setBatchSize] = useState("10");
  const [startChapter, setStartChapter] = useState("1");
  const [endChapter, setEndChapter] = useState("20");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function buildRequestBody() {
    if (mode === "range") {
      return {
        mode,
        startChapter: Number(startChapter),
        endChapter: Number(endChapter),
      };
    }

    return {
      mode,
      maxChapters: Number(batchSize),
    };
  }

  async function handleExtract() {
    setLoading(true);
    setMessage(null);
    setError(null);

    try {
      const res = await fetch(`/api/glossary/${novelId}/extract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildRequestBody()),
      });
      const data = (await res.json()) as ExtractResponse;

      if (!res.ok) {
        throw new Error(data.error || "Glossary extraction failed");
      }

      const warningText =
        data.warnings && data.warnings.length > 0
          ? ` ${data.warnings.length} chapter${data.warnings.length === 1 ? "" : "s"} had warnings.`
          : "";
      const remainingText =
        typeof data.remainingUnscannedChapters === "number"
          ? ` ${data.remainingUnscannedChapters} unscanned chapter${data.remainingUnscannedChapters === 1 ? "" : "s"} remain.`
          : "";
      setMessage(
        `Scanned ${data.scannedChapters ?? 0} chapter${data.scannedChapters === 1 ? "" : "s"}, added ${data.createdTerms ?? 0} term${data.createdTerms === 1 ? "" : "s"}.${remainingText}${warningText}`
      );
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Glossary extraction failed"
      );
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-20 rounded border border-line bg-hover px-2 py-1 text-xs text-bright focus:outline-none focus:border-dim";

  return (
    <div className="space-y-2 rounded border border-line bg-card p-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <label className="block text-xs text-dim">Scan</label>
          <select
            value={mode}
            onChange={(event) => setMode(event.target.value as ExtractMode)}
            disabled={loading}
            className="rounded border border-line bg-hover px-2 py-1 text-xs text-bright focus:outline-none focus:border-dim"
          >
            <option value="first">First chapters</option>
            <option value="latest">Latest chapters</option>
            <option value="range">Chapter range</option>
            <option value="nextUnscanned">Next unscanned</option>
          </select>
        </div>

        {mode === "range" ? (
          <>
            <div className="space-y-1">
              <label className="block text-xs text-dim">Start</label>
              <input
                type="number"
                min="1"
                value={startChapter}
                onChange={(event) => setStartChapter(event.target.value)}
                disabled={loading}
                className={inputClass}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-dim">End</label>
              <input
                type="number"
                min="1"
                value={endChapter}
                onChange={(event) => setEndChapter(event.target.value)}
                disabled={loading}
                className={inputClass}
              />
            </div>
          </>
        ) : (
          <div className="space-y-1">
            <label className="block text-xs text-dim">Chapters</label>
            <input
              type="number"
              min="1"
              max="25"
              value={batchSize}
              onChange={(event) => setBatchSize(event.target.value)}
              disabled={loading}
              className={inputClass}
            />
          </div>
        )}

        <button
          onClick={handleExtract}
          disabled={loading}
          className="rounded border border-line px-3 py-1 text-xs text-dim hover:text-bright hover:bg-hover disabled:opacity-50 transition-colors"
        >
          {loading ? "Extracting glossary..." : "Extract Glossary"}
        </button>
      </div>

      <p className="text-xs text-dim">
        Glossary extraction uses AI calls. Large ranges may take time and use API credits.
      </p>
      {mode === "nextUnscanned" && (
        <p className="text-xs text-dim">
          Next unscanned skips chapters already processed by this glossary extractor.
        </p>
      )}
      {message && <p className="text-xs text-dim">{message}</p>}
      {error && <p className="text-xs text-accent">{error}</p>}
    </div>
  );
}
