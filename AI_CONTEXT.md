# Novel Translator - AI Context Document

> **IMPORTANT FOR AI ASSISTANTS**: Read this entire file before writing any code. This is the single source of truth for the project. After completing each development phase, UPDATE the `PROGRESS.md` file and this document if architectural decisions change.

---

## Project Overview

A personal-use web novel translator consisting of a **Next.js web app** and a lightweight **Chrome extension**. The app translates Korean and Japanese web novels into English using AI APIs (DeepSeek, Claude, OpenAI). It mimics the flow of OpenNovel.co but is free and self-hosted.

### User Flow

1. User opens the web app at `localhost:3000`
2. Pastes a novel chapter URL (e.g., from Kakao Page or Syosetu)
3. If it's a new novel → app asks for a novel name. If existing → auto-detects via `seriesId`
4. For protected sites (Kakao Page): opens a new browser tab, the Chrome extension extracts text from the page and sends it back to the web app
5. For public sites (Syosetu): web app fetches and extracts text directly server-side
6. Web app sends extracted text + glossary to AI API for translation
7. Translated chapter is saved and displayed in a reader view
8. All translations are persisted — user can revisit any translated chapter later

---

## Tech Stack

| Component | Technology | Notes |
|-----------|-----------|-------|
| Web App | Next.js (React + TypeScript) | App Router, runs on localhost:3000 |
| Styling | Tailwind CSS | |
| Database | SQLite via Prisma | Local file, no external DB needed |
| Chrome Extension | WXT framework (Vite-based) | React + TypeScript |
| AI Translation | DeepSeek V3.2 (primary), Claude, OpenAI | Multi-model, user selects in settings |
| Communication | Extension → Web App via fetch to localhost API | |

---

## Architecture

### Flow Diagram

```
[Web App]                          [Extension]              [Novel Site]
   |                                   |                        |
   | 1. User pastes URL               |                        |
   | 2. Parse URL → detect site       |                        |
   | 3. Check: novel exists?          |                        |
   |    NO → prompt novel name        |                        |
   |    YES → auto-select novel       |                        |
   | 4. Create chapter (pending)      |                        |
   |                                   |                        |
   | [If needs extension]              |                        |
   | 5a. Open novel tab ──────────────►| ──────────────────────►|
   |                                   | 6a. Detect site        |
   |                                   |     Extract text       |
   | 7a. Receive text ◄───────────────|                        |
   |                                   |                        |
   | [If direct fetch]                 |                        |
   | 5b. Server-side fetch ────────────────────────────────────►|
   | 6b. Parse HTML, extract text ◄────────────────────────────|
   |                                   |                        |
   | 8. Save originalText             |                        |
   | 9. Call AI API + glossary        |                        |
   | 10. Save translatedText          |                        |
   | 11. Display in reader            |                        |
```

### Site Adapter Pattern

The app supports multiple novel sites through adapters. Each adapter knows how to extract text from a specific site.

```typescript
interface SiteAdapter {
  name: string;                         // "kakaopage" | "syosetu"
  displayName: string;                  // "Kakao Page" | "Syosetu (Ncode)"
  matchUrl(url: string): boolean;       // Does this URL belong to this site?
  needsExtension: boolean;              // Direct fetch or extension required?
  sourceLanguage: "ko" | "ja" | "zh";
  parseUrl(url: string): {
    seriesId: string;
    chapterId: string;
  };
  // For direct-fetch sites only:
  fetchAndExtract?(url: string): Promise<string>;
}
```

Adding a new site = writing a new adapter file. No changes to core app logic needed.

---

## Supported Sites

### Kakao Page (page.kakao.com) — REQUIRES EXTENSION

- **URL pattern**: `page.kakao.com/content/{seriesId}/viewer/{productId}`
- **Language**: Korean
- **Auth required**: Yes (user must be logged in and have purchased chapters)
- **Text extraction method**: Chrome extension content script

