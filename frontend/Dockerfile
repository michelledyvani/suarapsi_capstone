# syntax=docker/dockerfile:1
# Build context = repo root (npm workspaces). Static build disajikan nginx non-root.

FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
COPY frontend/package.json ./frontend/
COPY backend/package.json ./backend/
RUN npm install --workspace=frontend --include-workspace-root
COPY frontend ./frontend
WORKDIR /app/frontend
RUN npm run build

# Image nginx tanpa root (berjalan sebagai uid 101, port 8080)
FROM nginxinc/nginx-unprivileged:alpine AS runner
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/frontend/dist /usr/share/nginx/html
EXPOSE 8080
