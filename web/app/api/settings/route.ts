import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

const DEFAULT_SYSTEM_PROMPT =
  "You are a professional novel translator. Translate the following Korean web novel to English. Use a formal, slightly elevated register appropriate for a fantasy noble setting — similar to 19th century literary English. Maintain distinct character voices: blunt characters speak curtly, refined characters speak smoothly. Inner monologue should feel natural and intimate. Do not add, embellish, or reinterpret — only translate and naturalize phrasing. Preserve sentence structure and paragraph breaks from the source where possible. Use the provided glossary for consistent character and term names.";

// GET /api/settings — get settings, creating defaults if they don't exist
export async function GET() {
  try {
    const settings = await prisma.settings.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        aiProvider: "deepseek",
        aiModel: "deepseek-chat",
        temperature: 0.3,
        systemPrompt: DEFAULT_SYSTEM_PROMPT,
      },
    });
    return NextResponse.json(settings);
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch settings" },
      { status: 500 }
    );
  }
}

// PUT /api/settings — update settings
// Body: any subset of { aiProvider, aiModel, temperature, deepseekKey, anthropicKey, openaiKey, systemPrompt }
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      aiProvider,
      aiModel,
      temperature,
      deepseekKey,
      anthropicKey,
      openaiKey,
      systemPrompt,
    } = body;

    const settings = await prisma.settings.upsert({
      where: { id: "default" },
      update: {
        aiProvider,
        aiModel,
        temperature,
        deepseekKey,
        anthropicKey,
        openaiKey,
        systemPrompt,
      },
      create: {
        id: "default",
        aiProvider: aiProvider ?? "deepseek",
        aiModel: aiModel ?? "deepseek-chat",
        temperature: temperature ?? 0.7,
        deepseekKey,
        anthropicKey,
        openaiKey,
        systemPrompt: systemPrompt ?? DEFAULT_SYSTEM_PROMPT,
      },
    });
    return NextResponse.json(settings);
  } catch {
    return NextResponse.json(
      { error: "Failed to update settings" },
      { status: 500 }
    );
  }
}