#### Kakao Page DOM Structure (CRITICAL)

The novel text is inside a **Shadow DOM**:

```
Main DOM:
  div (style contains "visibility: visible", has width/height)
    → <template shadowrootmode="open">

Shadow DOM:
  div.DC1CN (outer container, has width/height/overflow:hidden)
    → div.DC2CN (inner container, CSS multi-column layout)
      → h3 (chapter title, e.g. "121화")
      → p.txt[data-p-id="0"] (paragraph)
      → p.txt[data-p-id="1"] (paragraph)
      → p.txt[data-p-id="2"] (paragraph)
      → ... (sequential paragraphs)
```

**Extraction code**:
```javascript
// Access the Shadow DOM host
const shadowHost = document.querySelector('div[style*="visibility: visible"]');
const shadowRoot = shadowHost?.shadowRoot;

// Get all text paragraphs
const paragraphs = shadowRoot?.querySelectorAll('p.txt');
const text = [...paragraphs]
  .map(p => p.textContent)
  .filter(t => t && t.trim().length > 0)
  .join('\n');
```

**Important notes**:
- Kakao uses CSS multi-column layout for page-flip mode
- The DC2CN div shifts via `left` CSS property to show different "pages"
- The extension should grab ALL p.txt text regardless of which "page" is visible
- `user-select: none` is set via CSS but DOM text is still accessible via JS
- Content is encrypted initially via `window.ecvars` and decrypted client-side
- The extension runs AFTER the page has fully loaded and decrypted

### Syosetu / Ncode (ncode.syosetu.com) — DIRECT FETCH

- **URL pattern**: `ncode.syosetu.com/{novelId}/{chapterNumber}/`
- **Language**: Japanese
- **Auth required**: No (free public content)
- **Text extraction method**: Server-side fetch + HTML parsing

#### Syosetu DOM Structure

Standard HTML, no Shadow DOM or encryption:
```
<div id="novel_honbun" class="novel_view">
  <p id="L1">First line of text</p>
  <p id="L2">Second line of text</p>
  ...
</div>
```

**Extraction**: Fetch the URL server-side, parse HTML, extract text from `#novel_honbun > p` elements.

---

## Data Model (Prisma Schema)

```prisma
model Novel {
  id             String    @id @default(cuid())
  name           String
  site           String    // "kakaopage" | "syosetu"
  seriesId       String
  sourceLanguage String    // "ko" | "ja" | "zh"
  coverImage     String?
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt
  chapters       Chapter[]
  glossary       GlossaryEntry[]

  @@unique([site, seriesId])
}

model Chapter {
  id             String    @id @default(cuid())
  novelId        String
  novel          Novel     @relation(fields: [novelId], references: [id])
  chapterId      String    // productId (Kakao) or chapter number (Syosetu)
  chapterNumber  Int?
  title          String?
  originalText   String    // Full Korean/Japanese text
  translatedText String?   // Full English translation
  modelUsed      String?   // "deepseek-chat", "claude-sonnet-4-6", etc.
  temperature    Float     @default(0.7)
  status         String    @default("pending") // pending | translating | done | error
  errorMessage   String?
  translatedAt   DateTime?
  createdAt      DateTime  @default(now())

  @@unique([novelId, chapterId])
}

model GlossaryEntry {
  id           String  @id @default(cuid())
  novelId      String
  novel        Novel   @relation(fields: [novelId], references: [id])
  original     String  // "아넬리"
  translated   String  // "Anely"
  type         String  @default("character") // character | place | term | title | other
  isConfirmed  Boolean @default(false)
  autoDetected Boolean @default(true)
  createdAt    DateTime @default(now())

  @@unique([novelId, original])
}

model Settings {
  id          String @id @default("default")
  aiProvider  String @default("deepseek")    // deepseek | anthropic | openai
  aiModel     String @default("deepseek-chat")
  temperature Float  @default(0.7)
  deepseekKey String?
  anthropicKey String?
  openaiKey    String?
  systemPrompt String @default("You are a professional novel translator. Translate the following {sourceLanguage} web novel text to natural, fluent English. Maintain the original tone, emotions, and narrative style. Use the provided glossary for consistent character/term names. Write as if this were originally written in English — avoid stiff or literal translations.")
}
```

