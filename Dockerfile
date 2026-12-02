# Multi-stage full-stack build for fox3 (Node.js + SQLite D1/R2 shim + Vite Frontend)
FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm install --no-audit --no-fund

COPY . .
ENV NODE_OPTIONS="--max-old-space-size=1536"
RUN npm run build:web

FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=80

COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY server.ts server-env.ts tsconfig.json ./
COPY functions ./functions
COPY migrations ./migrations

RUN mkdir -p /app/.data && chmod -R 777 /app/.data

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/api/health >/dev/null || exit 1

CMD ["npm", "run", "start"]
