# Progress Tracker

> **AI ASSISTANTS**: Update this file after completing each phase. This ensures continuity if the developer switches between AI tools (Claude Code ↔ DeepSeek).

## Current Status

**Current Phase**: Phase 3 (DeepSeek Translation)
**Last Updated**: 2026-03-27
**Last Updated By**: Claude Code (claude-sonnet-4-6)

---

## Phase 1 — Project Setup + Data Models
**Status**: ✅ Complete
**Completed**: 2026-03-27

### Tasks
- [x] Initialize Next.js project in `web/`
- [x] Install dependencies (Prisma 7, @prisma/adapter-better-sqlite3, better-sqlite3, cheerio, dotenv)
- [x] Set up Prisma with SQLite
- [x] Create database schema (Novel, Chapter, GlossaryEntry, Settings)
- [x] Run initial migration
- [x] Create basic CRUD API routes for novels and chapters
- [x] Verify build succeeds (`npm run build` passes cleanly)

### Files Created
- `web/` — Next.js 16 app (TypeScript, Tailwind, App Router)
- `web/prisma/schema.prisma` — All 4 models with cascade deletes
- `web/prisma/dev.db` — SQLite database (created by migration)
- `web/prisma/migrations/20260327161814_init/` — Initial migration
- `web/prisma.config.ts` — Prisma CLI config (auto-generated)
- `web/lib/db.ts` — Prisma client singleton (uses PrismaBetterSqlite3 adapter)
- `web/app/generated/prisma/` — Generated Prisma client (do not edit)
- `web/app/api/novels/route.ts` — GET list, POST create
- `web/app/api/novels/[id]/route.ts` — GET single, PUT update, DELETE
- `web/app/api/chapters/route.ts` — GET list by novelId, POST create
- `web/app/api/chapters/[id]/route.ts` — GET single, PUT update
- `web/app/api/settings/route.ts` — GET (upsert defaults), PUT update

### Issues / Notes
- **Prisma 7 breaking change**: Requires a driver adapter — no longer supports direct connection string. Used `@prisma/adapter-better-sqlite3` + `better-sqlite3`.
- Prisma 7 generates the client to `web/app/generated/prisma/` (not `node_modules`). Import from `@/app/generated/prisma/client`.
- `web/app/generated/prisma/` should be in `.gitignore` (regenerated via `npx prisma generate`).

---

## Phase 2 — Syosetu Adapter (Direct Fetch)
**Status**: ✅ Complete
**Completed**: 2026-03-27

### Tasks
- [x] Create SiteAdapter interface in `web/lib/adapters/types.ts`
- [x] Create adapter registry in `web/lib/adapters/index.ts`
- [x] Implement Syosetu adapter in `web/lib/adapters/syosetu.ts`
- [x] Create Kakao Page adapter stub in `web/lib/adapters/kakaopage.ts`
- [x] Create `/api/extract` route for server-side fetch + parse

### Files Created
- `web/lib/adapters/types.ts` — SiteAdapter interface
- `web/lib/adapters/syosetu.ts` — Direct-fetch adapter using cheerio (`#novel_honbun > p`)
- `web/lib/adapters/kakaopage.ts` — Stub (needsExtension: true, no fetchAndExtract)
- `web/lib/adapters/index.ts` — Adapter registry with `getAdapter(url)` + `getAllAdapters()`
- `web/app/api/extract/route.ts` — `GET /api/extract?url=...`

### Issues / Notes
- Test Syosetu with: `curl "http://localhost:3000/api/extract?url=https://ncode.syosetu.com/n5091lx/3/"`

---

## Phase 3 — DeepSeek Translation Integration
**Status**: ⬜ Not started
**Target**: Day 2

### Tasks
- [ ] Create multi-model translator abstraction in `web/lib/translator.ts`
- [ ] Implement DeepSeek provider (OpenAI-compatible API)
- [ ] Create `/api/translate` route
- [ ] Create Settings model seed with defaults
- [ ] Test translation of a single Syosetu paragraph
- [ ] Test full chapter translation
- [ ] Verify glossary injection in prompt works

### Files Created
_(fill in after completion)_

### Issues / Notes
_(fill in after completion)_

---

## Phase 4 — Reader View + UI
**Status**: ⬜ Not started
**Target**: Day 2

