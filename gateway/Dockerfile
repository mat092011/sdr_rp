# ---- Build stage ----
# Build context must be the repo root: docker build -f gateway/Dockerfile .
FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY gateway/package*.json ./gateway/
COPY frontend/package*.json ./frontend/
RUN npm ci --workspace=gateway --include-workspace-root

COPY gateway ./gateway
RUN npm run build -w gateway

# ---- Runtime stage ----
FROM node:22-alpine AS runner

ENV NODE_ENV=production

WORKDIR /app

COPY package*.json ./
COPY gateway/package*.json ./gateway/
COPY frontend/package*.json ./frontend/
RUN npm ci --workspace=gateway --omit=dev && npm cache clean --force

COPY --from=builder /app/gateway/dist ./gateway/dist

EXPOSE 3001

USER node

CMD ["node", "gateway/dist/server.js"]
