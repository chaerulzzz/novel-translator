# CLAUDE.md — Claude Code Instructions

## Project

Novel Translator — a personal web novel translation tool (Next.js web app + WXT Chrome extension).

## First Steps

1. **Always read `AI_CONTEXT.md` first** — it contains the full project brief, architecture, DOM structures, and data models.
2. **Check `PROGRESS.md`** — it tracks what's been completed and what's next.
3. **Check `TODO.md`** — it has the current task list.

## Critical Rules

### Documentation Updates (MANDATORY)

> **After completing EACH development phase, you MUST:**
> 1. Update `PROGRESS.md` with: what was completed, files created/modified, issues encountered, deviations from plan
> 2. Update `TODO.md` with: completed items checked off, new tasks discovered
> 3. Update `AI_CONTEXT.md` if any architectural decisions changed
> 4. **Do NOT proceed to the next phase without updating these files first**
>
> This is critical because the developer may switch to a different AI assistant (DeepSeek) mid-project. The documentation must be current enough for any AI to pick up where you left off.

### Coding Standards

- **TypeScript** for all files (strict mode)
- **React functional components** with hooks
- **Tailwind CSS** for styling — no separate CSS files
- Use **named exports** for components, **default exports** for pages
- Keep components small and focused — one component per file
- Use **Prisma** for all database operations — never raw SQL
- **Error handling**: always handle API errors gracefully with user-friendly messages
- Use **async/await** over .then() chains

### Project Structure Rules

- Web app code goes in `web/`
- Extension code goes in `extension/`
- Shared types can go in a top-level `types/` directory if needed
- API routes use Next.js App Router conventions (`app/api/.../route.ts`)
- Site adapters go in `web/lib/adapters/` and must implement the `SiteAdapter` interface

### AI Translation

- DeepSeek API follows OpenAI's format — use the same client code with different base URL
- Anthropic API has a different format — needs its own handler
- Always include glossary terms in the translation prompt
- Parse glossary suggestions from AI response (look for `###GLOSSARY_SUGGESTIONS###` markers)
- Chunk long chapters if they exceed model context limits

### Chrome Extension (WXT)

- Content scripts should wait for full page load before extracting
- Kakao Page uses Shadow DOM — must access via `element.shadowRoot`
- Send extracted text to `http://localhost:3000/api/receive-text`
- Extension should be minimal — only extraction logic, no translation

### Testing Approach

- Test Syosetu adapter first (no extension needed, quick feedback loop)
- Test Kakao Page extraction manually in browser console before building the content script
- For translation, start with a single short paragraph before processing full chapters

## Developer Context

- The developer primarily codes in **Flutter** and has **beginner-level ReactJS** knowledge
- Prefer clear, well-commented code over clever abstractions
- Explain non-obvious patterns when introducing them
- When in doubt, choose the simpler approach

## Common Commands

```bash
# Web app
cd web && npm run dev          # Start Next.js dev server
cd web && npx prisma studio    # Open Prisma database GUI
cd web && npx prisma db push   # Push schema changes to SQLite

# Extension
cd extension && npm run dev    # Start WXT dev server (auto-loads extension)
cd extension && npm run build  # Build extension for production
```

## File Reference

| File | Purpose |
|------|---------|
| `AI_CONTEXT.md` | Full project brief, architecture, DOM structures — READ FIRST |
| `PROGRESS.md` | Phase completion tracking — UPDATE AFTER EACH PHASE |
| `TODO.md` | Current task list — UPDATE AFTER EACH PHASE |
| `CLAUDE.md` | This file — Claude Code instructions |
| `README.md` | Human-readable project documentation |
