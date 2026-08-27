# syntax=docker/dockerfile:1

# Keep this pinned to a patched Node 24 LTS Docker tag.
ARG NODE_VERSION=24.19.0
ARG PNPM_VERSION=10.18.3

FROM node:${NODE_VERSION}-bookworm-slim AS base

ARG PNPM_VERSION

ENV PNPM_HOME=/pnpm
ENV PATH=${PNPM_HOME}:${PATH}

RUN corepack enable \
  && corepack prepare pnpm@${PNPM_VERSION} --activate

WORKDIR /app

FROM base AS dependencies

RUN apt-get update \
  && apt-get install --yes --no-install-recommends g++ make python3 \
  && rm -rf /var/lib/apt/lists/*

COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

FROM base AS builder

COPY --from=dependencies /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1

# Payload loads its config while Next.js compiles. These values exist only for
# this command; Dokploy supplies the real runtime secret and database URI.
RUN DATABASE_URI=file:/tmp/saf-fleet-build.db \
  PAYLOAD_SECRET=docker-build-only-placeholder \
  pnpm build

FROM node:${NODE_VERSION}-bookworm-slim AS runner

WORKDIR /app

ENV DATABASE_URI=file:/app/data/saf-fleet.db
ENV HOSTNAME=0.0.0.0
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ENV PORT=3010

RUN mkdir -p /app/.next /app/data /app/media \
  && chown -R node:node /app

COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/LICENSE.md ./LICENSE.md

USER node

EXPOSE 3010

HEALTHCHECK --interval=30s --timeout=10s --start-period=45s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3010/api/health').then(r => { if (!r.ok) process.exit(1) }).catch(() => process.exit(1))"]

CMD ["sh", "-c", "test -n \"$PAYLOAD_SECRET\" || { echo 'PAYLOAD_SECRET is required' >&2; exit 1; }; exec node server.js"]
