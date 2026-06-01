import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type EpubChapterDraft = {
  chapterId: string;
  chapterNumber: number;
  title: string;
  originalText: string;
  translatedText: string;
  status: "pending" | "translating" | "done" | "error";
  modelUsed: string | null;
  translatedAt: Date | null;
  errorMessage: string | null;
};

export type DuplicateImportPayload = {
  code: "EPUB_ALREADY_IMPORTED";
  error: string;
  novelId: string;
};

const HANGUL_RE = /[\uAC00-\uD7AF]/g;
const HIRAGANA_KATAKANA_RE = /[\u3040-\u30FF]/g;
const HAN_RE = /[\u4E00-\u9FFF]/g;

export async function ensureUnzipAvailable(): Promise<void> {
  try {
    await execFileAsync("unzip", ["-v"], { maxBuffer: 1024 * 1024 });
  } catch {
    throw new Error(
      "EPUB import requires the 'unzip' binary, but it is not available in this runtime. Install unzip and retry."
    );
  }
}

export function buildEpubSeriesId(fileBuffer: Buffer): string {
  return `epub:${createHash("sha1")
    .update(fileBuffer)
    .digest("hex")
    .slice(0, 16)}`;
}

export function buildDuplicateImportPayload(novelId: string): DuplicateImportPayload {
  return {
    code: "EPUB_ALREADY_IMPORTED",
    error: "This EPUB has already been imported",
    novelId,
  };
}

export function detectEpubSourceLanguage(text: string): "en" | "ko" | "ja" | "zh" {
  const sample = text.slice(0, 12000);
  const hangul = (sample.match(HANGUL_RE) ?? []).length;
  const kana = (sample.match(HIRAGANA_KATAKANA_RE) ?? []).length;
  const han = (sample.match(HAN_RE) ?? []).length;

  if (hangul > 0) return "ko";
  if (kana > 0) return "ja";
  if (han > 0) return "zh";

  const asciiLetters = (sample.match(/[A-Za-z]/g) ?? []).length;
  const englishWords = (sample.match(/\b[A-Za-z]{2,}\b/g) ?? []).length;
  const nonAscii = (sample.match(/[^\x00-\x7F]/g) ?? []).length;

  const mostlyAscii = asciiLetters > nonAscii * 2;
  if (englishWords >= 6 && asciiLetters >= 40 && mostlyAscii) {
    return "en";
  }

  // If we see substantial non-ASCII but cannot classify KO/JA/ZH confidently,
  // force translation instead of incorrectly treating it as English.
  if (nonAscii > 20) {
    return "ko";
  }

  return "en";
}

export function chunkTextForTranslation(text: string, maxChars: number): string[] {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (paragraphs.length === 0) return [text];

  const chunks: string[] = [];
  let current = "";

  for (const paragraph of paragraphs) {
    if (paragraph.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      for (let i = 0; i < paragraph.length; i += maxChars) {
        chunks.push(paragraph.slice(i, i + maxChars));
      }
      continue;
    }

    const next = current ? `${current}\n\n${paragraph}` : paragraph;
    if (next.length > maxChars) {
      chunks.push(current);
      current = paragraph;
    } else {
      current = next;
    }
  }

  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [text];
}

export function buildChapterCreateBatches(
  chapters: EpubChapterDraft[],
  batchSize: number
): EpubChapterDraft[][] {
  const size = Math.max(1, batchSize);
  const batches: EpubChapterDraft[][] = [];

  for (let i = 0; i < chapters.length; i += size) {
    batches.push(chapters.slice(i, i + size));
  }

  return batches;
}
