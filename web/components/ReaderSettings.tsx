"use client";

import { useState, useEffect, useCallback } from "react";

export interface ReaderPrefs {
  fontSize: number;
  fontFamily: "sans" | "serif" | "mono";
  lineHeight: "compact" | "normal" | "relaxed";
}

const FONT_SIZES = [14, 16, 18, 20, 22];
const STORAGE_KEY = "reader-settings";

const DEFAULTS: ReaderPrefs = {
  fontSize: 16,
  fontFamily: "sans",
  lineHeight: "normal",
};

export const FONT_FAMILY_MAP: Record<ReaderPrefs["fontFamily"], string> = {
  sans: 'ui-sans-serif, system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "Cascadia Code", monospace',
};

export const LINE_HEIGHT_MAP: Record<ReaderPrefs["lineHeight"], number> = {
  compact: 1.6,
  normal: 2.0,
  relaxed: 2.4,
};

function loadPrefs(): ReaderPrefs {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULTS, ...parsed };
  } catch {
    return DEFAULTS;
  }
}

function savePrefs(prefs: ReaderPrefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // localStorage full or unavailable — ignore
  }
}

export function useReaderPrefs() {
  const [prefs, setPrefs] = useState<ReaderPrefs>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setPrefs(loadPrefs());
    setLoaded(true);
  }, []);

  const update = useCallback((partial: Partial<ReaderPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...partial };
      savePrefs(next);
      return next;
    });
  }, []);

  return { prefs, update, loaded };
}

function SettingsContent({
  prefs,
  onChange,
}: {
  prefs: ReaderPrefs;
  onChange: (partial: Partial<ReaderPrefs>) => void;
}) {
  const sizeIndex = FONT_SIZES.indexOf(prefs.fontSize);
  const canDecrease = sizeIndex > 0;
  const canIncrease = sizeIndex < FONT_SIZES.length - 1;

  return (
    <div className="space-y-4">
      {/* Font size */}
      <div>
        <label className="text-xs text-dim uppercase tracking-wide">
          Font Size
        </label>
        <div className="flex items-center gap-3 mt-1.5">
          <button
            onClick={() =>
              canDecrease &&
              onChange({ fontSize: FONT_SIZES[sizeIndex - 1] })
            }
            disabled={!canDecrease}
            className="w-8 h-8 rounded border border-line text-dim hover:text-bright hover:bg-hover transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            -
          </button>
          <span className="text-bright text-sm w-12 text-center">
            {prefs.fontSize}px
          </span>
          <button
            onClick={() =>
              canIncrease &&
              onChange({ fontSize: FONT_SIZES[sizeIndex + 1] })
            }
            disabled={!canIncrease}
            className="w-8 h-8 rounded border border-line text-dim hover:text-bright hover:bg-hover transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            +
          </button>
        </div>
      </div>

      {/* Font family */}
      <div>
        <label className="text-xs text-dim uppercase tracking-wide">
          Font
        </label>
        <div className="flex gap-2 mt-1.5">
          {(["sans", "serif", "mono"] as const).map((f) => (
            <button
              key={f}
              onClick={() => onChange({ fontFamily: f })}
              className={`flex-1 px-2 py-1.5 text-xs rounded border transition-colors ${
                prefs.fontFamily === f
                  ? "border-bright text-bright bg-hover"
                  : "border-line text-dim hover:text-bright hover:bg-hover"
              }`}
              style={{ fontFamily: FONT_FAMILY_MAP[f] }}
            >
              {f === "sans" ? "Sans" : f === "serif" ? "Serif" : "Mono"}
            </button>
          ))}
        </div>
      </div>

      {/* Line height */}
      <div>
        <label className="text-xs text-dim uppercase tracking-wide">
          Line Spacing
        </label>
        <div className="flex gap-2 mt-1.5">
          {(["compact", "normal", "relaxed"] as const).map((lh) => (
            <button
              key={lh}
              onClick={() => onChange({ lineHeight: lh })}
              className={`flex-1 px-2 py-1.5 text-xs rounded border transition-colors ${
                prefs.lineHeight === lh
                  ? "border-bright text-bright bg-hover"
                  : "border-line text-dim hover:text-bright hover:bg-hover"
              }`}
            >
              {lh === "compact"
                ? "Compact"
                : lh === "normal"
                  ? "Normal"
                  : "Relaxed"}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ReaderSettings({
  prefs,
  onChange,
  inline,
}: {
  prefs: ReaderPrefs;
  onChange: (partial: Partial<ReaderPrefs>) => void;
  inline?: boolean;
}) {
  const [open, setOpen] = useState(false);

  // Inline mode: render settings content directly (used by mobile navbar)
  if (inline) {
    return <SettingsContent prefs={prefs} onChange={onChange} />;
  }

  return (
    <div className="relative">
      {/* Toggle button */}
      <button
        onClick={() => setOpen((o) => !o)}
        className="px-3 py-1.5 text-sm rounded border border-line text-dim hover:text-bright hover:bg-hover transition-colors"
        title="Reading settings"
      >
        Aa
      </button>

      {/* Settings panel */}
      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-64 rounded-lg border border-line bg-card p-4 shadow-lg">
          <SettingsContent prefs={prefs} onChange={onChange} />
        </div>
      )}
    </div>
  );
}
