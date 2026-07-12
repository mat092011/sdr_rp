# ---- Build stage ----
# Build context must be the repo root: docker build -f gateway/Dockerfile .
FROM oven/bun:1-alpine AS builder

WORKDIR /app

COPY package.json bun.lock ./
COPY gateway/package.json ./gateway/
COPY frontend/package.json ./frontend/
RUN bun install --frozen-lockfile

COPY gateway ./gateway
RUN bun run --filter gateway build

# ---- Runtime stage ----
FROM oven/bun:1-alpine AS runner

ENV NODE_ENV=production

WORKDIR /app

COPY package.json bun.lock ./
COPY gateway/package.json ./gateway/
COPY frontend/package.json ./frontend/
RUN bun install --frozen-lockfile --production

COPY --from=builder /app/gateway/dist ./gateway/dist

EXPOSE 3001

USER bun

CMD ["bun", "gateway/dist/server.js"]
