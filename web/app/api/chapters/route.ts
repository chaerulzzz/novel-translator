import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { normalizeTitle } from "@/lib/translate-title";

// GET /api/chapters?novelId=... — list chapters for a novel
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const novelId = searchParams.get("novelId");

    if (!novelId) {
      return NextResponse.json(
        { error: "novelId query parameter is required" },
        { status: 400 }
      );
    }

    const chapters = await prisma.chapter.findMany({
      where: { novelId },
      orderBy: { chapterNumber: "asc" },
      // Exclude the full text bodies from the list view for performance
      select: {
        id: true,
        novelId: true,
        chapterId: true,
        chapterNumber: true,
        title: true,
        status: true,
        modelUsed: true,
        translatedAt: true,
        createdAt: true,
        errorMessage: true,
        temperature: true,
      },
    });
    return NextResponse.json(chapters);
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch chapters" },
      { status: 500 }
    );
  }
}

// POST /api/chapters — create a chapter
// Body: { novelId, chapterId, originalText, chapterNumber?, title? }
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { novelId, chapterId, originalText, chapterNumber, title } = body;

    if (!novelId || !chapterId || !originalText) {
      return NextResponse.json(
        { error: "Missing required fields: novelId, chapterId, originalText" },
        { status: 400 }
      );
    }

    // Normalize non-English chapter titles (e.g. "167화" → "Chapter 167", "第1章 绯红" → "Chapter 1 - Crimson")
    const normalizedTitle = await normalizeTitle(title);

    const chapter = await prisma.chapter.create({
      data: { novelId, chapterId, originalText, chapterNumber, title: normalizedTitle },
    });
    return NextResponse.json(chapter, { status: 201 });
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      error.message.includes("Unique constraint")
    ) {
      return NextResponse.json(
        { error: "A chapter with this chapterId already exists for this novel" },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Failed to create chapter" },
      { status: 500 }
    );
  }
}
