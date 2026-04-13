"use client";

import { useEffect, useRef, useState } from "react";
import ReaderSettings, {
  type ReaderPrefs,
  FONT_FAMILY_MAP,
  LINE_HEIGHT_MAP,
} from "@/components/ReaderSettings";

const SCROLL_KEY_PREFIX = "scroll-pos:";

export default function ChapterBody({
  translatedText,
  chapterId,
  chapterIndex,
  totalChapters,
  prefs,
  loaded,
  onPrefsChange,
}: {
  translatedText: string;
  chapterId: string;
  chapterIndex: number;
  totalChapters: number;
  prefs: ReaderPrefs;
  loaded: boolean;
  onPrefsChange: (partial: Partial<ReaderPrefs>) => void;
}) {
  const restored = useRef(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  // Restore scroll position on mount
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    try {
      const saved = localStorage.getItem(SCROLL_KEY_PREFIX + chapterId);
      if (saved) {
        const y = parseInt(saved, 10);
        if (y > 0) window.scrollTo(0, y);
      }
    } catch {
      // ignore
    }
  }, [chapterId]);

  // Save scroll position + update progress bar
  useEffect(() => {
    let ticking = false;
    const key = SCROLL_KEY_PREFIX + chapterId;

    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
        if (scrollHeight > 0) {
          setScrollProgress(Math.min(window.scrollY / scrollHeight, 1));
        }
        try {
          localStorage.setItem(key, String(window.scrollY));
        } catch {
          // ignore
        }
        ticking = false;
      });
    }

    // Set initial progress
    onScroll();

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [chapterId]);

  const paragraphs = translatedText.split("\n").filter((p) => p.trim());

  return (
    <div>
      {/* Scroll progress bar — fixed at top of viewport */}
      <div className="fixed top-0 left-0 right-0 z-50 h-1 bg-line">
        <div
          className="h-full bg-accent transition-[width] duration-100"
          style={{ width: `${scrollProgress * 100}%` }}
        />
      </div>

      {/* Settings toggle (desktop only) + chapter position */}
      <div className="flex items-center justify-between mb-4">
        <span className="text-xs text-dim">
          {chapterIndex} / {totalChapters}
        </span>
        <div className="hidden md:block">
          <ReaderSettings prefs={prefs} onChange={onPrefsChange} />
        </div>
      </div>

      {/* Chapter text */}
      <div
        className="space-y-4"
        style={
          loaded
            ? {
                fontSize: `${prefs.fontSize}px`,
                fontFamily: FONT_FAMILY_MAP[prefs.fontFamily],
                lineHeight: LINE_HEIGHT_MAP[prefs.lineHeight],
              }
            : undefined
        }
      >
        {paragraphs.map((paragraph, i) => (
          <p key={i} className="text-bright">
            {paragraph}
          </p>
        ))}
      </div>
    </div>
  );
}
