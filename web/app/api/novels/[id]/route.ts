import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

// GET /api/novels/[id] — get a single novel with its chapters and glossary
export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const novel = await prisma.novel.findUnique({
      where: { id },
      include: {
        chapters: { orderBy: { chapterNumber: "asc" } },
        glossary: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!novel) {
      return NextResponse.json({ error: "Novel not found" }, { status: 404 });
    }
    return NextResponse.json(novel);
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch novel" },
      { status: 500 }
    );
  }
}

// PUT /api/novels/[id] — update a novel's name or cover image
export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { name, coverImage } = body;

    const novel = await prisma.novel.update({
      where: { id },
      data: { name, coverImage },
    });
    return NextResponse.json(novel);
  } catch {
    return NextResponse.json(
      { error: "Failed to update novel" },
      { status: 500 }
    );
  }
}

// DELETE /api/novels/[id] — delete novel (cascades to chapters + glossary via schema)
export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    await prisma.novel.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to delete novel" },
      { status: 500 }
    );
  }
}
