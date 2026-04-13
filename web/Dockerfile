# Stage 1: Install dependencies
FROM node:20-alpine AS deps
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# Stage 2: Build the application
FROM node:20-alpine AS builder
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
# Create a temporary SQLite DB so static pages can prerender during build
ENV DATABASE_URL=file:./build.db
RUN npx prisma db push
RUN npm run build

# Stage 3: Production image
FROM node:20-alpine AS runner
RUN apk add --no-cache unzip
WORKDIR /app
ENV NODE_ENV=production

# Copy standalone build output
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

# Copy the empty initialized DB (used as seed if no volume DB exists)
COPY --from=builder /app/build.db /app/seed.db

EXPOSE 3000
ENV HOSTNAME="0.0.0.0"
ENV PORT=3000
ENV DATABASE_URL=file:./data/novel-translator.db

# Ensure data dir + DB exist, then start
CMD sh -c 'mkdir -p /app/data && [ -f /app/data/novel-translator.db ] || cp /app/seed.db /app/data/novel-translator.db && exec node server.js'
