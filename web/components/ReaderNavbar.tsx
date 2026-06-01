"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import ReaderSettings, { type ReaderPrefs } from "@/components/ReaderSettings";
import { PendingNavigationLink } from "@/components/PendingNavigationLink";

export interface NavChapter {
  id: string;
  title: string | null;
  chapterId: string;
  status: string;
}

export default function ReaderNavbar({
  novelId,
  chapterTitle,
  prevChapter,
  nextChapter,
  prefs,
  onPrefsChange,
}: {
  novelId: string;
  chapterTitle: string;
  prevChapter: NavChapter | null;
  nextChapter: NavChapter | null;
  prefs: ReaderPrefs;
  onPrefsChange: (partial: Partial<ReaderPrefs>) => void;
}) {
  const [visible, setVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const touchFiredRef = useRef(false);

  // Hide on scroll down, show on scroll up.
  // Only update reference point when threshold is crossed so small deltas accumulate.
  useEffect(() => {
    let refY = window.scrollY;

    function onScroll() {
      const y = window.scrollY;

      if (y < 50) {
        setVisible(true);
        refY = y;
        return;
      }

      const delta = y - refY;

      if (delta > 40) {
        setVisible(false);
        setSettingsOpen(false);
        refY = y;
      } else if (delta < -40) {
        setVisible(true);
        refY = y;
      }
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const canGoPrev = prevChapter && prevChapter.status === "done";
  const canGoNext = nextChapter && nextChapter.status === "done";

  return (
    <div className="md:hidden">
      {/* Backdrop for settings panel */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-40"
          onTouchEnd={(e) => {
            e.preventDefault();
            setSettingsOpen(false);
          }}
          onClick={() => setSettingsOpen(false)}
        />
      )}

      {/* Panel above navbar — chapter title or settings with crossfade */}
      <div
        className={`fixed bottom-16 left-3 right-3 z-50 rounded-lg border border-line bg-card/95 backdrop-blur-sm shadow-lg overflow-hidden transition-all duration-300 ease-in-out ${
          visible ? "translate-y-0" : "translate-y-[calc(100%+4rem)]"
        }`}
        onTouchEnd={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Settings — expands/collapses with grid transition */}
        <div
          className="grid transition-[grid-template-rows] duration-300 ease-in-out"
          style={{ gridTemplateRows: settingsOpen ? "1fr" : "0fr" }}
        >
          <div className="overflow-hidden">
            <div className="p-4">
              <ReaderSettings prefs={prefs} onChange={onPrefsChange} inline />
            </div>
          </div>
        </div>
        {/* Chapter title — fades out when settings open */}
        <div
          className={`transition-all duration-300 ease-in-out overflow-hidden ${
            settingsOpen
              ? "max-h-0 opacity-0"
              : "max-h-10 opacity-100"
          }`}
        >
          <p className="px-4 py-2 text-xs text-dim truncate text-center">
            {chapterTitle}
          </p>
        </div>
      </div>

      {/* Navbar */}
      <nav
        className={`fixed bottom-2 left-3 right-3 z-50 rounded-xl border border-line bg-card/95 backdrop-blur-sm px-2 py-2 flex items-center justify-between gap-1 transition-transform duration-300 ease-in-out ${
          visible ? "translate-y-0" : "translate-y-[calc(100%+1rem)]"
        }`}
      >
        {/* Prev */}
        {canGoPrev ? (
          <PendingNavigationLink
            href={`/novel/${novelId}/chapter/${prevChapter.id}`}
            className="flex-1 text-center text-xs text-dim hover:text-bright transition-colors py-2 truncate"
            loadingLabel="Loading..."
          >
            ← Prev
          </PendingNavigationLink>
        ) : (
          <span className="flex-1 text-center text-xs text-dim opacity-30 py-2">
            ← Prev
          </span>
        )}

        <div className="w-px h-4 bg-line" />

        {/* Chapter List */}
        <Link
          href={`/novel/${novelId}`}
          className="flex-1 text-center text-xs text-dim hover:text-bright transition-colors py-2"
        >
          Chapters
        </Link>

        <div className="w-px h-4 bg-line" />

        {/* Settings — guarded against touch+click double-fire */}
        <button
          onTouchEnd={(e) => {
            e.preventDefault();
            e.stopPropagation();
            touchFiredRef.current = true;
            setSettingsOpen((o) => !o);
            setTimeout(() => { touchFiredRef.current = false; }, 400);
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (touchFiredRef.current) return;
            setSettingsOpen((o) => !o);
          }}
          className={`flex-1 text-center text-xs py-2 transition-colors ${
            settingsOpen
              ? "text-bright"
              : "text-dim hover:text-bright"
          }`}
        >
          Aa
        </button>

        <div className="w-px h-4 bg-line" />

        {/* Next */}
        {canGoNext ? (
          <PendingNavigationLink
            href={`/novel/${novelId}/chapter/${nextChapter.id}`}
            className="flex-1 text-center text-xs text-dim hover:text-bright transition-colors py-2 truncate"
            loadingLabel="Loading..."
          >
            Next →
          </PendingNavigationLink>
        ) : (
          <span className="flex-1 text-center text-xs text-dim opacity-30 py-2">
            Next →
          </span>
        )}
      </nav>
    </div>
  );
}
