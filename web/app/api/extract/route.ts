import { NextRequest, NextResponse } from "next/server";
import { getAdapter } from "@/lib/adapters";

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
    return NextResponse.json(
      {
        error: `${adapter.displayName} requires the Chrome extension for text extraction.`,
        needsExtension: true,
        site: adapter.name,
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

    return NextResponse.json({
      text,
      seriesId,
      chapterId,
      site: adapter.name,
      sourceLanguage: adapter.sourceLanguage,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to extract text";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
