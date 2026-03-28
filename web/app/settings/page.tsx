"use client";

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

type EnvKeys = {
  anthropicKey: boolean;
  anthropicAuthToken: boolean;
  deepseekKey: boolean;
  openaiKey: boolean;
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
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [envKeys, setEnvKeys] = useState<EnvKeys>({ anthropicKey: false, anthropicAuthToken: false, deepseekKey: false, openaiKey: false });

  useEffect(() => {
    Promise.all([
      fetch("/api/settings").then((r) => r.json()),
      fetch("/api/settings/env-keys").then((r) => r.json()),
    ]).then(([data, keys]) => {
      setForm({
        aiProvider: data.aiProvider ?? DEFAULTS.aiProvider,
        aiModel: data.aiModel ?? DEFAULTS.aiModel,
        temperature: data.temperature ?? DEFAULTS.temperature,
        deepseekKey: data.deepseekKey ?? "",
        anthropicKey: data.anthropicKey ?? "",
        openaiKey: data.openaiKey ?? "",
        systemPrompt: data.systemPrompt ?? "",
      });
      setEnvKeys(keys);
      setLoading(false);
    });
  }, []);

  async function handleSave(e: { preventDefault(): void }) {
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

  if (loading) return <p className="text-dim text-sm">Loading…</p>;

  const inputClass =
    "w-full rounded border border-line bg-hover px-3 py-2 text-sm text-bright placeholder-dim focus:outline-none focus:border-dim transition-colors";

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <Link href="/" className="text-sm text-dim hover:text-bright transition-colors">
          ← Home
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-bright">Settings</h1>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        <Field label="AI Provider">
          <select
            value={form.aiProvider}
            onChange={(e) => setForm({ ...form, aiProvider: e.target.value })}
            className={inputClass}
          >
            <option value="deepseek">DeepSeek</option>
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
          </select>
        </Field>

        <Field label="Model">
          <input
            type="text"
            value={form.aiModel}
            onChange={(e) => setForm({ ...form, aiModel: e.target.value })}
            placeholder="deepseek-chat"
            className={inputClass}
          />
        </Field>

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
            className="w-full accent-accent"
          />
          <div className="flex justify-between text-xs text-dim mt-1">
            <span>0 (precise)</span>
            <span>1 (creative)</span>
          </div>
        </Field>

        <Field label="Anthropic API Key" envFound={envKeys.anthropicKey || envKeys.anthropicAuthToken}>
          <input
            type="password"
            value={form.anthropicKey}
            onChange={(e) => setForm({ ...form, anthropicKey: e.target.value })}
            placeholder={
              envKeys.anthropicAuthToken
                ? "Using Claude Code session token from environment"
                : envKeys.anthropicKey
                  ? "Using ANTHROPIC_API_KEY from environment"
                  : "sk-ant-…"
            }
            className={`${inputClass} font-mono`}
          />
        </Field>

        <Field label="DeepSeek API Key" envFound={envKeys.deepseekKey}>
          <input
            type="password"
            value={form.deepseekKey}
            onChange={(e) => setForm({ ...form, deepseekKey: e.target.value })}
            placeholder={envKeys.deepseekKey ? "Using DEEPSEEK_API_KEY from environment" : "sk-…"}
            className={`${inputClass} font-mono`}
          />
        </Field>

        <Field label="OpenAI API Key" envFound={envKeys.openaiKey}>
          <input
            type="password"
            value={form.openaiKey}
            onChange={(e) => setForm({ ...form, openaiKey: e.target.value })}
            placeholder={envKeys.openaiKey ? "Using OPENAI_API_KEY from environment" : "sk-…"}
            className={`${inputClass} font-mono`}
          />
        </Field>

        <Field label="System Prompt">
          <textarea
            value={form.systemPrompt}
            onChange={(e) => setForm({ ...form, systemPrompt: e.target.value })}
            rows={5}
            className={`${inputClass} resize-y`}
          />
        </Field>

        <button
          type="submit"
          disabled={saveState === "saving"}
          className="rounded bg-accent px-5 py-2 text-sm text-white font-medium hover:bg-[#c02020] disabled:opacity-60 transition-colors"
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

function Field({ label, children, envFound }: { label: string; children: React.ReactNode; envFound?: boolean }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <label className="block text-sm font-medium text-bright">{label}</label>
        {envFound && (
          <span className="text-xs text-green-500 font-medium">✓ set in environment</span>
        )}
      </div>
      {children}
    </div>
  );
}
