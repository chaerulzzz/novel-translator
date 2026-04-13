import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Params = { params: Promise<{ novelId: string; id: string }> };

// PUT /api/glossary/[novelId]/[id] — update a glossary entry (edit or confirm)
export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { translated, type, isConfirmed, description } = body;

    const entry = await prisma.glossaryEntry.update({
      where: { id },
      data: {
        ...(translated !== undefined && { translated: translated.trim() }),
        ...(type !== undefined && { type }),
        ...(description !== undefined && { description: description?.trim() || null }),
        ...(isConfirmed !== undefined && { isConfirmed }),
      },
    });
    return NextResponse.json(entry);
  } catch {
    return NextResponse.json(
      { error: "Failed to update glossary entry" },
      { status: 500 }
    );
  }
}

// DELETE /api/glossary/[novelId]/[id] — remove a glossary entry
export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const { id } = await params;
    await prisma.glossaryEntry.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to delete glossary entry" },
      { status: 500 }
    );
  }
}
