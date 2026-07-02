import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { DEFAULT_DEEPSEEK_MODEL, normalizeProviderModel } from "@/lib/ai-models";
import {
  DEFAULT_SYSTEM_PROMPT,
  normalizeSystemPrompt,
} from "@/lib/translator";

// GET /api/settings — get settings, creating defaults if they don't exist
export async function GET() {
  try {
    const settings = await prisma.settings.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        aiProvider: "deepseek",
        aiModel: DEFAULT_DEEPSEEK_MODEL,
        temperature: 0.3,
        systemPrompt: DEFAULT_SYSTEM_PROMPT,
      },
    });

    const normalizedModel = normalizeProviderModel(
      settings.aiProvider,
      settings.aiModel
    );
    const normalizedPrompt = normalizeSystemPrompt(settings.systemPrompt);

    if (
      normalizedModel !== settings.aiModel ||
      normalizedPrompt !== settings.systemPrompt
    ) {
      const migrated = await prisma.settings.update({
        where: { id: "default" },
        data: {
          aiModel: normalizedModel,
          systemPrompt: normalizedPrompt,
        },
      });
      return NextResponse.json(migrated);
    }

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

    const normalizedModel =
      typeof aiProvider === "string" && typeof aiModel === "string"
        ? normalizeProviderModel(aiProvider, aiModel)
        : aiModel;

    const settings = await prisma.settings.upsert({
      where: { id: "default" },
      update: {
        aiProvider,
        aiModel: normalizedModel,
        temperature,
        deepseekKey,
        anthropicKey,
        openaiKey,
        systemPrompt,
      },
      create: {
        id: "default",
        aiProvider: aiProvider ?? "deepseek",
        aiModel: normalizedModel ?? DEFAULT_DEEPSEEK_MODEL,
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
