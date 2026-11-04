# Image de production du front Next.js (serveur autonome).
# Construire depuis la racine du dépôt :
#   docker build -f apps/web/Dockerfile -t shadoma-web .
# API_BASE_URL, NEXT_PUBLIC_* et CSP_REPORT_URI sont figées au build.

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ARG API_BASE_URL=http://api:3001
ARG NEXT_PUBLIC_SITE_URL=
ARG NEXT_PUBLIC_API_BASE_URL=
ARG NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=
ARG NEXT_PUBLIC_SENTRY_DSN=
ARG NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE=0.1
ARG NEXT_PUBLIC_DEMO_EVENT_SLUG=
ARG NEXT_PUBLIC_TICKET_SALES_OPEN=true
ARG CSP_REPORT_URI=
ENV API_BASE_URL=$API_BASE_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL \
    NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=$NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME \
    NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN \
    NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE=$NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE \
    NEXT_PUBLIC_DEMO_EVENT_SLUG=$NEXT_PUBLIC_DEMO_EVENT_SLUG \
    NEXT_PUBLIC_TICKET_SALES_OPEN=$NEXT_PUBLIC_TICKET_SALES_OPEN \
    CSP_REPORT_URI=$CSP_REPORT_URI \
    NEXT_OUTPUT_STANDALONE=true
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/web/package.json apps/web/
COPY packages/db/package.json packages/db/
COPY packages/shared/package.json packages/shared/
RUN npm ci --workspace=@votezpro/web --workspace=@votezpro/shared --include-workspace-root
COPY packages/shared ./packages/shared
COPY design-system ./design-system
COPY apps/web ./apps/web
RUN npm --prefix packages/shared run build && npm --prefix apps/web run build

FROM node:22-bookworm-slim
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
