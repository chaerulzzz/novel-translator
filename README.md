# Novel Translator

A personal web novel translation tool that translates Korean and Japanese web novels into English using AI.

## What it does

1. Paste a novel chapter URL from a supported site
2. The app extracts the original text (directly or via Chrome extension)
3. AI translates it to natural English with consistent character names
4. Read the translated chapter in a clean reader view
5. All translations are saved for later reading

## Supported Sites

| Site | Language | How it works |
|------|----------|-------------|
| Kakao Page | Korean | Chrome extension extracts text (requires login + purchased chapters) |
| Syosetu (Ncode) | Japanese | Direct server-side fetch (free public content) |

## Tech Stack

- **Web App**: Next.js + TypeScript + Tailwind CSS
- **Database**: SQLite via Prisma
- **Extension**: WXT (Chrome extension framework)
- **AI**: DeepSeek (primary), Claude, OpenAI — your choice

## Getting Started

### Prerequisites
- Node.js 18+
- Chrome browser
- An API key from at least one AI provider (DeepSeek recommended — cheapest)

### Setup

```bash
# Web app
cd web
npm install
npx prisma db push
npm run dev

# Chrome extension
cd extension
npm install
npm run dev
```

### Configuration

1. Open `http://localhost:3000/settings`
2. Enter your AI API key
3. Choose your preferred model and temperature
4. Start translating!

## Cost

With DeepSeek V3.2, translating 100 chapters per month costs approximately $0.03. Yes, three cents.

## License

Personal use only. This tool is designed for translating content you have legally purchased or accessed.