### Tasks
- [ ] Build home page — novel list + URL input
- [ ] Build novel detail page — chapter list + basic info
- [ ] Build reader view — translated chapter display
- [ ] Build translation progress page — shows status/loading
- [ ] Create NovelSelector component (new vs existing)
- [ ] Wire up the full flow: paste URL → create novel → translate → read
- [ ] Test end-to-end with Syosetu

### Files Created
_(fill in after completion)_

### Issues / Notes
_(fill in after completion)_

---

## Phase 5 — WXT Extension + Kakao Page Extraction
**Status**: ⬜ Not started
**Target**: Day 3

### Tasks
- [ ] Initialize WXT project in `extension/`
- [ ] Install dependencies
- [ ] Create content script for Kakao Page
- [ ] Implement Shadow DOM text extraction
- [ ] Test extraction manually in browser console first
- [ ] Verify extraction works on `page.kakao.com/content/*/viewer/*`
- [ ] Handle page load timing (wait for content to decrypt/render)

### Files Created
_(fill in after completion)_

### Issues / Notes
_(fill in after completion)_

---

## Phase 6 — Extension ↔ Web App Communication
**Status**: ⬜ Not started
**Target**: Day 3-4

### Tasks
- [ ] Create `/api/receive-text` route
- [ ] Extension background script relays text to web app API
- [ ] Web app opens new tab with Kakao URL when user submits
- [ ] Test full flow: paste Kakao URL → extension extracts → web app translates
- [ ] Handle error cases (page not loaded, not logged in, etc.)

### Files Created
_(fill in after completion)_

### Issues / Notes
_(fill in after completion)_

---

## Phase 7 — Multi-Model Support + Settings Page
**Status**: ⬜ Not started
**Target**: Day 5

### Tasks
- [ ] Add Anthropic Claude provider to translator
- [ ] Add OpenAI provider to translator
- [ ] Build settings page UI
- [ ] API key input fields (per provider)
- [ ] Model selector dropdown
- [ ] Temperature slider (0.0 - 1.0)
- [ ] Customizable system prompt textarea
- [ ] Settings persistence via Prisma

### Files Created
_(fill in after completion)_

### Issues / Notes
_(fill in after completion)_

---

## Phase 8 — Per-Novel Glossary
**Status**: ⬜ Not started
**Target**: Day 6

### Tasks
- [ ] Implement glossary auto-detection from AI response
- [ ] Parse `###GLOSSARY_SUGGESTIONS###` block from translation output
- [ ] Save auto-detected terms as unconfirmed
- [ ] Build GlossaryEditor component on novel detail page
- [ ] Add/edit/delete/confirm glossary entries
- [ ] "New terms detected" notification after translation
- [ ] Inject confirmed + unconfirmed glossary into translation prompts
- [ ] Create `/api/glossary` CRUD routes

### Files Created
_(fill in after completion)_

### Issues / Notes
_(fill in after completion)_

---

## Phase 9 — Polish + Bug Fixes
**Status**: ⬜ Not started
**Target**: Day 7

### Tasks
- [ ] UI polish — consistent spacing, loading states, error states
- [ ] Mobile-friendly reader view
- [ ] "Fetch next chapter" button in reader
- [ ] Retranslate option (with different model/temperature)
- [ ] Delete novel / chapter functionality
- [ ] Edge case handling
- [ ] Final end-to-end testing with both sites

### Files Created
_(fill in after completion)_

### Issues / Notes
_(fill in after completion)_

---

## Architectural Decisions Log

| Date | Decision | Reasoning |
|------|----------|-----------|
| 2026-03-27 | SQLite over PostgreSQL | Personal use, no external DB needed |
| 2026-03-27 | WXT over Plasmo | More actively maintained, Vite-based |
| 2026-03-27 | Site adapter pattern | Easy to add new novel sites |
| 2026-03-27 | Glossary auto-detect + manual | AI suggests, user confirms |
| 2026-03-27 | Prisma 7 + @prisma/adapter-better-sqlite3 | Prisma 7 requires driver adapters; better-sqlite3 is the standard local SQLite choice |
| 2026-03-27 | Prisma client generated to app/generated/prisma/ | Prisma 7 default; import from `@/app/generated/prisma/client` |
