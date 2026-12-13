# MAGIC Business Manager — API image (build context: repository root)
FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && apt-get clean && corepack enable
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter "@magic/api..."
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @magic/shared build && pnpm --filter @magic/api build

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build --chown=node:node /app /app
USER node
WORKDIR /app/apps/api
EXPOSE 3000
# تطبيق الـ migrations (غير مدمِّرة) بدور المالك ثم تشغيل الخادم بدور التطبيق
CMD ["sh", "-c", "pnpm exec prisma migrate deploy && node dist/main.js"]
