// POST /api/translate
// Body: { chapterId: string }
//
// Loads the chapter + novel + settings + glossary from the DB,
// calls the AI translation API, saves the result, and returns the updated chapter.

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { translate, type TranslationConfig } from "@/lib/translator";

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

  // For Anthropic: also check ANTHROPIC_AUTH_TOKEN (Bearer token from Claude Code session)
  const anthropicAuthToken =
    settings.aiProvider === "anthropic"
      ? process.env.ANTHROPIC_AUTH_TOKEN
      : undefined;

  const apiKey = dbKey || ENV_KEYS[settings.aiProvider] || null;

  if (!apiKey && !anthropicAuthToken) {
    return NextResponse.json(
      {
        error: `No API key configured for provider "${settings.aiProvider}". Add your key in settings or set the ${settings.aiProvider.toUpperCase()}_API_KEY environment variable.`,
      },
      { status: 400 }
    );
  }

  // Load confirmed glossary entries for this novel.
  const glossaryEntries = await prisma.glossaryEntry.findMany({
    where: { novelId: chapter.novelId },
    select: { original: true, translated: true, type: true },
  });

  // Mark the chapter as translating so the UI can show a spinner.
  await prisma.chapter.update({
    where: { id: chapterId },
    data: { status: "translating" },
  });

  const config: TranslationConfig = {
    provider: settings.aiProvider as "deepseek" | "anthropic" | "openai",
    model: settings.aiModel,
    apiKey: apiKey ?? "",
    authToken: anthropicAuthToken,
    temperature: settings.temperature,
    systemPrompt: settings.systemPrompt,
  };

  try {
    const result = await translate(
      chapter.originalText,
      chapter.novel.sourceLanguage,
      glossaryEntries,
      config
    );

    // Save the translation result.
    const updatedChapter = await prisma.chapter.update({
      where: { id: chapterId },
      data: {
        translatedText: result.translatedText,
        modelUsed: settings.aiModel,
        status: "done",
        translatedAt: new Date(),
        errorMessage: null,
      },
    });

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
    // Save the error so the user knows what went wrong.
    await prisma.chapter.update({
      where: { id: chapterId },
      data: {
        status: "error",
        errorMessage:
          error instanceof Error ? error.message : "Unknown error occurred",
      },
    });

    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Translation failed",
      },
      { status: 500 }
    );
  }
}