---

## AI Translation Integration

### Multi-Model Abstraction

```typescript
interface TranslationConfig {
  provider: "deepseek" | "anthropic" | "openai";
  model: string;
  apiKey: string;
  temperature: number;      // 0.0 - 1.0, default 0.7
  systemPrompt: string;
}

// API endpoints:
// DeepSeek:  https://api.deepseek.com/v1/chat/completions (OpenAI-compatible)
// Anthropic: https://api.anthropic.com/v1/messages
// OpenAI:    https://api.openai.com/v1/chat/completions
```

### Translation Prompt Structure

```
[System Prompt] (customizable, ~400 tokens)
+
[Glossary] (~10 tokens per term)
"Use these translations consistently:
- 아넬리 → Anely (character)
- 사무엘 → Samuel (character)
- 벨라디아 → Belladia (place)"
+
[Chapter Text] (~2,500 tokens input → ~3,500 tokens output)
```

### Glossary Auto-Detection

On translation, include an extra instruction:
```
After translating, also return any NEW character names, place names, or important terms
you found that are NOT already in the glossary above. Return them as JSON at the end:
###GLOSSARY_SUGGESTIONS###
[{"original": "제논", "translated": "Jenon", "type": "character"}]
###END_GLOSSARY_SUGGESTIONS###
```

Parse the response, split translation text from glossary suggestions, save new terms as `autoDetected: true, isConfirmed: false`.

### Cost Reference (per chapter, ~6,000 tokens total)

| Provider | Model | Cost/chapter | 100 chapters/month |
|----------|-------|-------------|-------------------|
| DeepSeek | V3.2 (deepseek-chat) | ~$0.0003 | ~$0.03 |
| DeepSeek | V4 | ~$0.0004 | ~$0.04 |
| Anthropic | Claude Haiku 4.5 | ~$0.005 | ~$0.50 |
| Anthropic | Claude Sonnet 4.6 | ~$0.06 | ~$5.90 |
| OpenAI | GPT-4o mini | ~$0.003 | ~$0.27 |

---

## Project Structure

```
novel-translator/
├── web/                              # Next.js web app
│   ├── app/
│   │   ├── page.tsx                  # Home — novel list + URL input
│   │   ├── novel/[id]/
│   │   │   ├── page.tsx              # Novel detail — chapter list + glossary
│   │   │   └── chapter/[chapterId]/
│   │   │       └── page.tsx          # Reader view
│   │   ├── translate/
│   │   │   └── page.tsx              # Translation progress page
│   │   └── settings/
│   │       └── page.tsx              # API keys, model, temperature, prompt
│   ├── app/api/
│   │   ├── translate/route.ts        # AI translation endpoint
│   │   ├── extract/route.ts          # Direct-fetch extraction (Syosetu)
│   │   ├── receive-text/route.ts     # Receives text from extension (Kakao)
│   │   ├── novels/route.ts           # CRUD novels
│   │   ├── novels/[id]/route.ts      # Single novel operations
│   │   ├── chapters/route.ts         # CRUD chapters
│   │   └── glossary/route.ts         # Glossary CRUD + auto-detect
│   ├── lib/
│   │   ├── db.ts                     # Prisma client
│   │   ├── translator.ts             # Multi-model AI abstraction
│   │   ├── glossary.ts               # Glossary helpers + auto-detect parser
│   │   ├── models.ts                 # AI model configurations
│   │   └── adapters/
│   │       ├── index.ts              # Adapter registry + URL matcher
│   │       ├── kakaopage.ts          # Kakao Page adapter
│   │       ├── syosetu.ts            # Syosetu/Ncode adapter
│   │       └── types.ts              # SiteAdapter interface
│   ├── components/
│   │   ├── NovelCard.tsx
│   │   ├── ChapterList.tsx
│   │   ├── ReaderView.tsx
│   │   ├── TranslationProgress.tsx
│   │   ├── URLInput.tsx
│   │   ├── NovelSelector.tsx
│   │   └── GlossaryEditor.tsx
│   ├── prisma/
│   │   └── schema.prisma
│   ├── package.json
│   └── tsconfig.json
│
├── extension/                        # WXT Chrome extension
│   ├── entrypoints/
│   │   ├── content/
│   │   │   ├── kakaopage.ts          # Kakao Page text extractor
│   │   │   └── index.ts             # Routes to correct extractor by URL
│   │   ├── background.ts            # Relays extracted text to web app
│   │   └── popup/
│   │       └── App.tsx               # Simple status popup
│   ├── lib/
│   │   └── extractors/
│   │       └── kakaopage.ts          # Shadow DOM extraction logic
│   ├── wxt.config.ts
│   ├── package.json
│   └── tsconfig.json
│
├── AI_CONTEXT.md                     # This file (project brief for any AI)
├── CLAUDE.md                         # Claude Code specific instructions
├── PROGRESS.md                       # Phase tracking and progress log
├── TODO.md                           # Current tasks
└── README.md                         # Human-readable project readme
```

