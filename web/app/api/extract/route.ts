import { NextRequest, NextResponse } from "next/server";
import { getAdapter } from "@/lib/adapters";

// Simple language detection based on Unicode character ranges
function detectLanguage(text: string): string {
  const sample = text.slice(0, 2000);
  let ko = 0, ja = 0, zh = 0;

  for (const char of sample) {
    const code = char.charCodeAt(0);
    // Korean Hangul
    if ((code >= 0xAC00 && code <= 0xD7AF) || (code >= 0x1100 && code <= 0x11FF)) ko++;
    // Japanese Hiragana + Katakana
    if ((code >= 0x3040 && code <= 0x309F) || (code >= 0x30A0 && code <= 0x30FF)) ja++;
    // CJK Unified Ideographs (shared by Chinese/Japanese/Korean, but counted for zh)
    if (code >= 0x4E00 && code <= 0x9FFF) zh++;
  }

  if (ko > ja && ko > zh) return "ko";
  if (ja > 0) return "ja"; // Hiragana/Katakana is uniquely Japanese
  if (zh > 0) return "zh";
  return "en";
}

// GET /api/extract?url=... — server-side text extraction for direct-fetch sites (e.g. Syosetu)
// Returns: { text, seriesId, chapterId, site, sourceLanguage }
// Kakao Page (needsExtension: true) cannot use this route — use the Chrome extension instead.
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const url = searchParams.get("url");

  if (!url) {
    return NextResponse.json(
      { error: "url query parameter is required" },
      { status: 400 }
    );
  }

  const adapter = getAdapter(url);

  if (!adapter) {
    return NextResponse.json(
      { error: "Unsupported site. No adapter found for this URL." },
      { status: 400 }
    );
  }

  if (adapter.needsExtension) {
    const { seriesId, chapterId } = adapter.parseUrl(url);
    return NextResponse.json(
      {
        error: `${adapter.displayName} requires the Chrome extension for text extraction.`,
        needsExtension: true,
        site: adapter.name,
        seriesId,
        chapterId,
        sourceLanguage: adapter.sourceLanguage,
      },
      { status: 400 }
    );
  }

  if (!adapter.fetchAndExtract) {
    return NextResponse.json(
      { error: "Adapter does not support direct fetch" },
      { status: 500 }
    );
  }

  try {
    const { seriesId, chapterId } = adapter.parseUrl(url);
    const text = await adapter.fetchAndExtract(url);

    const sourceLanguage = adapter.sourceLanguage === "auto"
      ? detectLanguage(text)
      : adapter.sourceLanguage;

    return NextResponse.json({
      text,
      seriesId,
      chapterId,
      site: adapter.name,
      sourceLanguage,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to extract text";

    const lowerMessage = message.toLowerCase();
    const shouldUseExtensionFallback =
      message.includes("403") ||
      lowerMessage.includes("forbidden") ||
      (adapter.name === "generic" &&
        (lowerMessage.includes("could not find readable text") ||
          lowerMessage.includes("fetch failed") ||
          lowerMessage.includes("network") ||
          lowerMessage.includes("dns") ||
          lowerMessage.includes("enotfound") ||
          lowerMessage.includes("eai_again") ||
          lowerMessage.includes("timeout") ||
          lowerMessage.includes("etimedout")));

    // If direct fetch is blocked or unavailable, suggest browser-extension extraction.
    if (shouldUseExtensionFallback) {
      const { seriesId, chapterId } = adapter.parseUrl(url);
      return NextResponse.json(
        {
          error: `This site blocked or failed server-side access. The Chrome extension will be used to extract text from your browser instead.`,
          needsExtension: true,
          site: adapter.name,
          seriesId,
          chapterId,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
