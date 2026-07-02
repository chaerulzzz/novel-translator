// POST /api/translate
// Body: { chapterId: string }
//
// Loads the chapter + novel + settings + glossary from the DB,
// calls the AI translation API, saves the result, and returns the updated chapter.

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { normalizeProviderModel } from "@/lib/ai-models";
import {
  normalizeSystemPrompt,
  translate,
  validateTranslatedText,
  type TranslationConfig,
} from "@/lib/translator";

function detectLanguage(text: string): string {
  const sample = text.slice(0, 2000);
  let ko = 0, ja = 0, zh = 0;

  for (const char of sample) {
    const code = char.charCodeAt(0);
    if ((code >= 0xAC00 && code <= 0xD7AF) || (code >= 0x1100 && code <= 0x11FF)) ko++;
    if ((code >= 0x3040 && code <= 0x309F) || (code >= 0x30A0 && code <= 0x30FF)) ja++;
    if (code >= 0x4E00 && code <= 0x9FFF) zh++;
  }

  if (ko > ja && ko > zh) return "ko";
  if (ja > 0) return "ja";
  if (zh > 0) return "zh";
  return "en";
}

export async function POST(request: NextRequest) {
  let chapterId: string;

  try {
    const body = await request.json();
    chapterId = body.chapterId;
    if (!chapterId) {
      return NextResponse.json(
        { error: "chapterId is required" },
        { status: 400 }
      );
    }
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  // Load the chapter along with its parent novel.
  const chapter = await prisma.chapter.findUnique({
    where: { id: chapterId },
    include: { novel: true },
  });

  if (!chapter) {
    return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
  }

  if (!chapter.originalText) {
    return NextResponse.json(
      { error: "Chapter has no original text to translate" },
      { status: 400 }
    );
  }

  // Load settings to get the API key and model config.
  const settings = await prisma.settings.findUnique({
    where: { id: "default" },
  });

  if (!settings) {
    return NextResponse.json(
      { error: "Settings not found. Configure your AI provider in settings." },
      { status: 400 }
    );
  }

  // Determine which API key to use: DB setting first, then env var fallback.
  const ENV_KEYS: Record<string, string | undefined> = {
    deepseek: process.env.DEEPSEEK_API_KEY,
    anthropic: process.env.ANTHROPIC_API_KEY,
    openai: process.env.OPENAI_API_KEY,
  };

  const dbKey =
    settings.aiProvider === "deepseek"
      ? settings.deepseekKey
      : settings.aiProvider === "anthropic"
        ? settings.anthropicKey
        : settings.openaiKey;

  const apiKey = dbKey || ENV_KEYS[settings.aiProvider] || null;

  if (!apiKey) {
    return NextResponse.json(
      {
        error: `No API key configured for provider "${settings.aiProvider}". Add your key in settings or set the ${settings.aiProvider.toUpperCase()}_API_KEY environment variable.`,
      },
      { status: 400 }
    );
  }

  // Load only confirmed glossary entries — unconfirmed AI suggestions should not
  // be re-injected as instructions until the user reviews them.
  const glossaryEntries = await prisma.glossaryEntry.findMany({
    where: { novelId: chapter.novelId, isConfirmed: true },
    select: { original: true, translated: true, type: true, description: true },
  });

  const ABORT_ERROR_MESSAGE = "Translation request was interrupted. Please retry.";

  // Mark the chapter as translating so the UI can show a spinner.
  await prisma.chapter.update({
    where: { id: chapterId },
    data: { status: "translating" },
  });

  const normalizedModel = normalizeProviderModel(
    settings.aiProvider,
    settings.aiModel
  );

  const config: TranslationConfig = {
    provider: settings.aiProvider as "deepseek" | "anthropic" | "openai",
    model: normalizedModel,
    apiKey,
    temperature: settings.temperature,
    systemPrompt: normalizeSystemPrompt(settings.systemPrompt),
  };

  let chapterSettled = false;

  const markInterrupted = async () => {
    if (chapterSettled) return;
    chapterSettled = true;

    await prisma.chapter.update({
      where: { id: chapterId },
      data: {
        status: "error",
        errorMessage: ABORT_ERROR_MESSAGE,
      },
    });
  };

  const onAbort = () => {
    // Fire-and-forget because abort can happen while request teardown is in progress.
    void markInterrupted().catch(() => {
      // Ignore teardown-time write failures; normal catch path handles active requests.
    });
  };

  request.signal.addEventListener("abort", onAbort, { once: true });

  try {
    const sourceLanguage =
      chapter.novel.sourceLanguage === "auto"
        ? detectLanguage(chapter.originalText)
        : chapter.novel.sourceLanguage;

    const result = await translate(
      chapter.originalText,
      sourceLanguage,
      glossaryEntries,
      config
    );

    if (!result.translatedText.trim()) {
      throw new Error("AI returned an empty translation. Please retry.");
    }

    const validation = validateTranslatedText(
      result.translatedText,
      sourceLanguage
    );
    if (!validation.ok) {
      throw new Error(validation.message);
    }

    if (request.signal.aborted || chapterSettled) {
      throw new Error(ABORT_ERROR_MESSAGE);
    }

    // Save the translation result.
    const updatedChapter = await prisma.chapter.update({
      where: { id: chapterId },
      data: {
        translatedText: result.translatedText,
        modelUsed: normalizedModel,
        status: "done",
        translatedAt: new Date(),
        errorMessage: null,
      },
    });
    chapterSettled = true;

    // Save any new glossary suggestions as unconfirmed auto-detected entries.
    // We use upsert so re-translating won't duplicate existing terms.
    if (result.glossarySuggestions.length > 0) {
      await Promise.all(
        result.glossarySuggestions.map((suggestion) =>
          prisma.glossaryEntry.upsert({
            where: {
              novelId_original: {
                novelId: chapter.novelId,
                original: suggestion.original,
              },
            },
            update: {}, // Don't overwrite if already exists (user may have confirmed it).
            create: {
              novelId: chapter.novelId,
              original: suggestion.original,
              translated: suggestion.translated,
              description: suggestion.description?.trim() || null,
              type: suggestion.type ?? "other",
              isConfirmed: false,
              autoDetected: true,
            },
          })
        )
      );
    }

    return NextResponse.json({
      chapter: updatedChapter,
      newGlossaryTerms: result.glossarySuggestions.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Translation failed";

    if (!chapterSettled) {
      chapterSettled = true;

      try {
        // Save the error so the user knows what went wrong.
        await prisma.chapter.update({
          where: { id: chapterId },
          data: {
            status: "error",
            errorMessage: message,
          },
        });
      } catch (persistError) {
        console.error(
          "Failed to persist translation error status:",
          persistError
        );
      }
    }

    return NextResponse.json(
      {
        error: message,
      },
      { status: 500 }
    );
  } finally {
    request.signal.removeEventListener("abort", onAbort);
  }
}
