import { NextResponse } from "next/server";

// GET /api/settings/env-keys
// Returns which API key environment variables are present (not their values).
// Used by the settings page to show "✓ Key found in environment" indicators.
export function GET() {
  return NextResponse.json({
    anthropicKey: Boolean(process.env.ANTHROPIC_API_KEY),
    anthropicAuthToken: Boolean(process.env.ANTHROPIC_AUTH_TOKEN),
    deepseekKey: Boolean(process.env.DEEPSEEK_API_KEY),
    openaiKey: Boolean(process.env.OPENAI_API_KEY),
  });
}
