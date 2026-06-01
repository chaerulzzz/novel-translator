import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Params = { params: Promise<{ novelId: string }> };

// GET /api/glossary/[novelId] — list glossary entries for a novel
// Supports pagination: ?page=1&pageSize=20
// Returns { entries, total, page, pageSize, totalPages } when paginated
// Returns flat array for backwards compatibility when no page param
export async function GET(request: NextRequest, { params }: Params) {
  try {
    const { novelId } = await params;
    const { searchParams } = new URL(request.url);
    const pageParam = searchParams.get("page");

    if (pageParam) {
      const page = Math.max(1, parseInt(pageParam, 10) || 1);
      const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get("pageSize") ?? "20", 10) || 20));
      const skip = (page - 1) * pageSize;

      const [entries, total] = await Promise.all([
        prisma.glossaryEntry.findMany({
          where: { novelId },
          orderBy: { createdAt: "desc" },
          skip,
          take: pageSize,
        }),
        prisma.glossaryEntry.count({ where: { novelId } }),
      ]);

      return NextResponse.json({
        entries,
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      });
    }

    // No pagination — return all (backwards compatible)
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
    const { original, translated, type, description } = body;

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
        description: description?.trim() || null,
        type: type || "character",
        isConfirmed: true,
        autoDetected: false,
      },
      create: {
        novelId,
        original: original.trim(),
        translated: translated.trim(),
        description: description?.trim() || null,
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

// PUT /api/glossary/[novelId] — bulk glossary actions for a novel
export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const { novelId } = await params;
    const body = await request.json();

    if (body.action !== "confirmAll") {
      return NextResponse.json(
        { error: "Unsupported glossary action" },
        { status: 400 }
      );
    }

    const result = await prisma.glossaryEntry.updateMany({
      where: { novelId, isConfirmed: false },
      data: { isConfirmed: true },
    });

    return NextResponse.json({ updated: result.count });
  } catch {
    return NextResponse.json(
      { error: "Failed to update glossary entries" },
      { status: 500 }
    );
  }
}
