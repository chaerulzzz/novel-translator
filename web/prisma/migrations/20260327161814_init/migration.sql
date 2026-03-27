-- CreateTable
CREATE TABLE "Novel" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "site" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "sourceLanguage" TEXT NOT NULL,
    "coverImage" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Chapter" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "novelId" TEXT NOT NULL,
    "chapterId" TEXT NOT NULL,
    "chapterNumber" INTEGER,
    "title" TEXT,
    "originalText" TEXT NOT NULL,
    "translatedText" TEXT,
    "modelUsed" TEXT,
    "temperature" REAL NOT NULL DEFAULT 0.7,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "errorMessage" TEXT,
    "translatedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Chapter_novelId_fkey" FOREIGN KEY ("novelId") REFERENCES "Novel" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GlossaryEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "novelId" TEXT NOT NULL,
    "original" TEXT NOT NULL,
    "translated" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'character',
    "isConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "autoDetected" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GlossaryEntry_novelId_fkey" FOREIGN KEY ("novelId") REFERENCES "Novel" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Settings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "aiProvider" TEXT NOT NULL DEFAULT 'deepseek',
    "aiModel" TEXT NOT NULL DEFAULT 'deepseek-chat',
    "temperature" REAL NOT NULL DEFAULT 0.7,
    "deepseekKey" TEXT,
    "anthropicKey" TEXT,
    "openaiKey" TEXT,
    "systemPrompt" TEXT NOT NULL DEFAULT 'You are a professional novel translator. Translate the following web novel text to natural, fluent English. Maintain the original tone, emotions, and narrative style. Use the provided glossary for consistent character/term names. Write as if this were originally written in English — avoid stiff or literal translations.'
);

-- CreateIndex
CREATE UNIQUE INDEX "Novel_site_seriesId_key" ON "Novel"("site", "seriesId");

-- CreateIndex
CREATE UNIQUE INDEX "Chapter_novelId_chapterId_key" ON "Chapter"("novelId", "chapterId");

-- CreateIndex
CREATE UNIQUE INDEX "GlossaryEntry_novelId_original_key" ON "GlossaryEntry"("novelId", "original");
