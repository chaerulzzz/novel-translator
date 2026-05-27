import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { normalizeProviderModel } from "@/lib/ai-models";
import type { Prisma } from "@/app/generated/prisma/client";
import {
  extractGlossarySuggestions,
  type GlossaryEntry,
  type TranslationConfig,
} from "@/lib/translator";

type Params = { params: Promise<{ novelId: string }> };
type Provider = "deepseek" | "anthropic" | "openai";
type ExtractMode = "first" | "latest" | "range" | "nextUnscanned";

const DEFAULT_BATCH_SIZE = 10;
const HARD_MAX_BATCH_SIZE = 25;
const MAX_TEXT_CHARS_PER_SIDE = 4500;

const ENV_KEYS: Record<Provider, string | undefined> = {
  deepseek: process.env.DEEPSEEK_API_KEY,
  anthropic: process.env.ANTHROPIC_API_KEY,
  openai: process.env.OPENAI_API_KEY,
};

function isProvider(value: string): value is Provider {
  return value === "deepseek" || value === "anthropic" || value === "openai";
}

function normalizeGlossaryType(type: string | undefined): string {
  const value = type?.toLowerCase().trim();
  if (
    value === "character" ||
    value === "place" ||
    value === "term" ||
    value === "title" ||
    value === "other"
  ) {
    return value;
  }
  if (value === "location") return "place";
  if (value === "organization" || value === "company" || value === "publisher") {
    return "term";
  }
  return "other";
}

function isExtractMode(value: unknown): value is ExtractMode {
  return (
    value === "first" ||
    value === "latest" ||
    value === "range" ||
    value === "nextUnscanned"
  );
}

function parseBatchSize(value: unknown): number {
  return Math.min(
    HARD_MAX_BATCH_SIZE,
    Math.max(1, Number(value) || DEFAULT_BATCH_SIZE)
  );
}

function parseRequiredChapterNumber(value: unknown, fieldName: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`${fieldName} must be a positive whole number.`);
  }
  return parsed;
}

async function getAccessibleNovel(novelId: string) {
  // Future auth: replace this with requireUser() and scope by userId:
  // prisma.novel.findFirst({ where: { id: novelId, userId: user.id } })
  return prisma.novel.findUnique({ where: { id: novelId } });
}

