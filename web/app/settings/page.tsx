"use client";
// Settings page — Client Component.
// Loads current settings from the API on mount, and saves them on form submit.

import { useEffect, useState } from "react";
import Link from "next/link";

type SettingsForm = {
  aiProvider: string;
  aiModel: string;
  temperature: number;
  deepseekKey: string;
  anthropicKey: string;
  openaiKey: string;
  systemPrompt: string;
};

const DEFAULTS: SettingsForm = {
  aiProvider: "deepseek",
  aiModel: "deepseek-chat",
  temperature: 0.7,
  deepseekKey: "",
  anthropicKey: "",
  openaiKey: "",
  systemPrompt: "",
};

export default function SettingsPage() {
  const [form, setForm] = useState<SettingsForm>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(
    "idle"
  );

  // Load current settings when the page mounts.
  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        setForm({
          aiProvider: data.aiProvider ?? DEFAULTS.aiProvider,
          aiModel: data.aiModel ?? DEFAULTS.aiModel,
          temperature: data.temperature ?? DEFAULTS.temperature,
          deepseekKey: data.deepseekKey ?? "",
          anthropicKey: data.anthropicKey ?? "",
          openaiKey: data.openaiKey ?? "",
          systemPrompt: data.systemPrompt ?? "",
        });
        setLoading(false);
      });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaveState("saving");
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setSaveState("saved");
    setTimeout(() => setSaveState("idle"), 2000);
  }

  if (loading) {
    return <p className="text-zinc-400 text-sm">Loading…</p>;
  }

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <Link href="/" className="text-sm text-zinc-400 hover:text-zinc-600">
          ← Home
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Settings</h1>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* AI Provider */}
        <Field label="AI Provider">
          <select
            value={form.aiProvider}
            onChange={(e) =>
              setForm({ ...form, aiProvider: e.target.value })
            }
            className="w-full rounded border border-zinc-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-zinc-400"
          >
            <option value="deepseek">DeepSeek</option>
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic (Phase 7 — not yet supported)</option>
          </select>
        </Field>

        {/* Model */}
        <Field label="Model">
          <input
            type="text"
            value={form.aiModel}
            onChange={(e) => setForm({ ...form, aiModel: e.target.value })}
            placeholder="deepseek-chat"
            className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-400"
          />
        </Field>

        {/* Temperature */}
        <Field label={`Temperature: ${form.temperature}`}>
          <input
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={form.temperature}
            onChange={(e) =>
              setForm({ ...form, temperature: parseFloat(e.target.value) })
            }
            className="w-full"
          />
          <div className="flex justify-between text-xs text-zinc-400 mt-1">
            <span>0 (precise)</span>
            <span>1 (creative)</span>
          </div>
        </Field>

        {/* DeepSeek API Key */}
        <Field label="DeepSeek API Key">
          <input
            type="password"
            value={form.deepseekKey}
            onChange={(e) =>
              setForm({ ...form, deepseekKey: e.target.value })
            }
            placeholder="sk-…"
            className="w-full rounded border border-zinc-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-zinc-400"
          />
        </Field>

        {/* OpenAI API Key */}
        <Field label="OpenAI API Key">
          <input
            type="password"
            value={form.openaiKey}
            onChange={(e) => setForm({ ...form, openaiKey: e.target.value })}
            placeholder="sk-…"
            className="w-full rounded border border-zinc-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-zinc-400"
          />
        </Field>

        {/* System Prompt */}
        <Field label="System Prompt">
          <textarea
            value={form.systemPrompt}
            onChange={(e) =>
              setForm({ ...form, systemPrompt: e.target.value })
            }
            rows={5}
            className="w-full rounded border border-zinc-300 px-3 py-2 text-sm resize-y focus:outline-none focus:ring-2 focus:ring-zinc-400"
          />
        </Field>

        <button
          type="submit"
          disabled={saveState === "saving"}
          className="rounded bg-zinc-900 px-5 py-2 text-sm text-white hover:bg-zinc-700 disabled:opacity-60 transition-colors"
        >
          {saveState === "saved"
            ? "Saved ✓"
            : saveState === "saving"
              ? "Saving…"
              : "Save Settings"}
        </button>
      </form>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label className="block text-sm font-medium text-zinc-700">{label}</label>
      {children}
    </div>
  );
}
