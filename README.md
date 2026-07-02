# Novel Translator

A personal web novel translation tool that translates Korean, Japanese, and Chinese web novels into English using AI.

## What it does

1. Paste a novel chapter URL from any supported site (or any website)
2. The app extracts the original text (directly or via Chrome extension)
3. AI translates it to natural English with consistent character names
4. Read the translated chapter in a clean reader view with customizable font/spacing
5. All translations are saved for later reading

## Implemented Features

| Feature | Description |
|---------|-------------|
| Multi-site import | Supports Syosetu direct fetch, Kakao Page extension extraction, and generic website extraction |
| Chrome extension fallback | Extracts text from protected or blocked pages when server-side fetch is not enough |
| EPUB import | Imports local EPUB files, including English EPUBs and Korean/Japanese EPUBs that need translation |
| Automatic translation pipeline | Paste/import text, create chapters, translate, save, and open the reader flow |
| Multi-model AI support | Supports DeepSeek, Anthropic Claude, and OpenAI through configurable settings |
| Per-novel glossary | Auto-detected suggestions plus manual add, edit, confirm, delete, and bulk confirmation |
| Manual glossary extraction | Scans existing chapters in controlled batches, ranges, or next-unscanned mode |
| Reader experience | Clean reader view with configurable font size, font family, line height, and previous/next navigation |
| Reading progress | Tracks last-read chapter per novel and shows continue-reading behavior |
| Chapter management | Fetch next Syosetu chapter, retranslate chapters, retry failed chapters, and delete chapters |
| Novel management | Novel list, detail page, saved chapters, status badges, and two-step delete confirmation |
| Mobile-friendly UI | Responsive home, reader, novel detail, glossary, and EPUB import layouts |
| Deployment support | Runs locally, with Apple Containers, Docker Compose, and Tailscale Funnel sharing |
| Persistent SQLite storage | Uses Prisma 7 with SQLite so translations, glossaries, settings, and imports are saved |
| Configurable extension server | Extension popup can target localhost or a remote/Tailscale server URL |

## Supported Sites

| Site | Language | How it works |
|------|----------|-------------|
| Kakao Page | Korean | Chrome extension extracts from Shadow DOM (requires login + purchased chapters) |
| Syosetu (Ncode) | Japanese | Direct server-side fetch (free public content) |
| Any website | Auto-detect | Generic adapter — server-side fetch, or extension fallback for Cloudflare-blocked sites |

## Tech Stack

- **Web App**: Next.js 16 + TypeScript + Tailwind CSS v4
- **Database**: SQLite via Prisma 7
- **Extension**: WXT (Chrome extension framework)
- **AI**: DeepSeek (primary), Claude, OpenAI — your choice
- **Container**: Docker or Apple Containers

## Getting Started

### Option A: Local Development

```bash
# Web app
cd web
npm install
npx prisma generate
npx prisma db push
npm run dev

# Chrome extension (separate terminal)
cd extension
npm install
npm run dev
```

Open `http://localhost:3000`, go to Settings, enter an API key, start translating.

### Option B: Container (Production)

#### Apple Containers (macOS)

```bash
./run.sh
# App runs at http://localhost:3000
# Data persists in ./data/
```

#### Docker

```bash
docker compose up --build -d
# App runs at http://localhost:3000
# Data persists in docker volume
```

### Chrome Extension Setup

1. Build: `cd extension && npm run build`
2. Open `chrome://extensions` → Developer mode → Load unpacked
3. Select `extension/.output/chrome-mv3/`
4. Click the extension icon to configure the server URL (default: `http://localhost:3000`)

### Share with Friends (Tailscale Funnel)

```bash
tailscale funnel 3000
# → https://your-machine.tail1234.ts.net
```

Friends open the URL in their browser. For Kakao Page or blocked sites, they also sideload the extension and set the server URL to your Funnel address.

## Cost

With DeepSeek V4 Flash, translation remains low cost. Check the current DeepSeek API pricing page for exact rates.

## Documentation

| File | Description |
|------|-------------|
| `DEVELOPER_GUIDE.md` | Full developer guide — architecture, data flow, how to extend |
| `AI_CONTEXT.md` | Technical spec for AI assistants |
| `IDEAS.md` | Feature ideas, implemented features, deployment notes |
| `PROGRESS.md` | Development phase tracking |

## License

Personal use only. This tool is designed for translating content you have legally purchased or accessed.
