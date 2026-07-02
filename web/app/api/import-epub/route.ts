import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { normalizeProviderModel } from "@/lib/ai-models";
import {
  normalizeSystemPrompt,
  translate,
  validateTranslatedText,
  type GlossaryEntry as TranslationGlossaryEntry,
  type TranslationConfig,
} from "@/lib/translator";
import {
  buildChapterCreateBatches,
  buildDuplicateImportPayload,
  buildEpubSeriesId,
  chunkTextForTranslation,
  detectEpubSourceLanguage,
  ensureUnzipAvailable,
  type EpubChapterDraft,
} from "@/lib/epub-import-foundation";
import * as cheerio from "cheerio";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

export const runtime = "nodejs";

type Provider = "deepseek" | "anthropic" | "openai";
type SourceLanguage = "en" | "ko" | "ja" | "zh";

type ParsedChapter = {
  title: string | null;
  text: string;
};

type ParsedEpub = {
  title: string | null;
  chapters: ParsedChapter[];
};

type ManifestItem = {
  href: string;
  mediaType: string | null;
};

const execFileAsync = promisify(execFile);
const MAX_CHARS_PER_CHUNK = 6000;
const CHAPTER_BATCH_SIZE = 25;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_CHAPTERS = 2000;
const GLOSSARY_SCAN_CHAPTER_LIMIT = 8;
const GLOSSARY_SCAN_CHUNK_SIZE = 3500;

const ENV_KEYS: Record<Provider, string | undefined> = {
  deepseek: process.env.DEEPSEEK_API_KEY,
  anthropic: process.env.ANTHROPIC_API_KEY,
  openai: process.env.OPENAI_API_KEY,
};

function isProvider(value: string): value is Provider {
  return value === "deepseek" || value === "anthropic" || value === "openai";
}

function normalizePath(input: string): string {
  return path.posix.normalize(input).replace(/^\.\/+/, "");
}

function cleanText(input: string): string {
  return input.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").trim();
}

async function unzipList(epubPath: string): Promise<string[]> {
  try {
    const result = await execFileAsync("unzip", ["-Z1", epubPath], {
      maxBuffer: 10 * 1024 * 1024,
    });
    const stdout = String(result.stdout);

    return stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  } catch {
    throw new Error("Invalid EPUB: could not read archive index");
  }
}

async function unzipReadText(epubPath: string, entryPath: string): Promise<string> {
  try {
    const result = await execFileAsync("unzip", ["-p", epubPath, entryPath], {
      maxBuffer: 30 * 1024 * 1024,
    });
    return String(result.stdout);
  } catch {
    throw new Error(`Invalid EPUB: could not read entry "${entryPath}"`);
  }
}

function getOpfPath(containerXml: string): string {
  const $ = cheerio.load(containerXml, { xmlMode: true });
  const opfPath = $("rootfile").attr("full-path");
  if (!opfPath) {
    throw new Error("Invalid EPUB: missing OPF path in META-INF/container.xml");
  }
  return normalizePath(opfPath);
}

function parseOpf(opfXml: string): {
  title: string | null;
  manifest: Map<string, ManifestItem>;
  spine: string[];
} {
  const $ = cheerio.load(opfXml, { xmlMode: true });
  const manifest = new Map<string, ManifestItem>();
  const spine: string[] = [];

  $("manifest > item").each((_, element) => {
    const id = $(element).attr("id");
    const href = $(element).attr("href");
    if (!id || !href) return;
    manifest.set(id, {
      href: normalizePath(href),
      mediaType: $(element).attr("media-type") ?? null,
    });
  });

  $("spine > itemref").each((_, element) => {
    const idref = $(element).attr("idref");
    if (idref) spine.push(idref);
  });

  const title = (
    $("metadata > dc\\:title").first().text() ||
    $("metadata > title").first().text()
  ).trim();

  return {
    title: title.length > 0 ? title : null,
    manifest,
    spine,
  };
}