async function loadTranslationConfig(): Promise<TranslationConfig> {
  const settings = await prisma.settings.findUnique({ where: { id: "default" } });

  if (!settings) {
    throw new Error("Settings not found. Configure your AI provider in settings.");
  }
  if (!isProvider(settings.aiProvider)) {
    throw new Error(`Unsupported AI provider "${settings.aiProvider}".`);
  }

  const dbKey =
    settings.aiProvider === "deepseek"
      ? settings.deepseekKey
      : settings.aiProvider === "anthropic"
        ? settings.anthropicKey
        : settings.openaiKey;

  const apiKey = dbKey || ENV_KEYS[settings.aiProvider] || null;
  if (!apiKey) {
    throw new Error(
      `No API key configured for provider "${settings.aiProvider}". Add your key in settings or set ${settings.aiProvider.toUpperCase()}_API_KEY.`
    );
  }

  return {
    provider: settings.aiProvider,
    model: normalizeProviderModel(settings.aiProvider, settings.aiModel),
    apiKey,
    temperature: settings.temperature,
    systemPrompt:
      "Extract glossary terms from novel source text and its English translation. Return only valid JSON.",
  };
}

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { novelId } = await params;
    const body = await request.json().catch(() => ({}));
    const mode: ExtractMode = isExtractMode(body.mode) ? body.mode : "latest";
    const maxChapters = parseBatchSize(body.maxChapters);
    const startChapter =
      mode === "range"
        ? parseRequiredChapterNumber(body.startChapter, "startChapter")
        : null;
    const endChapter =
      mode === "range"
        ? parseRequiredChapterNumber(body.endChapter, "endChapter")
        : null;

    if (
      mode === "range" &&
      startChapter !== null &&
      endChapter !== null &&
      startChapter > endChapter
    ) {
      throw new Error("startChapter must be less than or equal to endChapter.");
    }

    const novel = await getAccessibleNovel(novelId);
    if (!novel) {
      return NextResponse.json({ error: "Novel not found" }, { status: 404 });
    }

    const config = await loadTranslationConfig();
    const chapterWhere: Prisma.ChapterWhereInput = {
      novelId: novel.id,
      status: "done",
      translatedText: { not: null },
      ...(mode === "nextUnscanned" && {
        glossaryScans: {
          none: { novelId: novel.id },
        },
      }),
      ...(mode === "range" &&
        startChapter !== null &&
        endChapter !== null && {
          chapterNumber: {
            gte: startChapter,
            lte: endChapter,
          },
        }),
    };
    const chapterOrderBy =
      mode === "latest"
        ? [{ translatedAt: "desc" as const }, { createdAt: "desc" as const }]
        : [{ chapterNumber: "asc" as const }, { chapterId: "asc" as const }];

    const [chapters, existingGlossary] = await Promise.all([
      prisma.chapter.findMany({
        where: chapterWhere,
        orderBy: chapterOrderBy,
        take: maxChapters,
        select: {
          id: true,
          title: true,
          originalText: true,
          translatedText: true,
        },
      }),
      prisma.glossaryEntry.findMany({
        where: { novelId: novel.id },
        select: {
          original: true,
          translated: true,
          type: true,
          description: true,
        },
      }),
    ]);

    const existingOriginals = new Set(
      existingGlossary.map((entry) => entry.original.trim())
    );
    const unique = new Map<string, GlossaryEntry>();
    const warnings: string[] = [];
    let scannedCharacters = 0;

    const scannedChapterIds: string[] = [];

    for (const chapter of chapters) {
      const originalSample = chapter.originalText.slice(0, MAX_TEXT_CHARS_PER_SIDE);
      const translatedSample = (chapter.translatedText ?? "").slice(
        0,
        MAX_TEXT_CHARS_PER_SIDE
      );
      scannedCharacters += originalSample.length + translatedSample.length;

      try {
        const suggestions = await extractGlossarySuggestions(
          originalSample,
          translatedSample,
          novel.sourceLanguage,
          [...existingGlossary, ...unique.values()],
          config
        );

        for (const suggestion of suggestions) {
          const original = suggestion.original.trim();
          const translated = suggestion.translated.trim();
          if (!original || !translated) continue;
          if (existingOriginals.has(original) || unique.has(original)) continue;

          unique.set(original, {
            original,
            translated,
            type: normalizeGlossaryType(suggestion.type),
            description: suggestion.description?.trim() || null,
          });
        }
        scannedChapterIds.push(chapter.id);
      } catch (error) {
        const label = chapter.title ?? chapter.id;
        const message =
          error instanceof Error ? error.message : "Glossary extraction failed";
        warnings.push(`${label}: ${message}`);
      }
    }

    let createdTerms = 0;
    for (const entry of unique.values()) {
      await prisma.glossaryEntry.upsert({
        where: {
          novelId_original: {
            novelId: novel.id,
            original: entry.original,
          },
        },
        update: {},
        create: {
          novelId: novel.id,
          original: entry.original,
          translated: entry.translated,
          description: entry.description?.trim() || null,
          type: entry.type,
          isConfirmed: false,
          autoDetected: true,
        },
      });
      createdTerms += 1;
    }

    if (scannedChapterIds.length > 0) {
      await Promise.all(
        scannedChapterIds.map((chapterId) =>
          prisma.glossaryScan.upsert({
            where: {
              novelId_chapterId: {
                novelId: novel.id,
                chapterId,
              },
            },
            update: {},
            create: {
              novelId: novel.id,
              chapterId,
            },
          })
        )
      );
    }

    const remainingUnscannedChapters =
      mode === "nextUnscanned"
        ? await prisma.chapter.count({
            where: {
              novelId: novel.id,
              status: "done",
              translatedText: { not: null },
              glossaryScans: {
                none: { novelId: novel.id },
              },
            },
          })
        : null;

    return NextResponse.json({
      mode,
      scannedChapters: chapters.length,
      scannedCharacters,
      suggestedTerms: unique.size,
      createdTerms,
      skippedExistingTerms: existingOriginals.size,
      remainingUnscannedChapters,
      warnings,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Glossary extraction failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
