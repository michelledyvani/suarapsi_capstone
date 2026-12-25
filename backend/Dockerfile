# syntax=docker/dockerfile:1
# Build context = repo root (npm workspaces). Multi-stage, Alpine, non-root.

FROM node:20-alpine AS builder
WORKDIR /app
RUN apk add --no-cache openssl
COPY package.json package-lock.json* ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
RUN npm install --workspace=backend --include-workspace-root
COPY backend ./backend
WORKDIR /app/backend
RUN npx prisma generate && npm run build

FROM node:20-alpine AS runner
WORKDIR /app/backend
RUN apk add --no-cache openssl \
  && addgroup -S app && adduser -S app -G app
ENV NODE_ENV=production
# node_modules ter-hoist di root workspace (npm workspaces)
COPY --from=builder /app/node_modules /app/node_modules
COPY --from=builder /app/backend/dist ./dist
COPY --from=builder /app/backend/prisma ./prisma
COPY --from=builder /app/backend/package.json ./package.json
RUN mkdir -p uploads && chown -R app:app /app
USER app
EXPOSE 4000
# Proyek ini memakai `prisma db push` (belum ada folder migrations), jadi skema
# didorong SEKALI lewat job/shell host (lihat tutorial), bukan saat start.
# Start: langsung jalankan server (listen di env.PORT; host inject PORT otomatis).
CMD ["node", "dist/server.js"]