function parseChapterDocument(xhtml: string, index: number): ParsedChapter {
  const $ = cheerio.load(xhtml);
  $("script, style, noscript").remove();

  const heading = cleanText(
    $("h1").first().text() ||
      $("h2").first().text() ||
      $("title").first().text()
  );

  const paragraphs = $("body p")
    .toArray()
    .map((el) => cleanText($(el).text()))
    .filter((line) => line.length > 0);

  const text =
    paragraphs.length > 0 ? paragraphs.join("\n\n") : cleanText($("body").text());

  return {
    title: heading.length > 0 ? heading : `Chapter ${index}`,
    text,
  };
}

async function parseEpub(fileBuffer: Buffer): Promise<ParsedEpub> {
  const tempDir = await mkdtemp(path.join(tmpdir(), "novel-translator-epub-"));
  const epubPath = path.join(tempDir, "upload.epub");

  try {
    await writeFile(epubPath, fileBuffer);

    const entries = new Set(await unzipList(epubPath));
    if (!entries.has("META-INF/container.xml")) {
      throw new Error("Invalid EPUB: META-INF/container.xml not found");
    }

    const containerXml = await unzipReadText(epubPath, "META-INF/container.xml");
    const opfPath = getOpfPath(containerXml);
    const opfXml = await unzipReadText(epubPath, opfPath);
    const { title, manifest, spine } = parseOpf(opfXml);

    const opfDir = path.posix.dirname(opfPath);
    const chapters: ParsedChapter[] = [];

    for (const idref of spine) {
      const item = manifest.get(idref);
      if (!item) continue;
      if (item.mediaType && !item.mediaType.includes("html")) continue;

      const resolved = normalizePath(path.posix.join(opfDir, item.href));
      const decoded = normalizePath(decodeURIComponent(resolved));
      const chapterPath = entries.has(resolved)
        ? resolved
        : entries.has(decoded)
          ? decoded
          : null;
      if (!chapterPath) continue;

      const chapterDoc = await unzipReadText(epubPath, chapterPath);
      const parsed = parseChapterDocument(chapterDoc, chapters.length + 1);
      if (parsed.text.length < 40) continue;
      chapters.push(parsed);

      if (chapters.length > MAX_CHAPTERS) {
        throw new Error(`EPUB has too many chapters (>${MAX_CHAPTERS}).`);
      }
    }

    if (chapters.length === 0) {
      throw new Error("No readable chapter content was found in this EPUB");
    }

    return { title, chapters };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

async function loadTranslationConfig(): Promise<TranslationConfig> {
  const settings = await prisma.settings.findUnique({
    where: { id: "default" },
  });

  if (!settings) {
    throw new Error("Settings not found. Configure your AI provider first.");
  }

  if (!isProvider(settings.aiProvider)) {
    throw new Error(`Unsupported AI provider: ${settings.aiProvider}`);
  }

  const provider = settings.aiProvider;
  const dbKey =
    provider === "deepseek"
      ? settings.deepseekKey
      : provider === "anthropic"
        ? settings.anthropicKey
        : settings.openaiKey;
  const apiKey = dbKey || ENV_KEYS[provider] || null;

  if (!apiKey) {
    throw new Error(
      `No API key configured for provider "${provider}". Add your key in settings or set ${provider.toUpperCase()}_API_KEY.`
    );
  }

  return {
    provider,
    model: normalizeProviderModel(provider, settings.aiModel),
    apiKey,
    temperature: settings.temperature,
    systemPrompt: normalizeSystemPrompt(settings.systemPrompt),
  };
}

async function loadOptionalTranslationConfig(): Promise<TranslationConfig | null> {
  try {
    return await loadTranslationConfig();
  } catch {
    return null;
  }
}

async function translateChapterText(
  text: string,
  sourceLanguage: SourceLanguage,
  config: TranslationConfig
): Promise<{
  translatedText: string;
  glossarySuggestions: TranslationGlossaryEntry[];
}> {
  const chunks = chunkTextForTranslation(text, MAX_CHARS_PER_CHUNK);
  const translatedChunks: string[] = [];
  const glossarySuggestions: TranslationGlossaryEntry[] = [];

  for (const chunk of chunks) {
    const result = await translate(chunk, sourceLanguage, [], config);
    const validation = validateTranslatedText(
      result.translatedText,
      sourceLanguage
    );
    if (!validation.ok) {
      throw new Error(validation.message);
    }
    translatedChunks.push(result.translatedText.trim());
    if (result.glossarySuggestions.length > 0) {
      glossarySuggestions.push(...result.glossarySuggestions);
    }
  }

  return {
    translatedText: translatedChunks.join("\n\n").trim(),
    glossarySuggestions,
  };
}

async function collectEnglishGlossarySuggestions(
  chapters: ParsedChapter[],
  config: TranslationConfig
): Promise<TranslationGlossaryEntry[]> {
  const glossarySuggestions: TranslationGlossaryEntry[] = [];

  for (const chapter of chapters.slice(0, GLOSSARY_SCAN_CHAPTER_LIMIT)) {
    const scanChunks = chunkTextForTranslation(chapter.text, GLOSSARY_SCAN_CHUNK_SIZE);
    for (const chunk of scanChunks) {
      const result = await translate(chunk, "en", [], config);
      if (result.glossarySuggestions.length > 0) {
        glossarySuggestions.push(...result.glossarySuggestions);
      }
    }
  }

  return glossarySuggestions;
}

async function persistChapterBatch(novelId: string, pending: EpubChapterDraft[]) {
  const batches = buildChapterCreateBatches(pending, CHAPTER_BATCH_SIZE);
  for (const batch of batches) {
    await prisma.chapter.createMany({
      data: batch.map((chapter) => ({ ...chapter, novelId })),
    });
  }
}

export async function POST(request: NextRequest) {
  let createdNovelId: string | null = null;
  let duplicateSeriesId: string | null = null;

  try {
    await ensureUnzipAvailable();

    const formData = await request.formData();
    const uploaded = formData.get("file");
    const novelNameFromUser = String(formData.get("novelName") ?? "").trim();

    if (!(uploaded instanceof File)) {
      return NextResponse.json({ error: "EPUB file is required" }, { status: 400 });
    }

    if (!uploaded.name.toLowerCase().endsWith(".epub")) {
      return NextResponse.json(
        { error: "Only .epub files are supported" },
        { status: 400 }
      );
    }

    if (uploaded.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        {
          error: `EPUB file is too large (max ${Math.floor(
            MAX_FILE_BYTES / (1024 * 1024)
          )}MB).`,
        },
        { status: 400 }
      );
    }

    const fileBuffer = Buffer.from(await uploaded.arrayBuffer());
    if (fileBuffer.length === 0) {
      return NextResponse.json({ error: "Uploaded file is empty" }, { status: 400 });
    }

    const parsed = await parseEpub(fileBuffer);
    const sampleText = parsed.chapters
      .slice(0, 5)
      .map((chapter) => chapter.text)
      .join("\n\n")
      .slice(0, 20000);

    const sourceLanguage = detectEpubSourceLanguage(sampleText);
    const shouldTranslate = sourceLanguage !== "en";
    const seriesId = buildEpubSeriesId(fileBuffer);
    duplicateSeriesId = seriesId;

    const existingNovel = await prisma.novel.findUnique({
      where: {
        site_seriesId: {
          site: "epub",
          seriesId,
        },
      },
      select: { id: true },
    });

    if (existingNovel) {
      return NextResponse.json(buildDuplicateImportPayload(existingNovel.id), {
        status: 409,
      });
    }

    const translationConfig = shouldTranslate ? await loadTranslationConfig() : null;
    const glossaryConfig = shouldTranslate
      ? translationConfig
      : await loadOptionalTranslationConfig();
    const fallbackName =
      parsed.title || uploaded.name.replace(/\.epub$/i, "").trim() || "Imported EPUB";

    let novelId: string;
    try {
      const novel = await prisma.novel.create({
        data: {
          name: novelNameFromUser || fallbackName,
          site: "epub",
          seriesId,
          sourceLanguage,
        },
        select: { id: true },
      });
      novelId = novel.id;
      createdNovelId = novel.id;
    } catch (error) {
      if (error instanceof Error && error.message.includes("Unique constraint")) {
        const raced = await prisma.novel.findUnique({
          where: {
            site_seriesId: { site: "epub", seriesId },
          },
          select: { id: true },
        });
        if (raced) {
          return NextResponse.json(buildDuplicateImportPayload(raced.id), {
            status: 409,
          });
        }
      }
      throw error;
    }

    const pendingBatch: EpubChapterDraft[] = [];
    const collectedGlossary: TranslationGlossaryEntry[] = [];

    for (let index = 0; index < parsed.chapters.length; index++) {
      const chapter = parsed.chapters[index];
      const chapterNumber = index + 1;
      const chapterId = `epub-${String(chapterNumber).padStart(5, "0")}`;
      const title = chapter.title ?? `Chapter ${chapterNumber}`;

      let translatedText = chapter.text;
      let modelUsed: string | null = null;

      if (shouldTranslate && translationConfig) {
        const translated = await translateChapterText(
          chapter.text,
          sourceLanguage,
          translationConfig
        );
        translatedText = translated.translatedText;
        if (translated.glossarySuggestions.length > 0) {
          collectedGlossary.push(...translated.glossarySuggestions);
        }
        modelUsed = translationConfig.model;
      }

      pendingBatch.push({
        chapterId,
        chapterNumber,
        title,
        originalText: chapter.text,
        translatedText,
        status: "done",
        modelUsed,
        translatedAt: new Date(),
        errorMessage: null,
      });

      if (pendingBatch.length >= CHAPTER_BATCH_SIZE) {
        await persistChapterBatch(novelId, pendingBatch);
        pendingBatch.length = 0;
      }
    }

    if (pendingBatch.length > 0) {
      await persistChapterBatch(novelId, pendingBatch);
    }

    let newGlossaryTerms = 0;
    let glossaryWarning: string | null = null;
    try {
      if (!shouldTranslate && glossaryConfig) {
        const englishSuggestions = await collectEnglishGlossarySuggestions(
          parsed.chapters,
          glossaryConfig
        );
        if (englishSuggestions.length > 0) {
          collectedGlossary.push(...englishSuggestions);
        }
      }

      if (collectedGlossary.length > 0) {
        const unique = new Map<string, TranslationGlossaryEntry>();
        for (const suggestion of collectedGlossary) {
          const original = suggestion.original?.trim();
          const translated = suggestion.translated?.trim();
          if (!original || !translated) continue;
          const type = suggestion.type?.trim() || "other";
          const description = suggestion.description?.trim() || "";
          if (!unique.has(original)) {
            unique.set(original, { original, translated, type, description });
          }
        }

        newGlossaryTerms = unique.size;
        await Promise.all(
          Array.from(unique.values()).map((entry) =>
            prisma.glossaryEntry.upsert({
              where: {
                novelId_original: {
                  novelId,
                  original: entry.original,
                },
              },
              update: {},
              create: {
                novelId,
                original: entry.original,
                translated: entry.translated,
                description: entry.description || null,
                type: entry.type,
                isConfirmed: false,
                autoDetected: true,
              },
            })
          )
        );
      }
    } catch (error) {
      glossaryWarning =
        error instanceof Error ? error.message : "Glossary enrichment failed";
      console.warn("EPUB import glossary enrichment failed:", glossaryWarning);
    }

    return NextResponse.json(
      {
        novelId,
        importedChapters: parsed.chapters.length,
        translated: shouldTranslate,
        sourceLanguage,
        newGlossaryTerms,
        glossaryWarning,
      },
      { status: 201 }
    );
  } catch (error) {
    if (
      duplicateSeriesId &&
      error instanceof Error &&
      error.message.includes("Unique constraint")
    ) {
      const existing = await prisma.novel.findUnique({
        where: {
          site_seriesId: { site: "epub", seriesId: duplicateSeriesId },
        },
        select: { id: true },
      });
      if (existing) {
        return NextResponse.json(buildDuplicateImportPayload(existing.id), {
          status: 409,
        });
      }
    }

    if (createdNovelId) {
      await prisma.novel.delete({ where: { id: createdNovelId } }).catch(() => {});
    }

    const message = error instanceof Error ? error.message : "Failed to import EPUB";
    const isBadRequest =
      message.startsWith("Invalid EPUB") ||
      message.includes("No readable chapter content") ||
      message.includes("Settings not found") ||
      message.includes("No API key configured") ||
      message.includes("too large") ||
      message.includes("too many chapters") ||
      message.includes("requires the 'unzip'");

    return NextResponse.json({ error: message }, { status: isBadRequest ? 400 : 500 });
  }
}
