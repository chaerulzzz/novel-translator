import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// GET /api/novels — list all novels with chapter count
export async function GET() {
  try {
    const novels = await prisma.novel.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { chapters: true } },
      },
    });
    return NextResponse.json(novels);
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to fetch novels" },
      { status: 500 }
    );
  }
}

// POST /api/novels — create a novel
// Body: { name, site, seriesId, sourceLanguage, coverImage? }
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, site, seriesId, sourceLanguage, coverImage } = body;

    if (!name || !site || !seriesId || !sourceLanguage) {
      return NextResponse.json(
        { error: "Missing required fields: name, site, seriesId, sourceLanguage" },
        { status: 400 }
      );
    }

    const novel = await prisma.novel.create({
      data: { name, site, seriesId, sourceLanguage, coverImage },
    });
    return NextResponse.json(novel, { status: 201 });
  } catch (error: unknown) {
    // Unique constraint violation — novel already exists for this site+seriesId
    if (
      error instanceof Error &&
      error.message.includes("Unique constraint")
    ) {
      return NextResponse.json(
        { error: "A novel with this site and seriesId already exists" },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Failed to create novel" },
      { status: 500 }
    );
  }
}