---

## Web App Pages

| Route | Purpose |
|-------|---------|
| `/` | Home — list of saved novels + URL input to translate |
| `/translate` | Translation in progress — shows status and loading |
| `/novel/[id]` | Novel detail — chapter list, glossary editor |
| `/novel/[id]/chapter/[chapterId]` | Reader view — full translated chapter |
| `/settings` | API keys, default model, temperature slider, system prompt |

---

## Extension ↔ Web App Communication

1. Web app opens a novel chapter URL in a new tab
2. Extension content script detects the URL matches a supported site
3. Content script waits for page to fully load, then extracts text
4. Content script sends extracted text to `http://localhost:3000/api/receive-text` via fetch:
```json
{
  "url": "https://page.kakao.com/content/58985428/viewer/59023377",
  "site": "kakaopage",
  "seriesId": "58985428",
  "chapterId": "59023377",
  "text": "매끄럽게 움직이는 아넬리의 팔 동작을..."
}
```
5. Web app receives text, triggers translation, updates UI

---

## Development Phases

| Phase | Description | Priority |
|-------|-------------|----------|
| 1 | Next.js + Prisma + SQLite setup, data models, basic CRUD API | Day 1 |
| 2 | Syosetu adapter (direct fetch, no extension needed) | Day 1 |
| 3 | DeepSeek translation integration | Day 2 |
| 4 | Reader view + chapter list + novel list UI | Day 2 |
| 5 | WXT extension + Kakao Page Shadow DOM extraction | Day 3 |
| 6 | Extension ↔ web app communication wiring | Day 3-4 |
| 7 | Multi-model support (Claude, OpenAI) + settings page | Day 5 |
| 8 | Per-novel glossary (auto-detect + manual edit) | Day 6 |
| 9 | Polish UI + bug fixes | Day 7 |

> **CRITICAL**: After completing each phase, UPDATE `PROGRESS.md` with what was done, any issues encountered, and any deviations from this plan.

---

## Key Technical Decisions

- **SQLite over PostgreSQL**: Personal use, no need for a separate DB server
- **WXT over Plasmo**: More actively maintained, Vite-based, better DX
- **Site adapter pattern**: Makes adding new sites trivial
- **Glossary auto-detect + manual edit**: AI suggests names, user confirms/corrects
- **Temperature exposed to user**: Novel translation quality varies significantly with temperature (0.7 recommended default)
- **API keys in SQLite settings table**: Personal local use only, acceptable security for this context
