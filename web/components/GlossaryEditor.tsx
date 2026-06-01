"use client";

import { useEffect, useState, useCallback } from "react";

type GlossaryEntry = {
  id: string;
  original: string;
  translated: string;
  type: string;
  isConfirmed: boolean;
  autoDetected: boolean;
};

type EditingState = {
  id: string;
  translated: string;
  type: string;
};

const ENTRY_TYPES = ["character", "place", "term", "title", "other"];
const PAGE_SIZE = 20;

export function GlossaryEditor({ novelId }: { novelId: string }) {
  const [entries, setEntries] = useState<GlossaryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({ original: "", translated: "", type: "character" });
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [confirmingPage, setConfirmingPage] = useState(false);
  const [confirmingAll, setConfirmingAll] = useState(false);

  const fetchEntries = useCallback(async (targetPage?: number) => {
    const p = targetPage ?? page;
    const res = await fetch(`/api/glossary/${novelId}?page=${p}&pageSize=${PAGE_SIZE}`);
    const data = await res.json();
    if (data.entries) {
      setEntries(data.entries);
      setTotalPages(data.totalPages);
      setTotal(data.total);
      setPage(data.page);
    } else if (Array.isArray(data)) {
      setEntries(data);
      setTotalPages(1);
      setTotal(data.length);
    }
    setLoading(false);
  }, [novelId, page]);

  useEffect(() => {
    fetchEntries();
  }, [fetchEntries]);

  const unconfirmedCount = entries.filter((e) => !e.isConfirmed).length;

  async function handleAdd(e: { preventDefault(): void }) {
    e.preventDefault();
    if (!addForm.original.trim() || !addForm.translated.trim()) return;
    setSaving(true);
    await fetch(`/api/glossary/${novelId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(addForm),
    });
    setAddForm({ original: "", translated: "", type: "character" });
    setShowAdd(false);
    setSaving(false);
    await fetchEntries(1);
  }

  async function handleConfirm(entry: GlossaryEntry) {
    await fetch(`/api/glossary/${novelId}/${entry.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isConfirmed: true }),
    });
    await fetchEntries();
  }

  async function handleConfirmPage() {
    setConfirmingPage(true);
    const unconfirmed = entries.filter((e) => !e.isConfirmed);
    await Promise.all(
      unconfirmed.map((entry) =>
        fetch(`/api/glossary/${novelId}/${entry.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isConfirmed: true }),
        })
      )
    );
    setConfirmingPage(false);
    await fetchEntries();
  }

  async function handleConfirmAll() {
    setConfirmingAll(true);
    await fetch(`/api/glossary/${novelId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "confirmAll" }),
    });
    setConfirmingAll(false);
    await fetchEntries();
  }

  async function handleSaveEdit() {
    if (!editing) return;
    await fetch(`/api/glossary/${novelId}/${editing.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ translated: editing.translated, type: editing.type }),
    });
    setEditing(null);
    await fetchEntries();
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    await fetch(`/api/glossary/${novelId}/${id}`, { method: "DELETE" });
    setConfirmDeleteId(null);
    setDeletingId(null);
    await fetchEntries();
  }

  function goToPage(p: number) {
    if (p < 1 || p > totalPages) return;
    setPage(p);
    fetchEntries(p);
  }

  const inputClass =
    "rounded border border-line bg-hover px-2 py-1 text-sm text-bright placeholder-dim focus:outline-none focus:border-dim transition-colors";

  if (loading) return <p className="text-dim text-sm">Loading glossary…</p>;
  const paginationItems = buildPaginationItems(page, totalPages);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-dim">{total} entries</p>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="rounded border border-line px-3 py-1 text-xs text-dim hover:text-bright hover:bg-hover transition-colors"
        >
          {showAdd ? "Cancel" : "+ Add Entry"}
        </button>
      </div>

      {unconfirmedCount > 0 && (
        <div className="flex items-center justify-between rounded border border-[#5a4a00] bg-[#3a2e00] px-3 py-2 text-sm text-gold">
          <span>{unconfirmedCount} new term{unconfirmedCount > 1 ? "s" : ""} detected — review below</span>
          <div className="flex items-center gap-3">
            <button
              onClick={handleConfirmPage}
              disabled={confirmingPage || confirmingAll}
              className="text-xs text-green-500 hover:underline font-medium disabled:opacity-50"
            >
              {confirmingPage ? "Confirming..." : "Confirm Page"}
            </button>
            <button
              onClick={handleConfirmAll}
              disabled={confirmingPage || confirmingAll}
              className="text-xs text-green-500 hover:underline font-medium disabled:opacity-50"
            >
              {confirmingAll ? "Confirming..." : "Confirm All Entries"}
            </button>
          </div>
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleAdd} className="flex flex-col gap-2 rounded border border-line bg-card p-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1">
            <label className="block text-xs text-dim">Original</label>
            <input
              value={addForm.original}
              onChange={(e) => setAddForm({ ...addForm, original: e.target.value })}
              placeholder="原文テキスト"
              className={`${inputClass} w-full`}
            />
          </div>
          <div className="flex-1 space-y-1">
            <label className="block text-xs text-dim">Translation</label>
            <input
              value={addForm.translated}
              onChange={(e) => setAddForm({ ...addForm, translated: e.target.value })}
              placeholder="English translation"
              className={`${inputClass} w-full`}
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs text-dim">Type</label>
            <select
              value={addForm.type}
              onChange={(e) => setAddForm({ ...addForm, type: e.target.value })}
              className={`${inputClass} w-28`}
            >
              {ENTRY_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={saving || !addForm.original.trim() || !addForm.translated.trim()}
            className="rounded bg-accent px-3 py-1 text-sm text-white font-medium hover:bg-[#c02020] disabled:opacity-40 transition-colors"
          >
            {saving ? "Saving…" : "Add"}
          </button>
        </form>
      )}

      {entries.length === 0 && !showAdd ? (
        <p className="text-dim text-sm">No glossary entries yet. Translate a chapter to auto-detect terms, or add them manually.</p>
      ) : (
        <div className="rounded border border-line divide-y divide-line">
          {entries.map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm sm:gap-3">
              {editing?.id === entry.id ? (
                <>
                  <span className="text-dim font-mono text-xs min-w-[120px]">{entry.original}</span>
                  <span className="text-dim">→</span>
                  <input
                    value={editing.translated}
                    onChange={(e) => setEditing({ ...editing, translated: e.target.value })}
                    className={`${inputClass} flex-1`}
                  />
                  <select
                    value={editing.type}
                    onChange={(e) => setEditing({ ...editing, type: e.target.value })}
                    className={`${inputClass} w-24`}
                  >
                    {ENTRY_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <button
                    onClick={handleSaveEdit}
                    className="text-xs text-green-500 hover:underline"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => setEditing(null)}
                    className="text-xs text-dim hover:text-bright"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <span className="text-dim font-mono text-xs min-w-[120px]">{entry.original}</span>
                  <span className="text-dim">→</span>
                  <span className="text-bright flex-1">{entry.translated}</span>
                  <TypeBadge type={entry.type} />
                  <ConfirmBadge confirmed={entry.isConfirmed} />
                  <div className="flex items-center gap-2 ml-auto">
                    {!entry.isConfirmed && (
                      <button
                        onClick={() => handleConfirm(entry)}
                        className="text-xs text-green-500 hover:underline"
                      >
                        Confirm
                      </button>
                    )}
                    <button
                      onClick={() => setEditing({ id: entry.id, translated: entry.translated, type: entry.type })}
                      className="text-xs text-dim hover:text-bright transition-colors"
                    >
                      Edit
                    </button>
                    {confirmDeleteId === entry.id ? (
                      deletingId === entry.id ? (
                        <span className="text-xs text-dim">Deleting…</span>
                      ) : (
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-dim">Sure?</span>
                          <button onClick={() => handleDelete(entry.id)} className="text-xs text-accent hover:underline">Yes</button>
                          <button onClick={() => setConfirmDeleteId(null)} className="text-xs text-dim hover:text-bright">No</button>
                        </div>
                      )
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(entry.id)}
                        className="text-xs text-dim hover:text-accent transition-colors"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <button
            onClick={() => goToPage(page - 1)}
            disabled={page <= 1}
            className="rounded border border-line px-3 py-1.5 text-sm text-dim hover:text-bright hover:bg-hover transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            ← Prev
          </button>
          {paginationItems.map((item, index) =>
            item === "..." ? (
              <span
                key={`ellipsis-${index}`}
                className="px-1 text-sm text-dim"
                aria-hidden="true"
              >
                ...
              </span>
            ) : (
              <button
                key={`page-${item}`}
                onClick={() => goToPage(item)}
                className={`rounded px-3 py-1.5 text-sm transition-colors ${
                  item === page
                    ? "bg-accent text-white"
                    : "border border-line text-dim hover:text-bright hover:bg-hover"
                }`}
              >
                {item}
              </button>
            )
          )}
          <button
            onClick={() => goToPage(page + 1)}
            disabled={page >= totalPages}
            className="rounded border border-line px-3 py-1.5 text-sm text-dim hover:text-bright hover:bg-hover transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}

function TypeBadge({ type }: { type: string }) {
  return (
    <span className="rounded bg-hover px-2 py-0.5 text-xs text-dim">
      {type}
    </span>
  );
}

function ConfirmBadge({ confirmed }: { confirmed: boolean }) {
  if (confirmed) {
    return (
      <span className="rounded bg-[#1a3a1a] px-2 py-0.5 text-xs text-[#5aad5a]">
        confirmed
      </span>
    );
  }
  return (
    <span className="rounded bg-[#3a2e00] px-2 py-0.5 text-xs text-gold">
      unconfirmed
    </span>
  );
}

function buildPaginationItems(
  currentPage: number,
  totalPages: number
): Array<number | "..."> {
  if (totalPages <= 1) return [];

  const safeCurrentPage = Math.min(Math.max(currentPage, 1), totalPages);
  const pages = new Set<number>([
    1,
    totalPages,
    safeCurrentPage - 1,
    safeCurrentPage,
    safeCurrentPage + 1,
  ]);

  if (safeCurrentPage <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  }

  if (safeCurrentPage >= totalPages - 2) {
    pages.add(totalPages - 1);
    pages.add(totalPages - 2);
    pages.add(totalPages - 3);
  }

  const sortedPages = [...pages]
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((a, b) => a - b);

  const items: Array<number | "..."> = [];
  for (let i = 0; i < sortedPages.length; i++) {
    if (i > 0 && sortedPages[i] - sortedPages[i - 1] > 1) {
      items.push("...");
    }
    items.push(sortedPages[i]);
  }

  return items;
}
