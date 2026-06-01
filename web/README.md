# Novel Translator Web App

Next.js web app for Novel Translator. It handles URL extraction, EPUB import, AI translation, glossary management, persisted chapters, and reader views.

## Local Development

```bash
cd web
npm install
npx prisma generate
npx prisma db push
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Common Commands

```bash
npm run dev
npm run build
npm run lint
npx prisma studio
npx prisma db push
npx prisma generate
```

## Project Notes

- App Router code lives in `app/`.
- Shared UI components live in `components/`.
- Site adapters live in `lib/adapters/`.
- Prisma schema lives in `prisma/schema.prisma`.
- Generated Prisma client lives in `app/generated/prisma/` and should not be edited directly.

## More Context

Read the root `README.md`, `AI_CONTEXT.md`, `PROGRESS.md`, and `TODO.md` before making project changes.
