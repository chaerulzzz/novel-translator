import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// Simple in-memory store for pending extracted text keyed by seriesId+chapterId.
// The web app polls this after opening the Kakao tab.
// Using a module-level Map is fine for local single-user use.
const pendingTexts = new Map<string, PendingEntry>();

type PendingEntry = {
  text: string;
  seriesId: string;
  chapterId: string;
  site: string;
  sourceLanguage: string;
  url: string;
  receivedAt: number;
};

// POST /api/receive-text — called by the Chrome extension after extracting text
export async function POST(request: NextRequest) {
  // Allow the extension (running on a different origin) to call this
  const origin = request.headers.get("origin") ?? "";
  const isExtension = origin.startsWith("chrome-extension://") || origin === "";

  if (!isExtension) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { text, seriesId, chapterId, site, sourceLanguage, url } = body;

    if (!text || !seriesId || !chapterId || !site) {
      return NextResponse.json(
        { error: "Missing required fields: text, seriesId, chapterId, site" },
        { status: 400 }
      );
    }

    const key = `${site}:${seriesId}:${chapterId}`;
    pendingTexts.set(key, {
      text,
      seriesId,
      chapterId,
      site,
      sourceLanguage: sourceLanguage ?? "ko",
      url: url ?? "",
      receivedAt: Date.now(),
    });

    // Clean up old entries (older than 5 minutes) to prevent memory leak
    const cutoff = Date.now() - 5 * 60 * 1000;
    for (const [k, v] of pendingTexts.entries()) {
      if (v.receivedAt < cutoff) pendingTexts.delete(k);
    }

    console.log(`[receive-text] Stored text for ${key} (${text.length} chars)`);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

// GET /api/receive-text?site=kakaopage&seriesId=...&chapterId=...
// Called by URLInputForm to poll for extracted text
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const site = searchParams.get("site");
  const seriesId = searchParams.get("seriesId");
  const chapterId = searchParams.get("chapterId");

  if (!site || !seriesId || !chapterId) {
    return NextResponse.json(
      { error: "Missing query params: site, seriesId, chapterId" },
      { status: 400 }
    );
  }

  const key = `${site}:${seriesId}:${chapterId}`;
  const entry = pendingTexts.get(key);

  if (!entry) {
    return NextResponse.json({ ready: false });
  }

  // Remove it so it won't be consumed twice
  pendingTexts.delete(key);

  return NextResponse.json({ ready: true, ...entry });
}
