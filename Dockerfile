# ─── Stage 1: Builder ────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Copy dependency manifests first to leverage Docker layer caching
COPY package.json package-lock.json .npmrc ./
RUN npm ci --include=dev

# Copy source and compile TypeScript
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src

RUN npm run build

# Prune dev dependencies — only production deps in final image
RUN npm prune --omit=dev

# ─── Stage 2: Development ────────────────────────────────────────────────────
FROM node:20-alpine AS development

WORKDIR /app

# Copy dependency manifests
COPY package.json package-lock.json .npmrc ./

# Install all dependencies including dev deps
RUN npm ci --include=dev

# Copy config files (these will be mounted in docker-compose for hot reload)
COPY tsconfig.json tsconfig.build.json nest-cli.json ./

# Source will be mounted as volume
EXPOSE 3000

CMD ["npm", "run", "start:dev"]

# ─── Stage 3: Production ─────────────────────────────────────────────────────
FROM node:20-alpine AS production

WORKDIR /app

# Security: run as non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001 -G nodejs

# Copy only what is needed at runtime
COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/package.json ./package.json

USER nestjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/v1/health || exit 1

CMD ["node", "dist/main"]
