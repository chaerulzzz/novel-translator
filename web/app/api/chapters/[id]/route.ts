import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

// GET /api/chapters/[id] — get a single chapter including full text
export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const chapter = await prisma.chapter.findUnique({ where: { id } });
    if (!chapter) {
      return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    }
    return NextResponse.json(chapter);
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch chapter" },
      { status: 500 }
    );
  }
}

// PUT /api/chapters/[id] — update chapter fields (status, translatedText, etc.)
export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const body = await request.json();
    const {
      status,
      translatedText,
      modelUsed,
      temperature,
      errorMessage,
      title,
      chapterNumber,
    } = body;

    const chapter = await prisma.chapter.update({
      where: { id },
      data: {
        status,
        translatedText,
        modelUsed,
        temperature,
        errorMessage,
        title,
        chapterNumber,
        // Set translatedAt when translation is complete
        translatedAt:
          status === "done" ? new Date() : undefined,
      },
    });
    return NextResponse.json(chapter);
  } catch {
    return NextResponse.json(
      { error: "Failed to update chapter" },
      { status: 500 }
    );
  }
}

// DELETE /api/chapters/[id] — delete a chapter
export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    await prisma.chapter.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to delete chapter" },
      { status: 500 }
    );
  }
}
