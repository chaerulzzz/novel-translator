# TODO

> **AI ASSISTANTS**: Check off items as they're completed. Add new tasks as they're discovered. Keep this list current.

## Up Next
- [ ] Phase 3: Create `web/lib/translator.ts` (multi-model abstraction)
- [ ] Phase 3: Implement DeepSeek provider
- [ ] Phase 3: Create `/api/translate` route
- [ ] Phase 3: Test translation end-to-end with a Syosetu chapter

## Backlog
- [ ] Phase 4: Reader view + novel list + chapter list UI
- [ ] Phase 5: WXT extension + Kakao extraction
- [ ] Phase 6: Extension ↔ web app communication
- [ ] Phase 7: Multi-model support + settings page
- [ ] Phase 8: Per-novel glossary feature
- [ ] Phase 9: Polish UI + bug fixes

## Completed
- [x] Phase 1: Initialize Next.js project + Prisma + SQLite
- [x] Phase 1: Create database schema and run migration
- [x] Phase 1: Create basic CRUD API routes (novels, chapters, settings)
- [x] Phase 2: Syosetu adapter (direct fetch via cheerio)
- [x] Phase 2: Kakao Page adapter stub (needsExtension: true)
- [x] Phase 2: `/api/extract` route

## Discovered During Development
- Prisma 7 requires driver adapter (`@prisma/adapter-better-sqlite3` + `better-sqlite3`) — not backwards-compatible with Prisma 5/6 singleton patterns
- Prisma client is generated to `web/app/generated/prisma/` — import from `@/app/generated/prisma/client`
