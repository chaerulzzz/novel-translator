"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type ImportResponse = {
  novelId?: string;
  importedChapters?: number;
  translated?: boolean;
  sourceLanguage?: string;
  error?: string;
  code?: string;
};

export function EpubImportForm() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [novelName, setNovelName] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function handleSubmit(e: { preventDefault(): void }) {
    e.preventDefault();
    if (!file) return;

    setError(null);
    setStatus("Importing EPUB…");
    setIsImporting(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      if (novelName.trim()) {
        formData.append("novelName", novelName.trim());
      }

      const response = await fetch("/api/import-epub", {
        method: "POST",
        body: formData,
      });
      const data = (await response.json()) as ImportResponse;

      if (
        response.status === 409 &&
        data.code === "EPUB_ALREADY_IMPORTED" &&
        data.novelId
      ) {
        setStatus("This EPUB was already imported. Opening existing novel…");
        router.push(`/novel/${data.novelId}`);
        return;
      }

      if (!response.ok || !data.novelId) {
        throw new Error(data.error || "Failed to import EPUB");
      }

      setStatus(
        data.translated
          ? "EPUB imported and translated. Opening novel…"
          : "EPUB imported. Opening novel…"
      );
      router.push(`/novel/${data.novelId}`);
    } catch (err) {
      setStatus(null);
      setError(err instanceof Error ? err.message : "Failed to import EPUB");
    } finally {
      setIsImporting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded border border-line bg-card p-4"
    >
      <div className="space-y-1">
        <label className="block text-xs font-medium text-dim">EPUB file</label>
        <input
          type="file"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="block w-full text-xs text-dim file:mr-3 file:rounded file:border file:border-line file:bg-hover file:px-3 file:py-1 file:text-xs file:text-bright hover:file:bg-card"
          disabled={isImporting}
        />
      </div>

      <div className="space-y-1">
        <label className="block text-xs font-medium text-dim">
          Novel name (optional)
        </label>
        <input
          type="text"
          value={novelName}
          onChange={(e) => setNovelName(e.target.value)}
          placeholder="Leave empty to use EPUB title"
          className="w-full rounded border border-line bg-base px-3 py-2 text-sm text-bright placeholder:text-[#666] focus:border-dim focus:outline-none"
          disabled={isImporting}
        />
      </div>

      <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
        <button
          type="submit"
          disabled={!file || isImporting}
          className="rounded border border-line px-3 py-2 text-xs text-dim transition-colors hover:bg-hover hover:text-bright disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isImporting ? "Importing…" : "Import EPUB"}
        </button>
        <p className="text-xs text-dim">
          Non-English EPUBs will be translated before saving.
        </p>
      </div>

      {status ? <p className="text-xs text-dim">{status}</p> : null}
      {error ? <p className="text-xs text-accent">{error}</p> : null}
    </form>
  );
}
