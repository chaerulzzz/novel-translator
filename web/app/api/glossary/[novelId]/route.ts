import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Params = { params: Promise<{ novelId: string }> };

// GET /api/glossary/[novelId] — list all glossary entries for a novel
export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const { novelId } = await params;
    const entries = await prisma.glossaryEntry.findMany({
      where: { novelId },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json(entries);
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch glossary entries" },
      { status: 500 }
    );
  }
}

// POST /api/glossary/[novelId] — create a manual glossary entry
export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { novelId } = await params;
    const body = await request.json();
    const { original, translated, type } = body;

    if (!original?.trim() || !translated?.trim()) {
      return NextResponse.json(
        { error: "original and translated are required" },
        { status: 400 }
      );
    }

    const entry = await prisma.glossaryEntry.upsert({
      where: { novelId_original: { novelId, original: original.trim() } },
      update: {
        translated: translated.trim(),
        type: type || "character",
        isConfirmed: true,
        autoDetected: false,
      },
      create: {
        novelId,
        original: original.trim(),
        translated: translated.trim(),
        type: type || "character",
        isConfirmed: true,
        autoDetected: false,
      },
    });
    return NextResponse.json(entry, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to create glossary entry" },
      { status: 500 }
    );
  }
}
