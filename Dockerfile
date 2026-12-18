# ============================================
# Stage 1: Build Go backend binary
# ============================================
ARG VERSION=dev
ARG BUILD_TIME=unknown

FROM --platform=$BUILDPLATFORM golang:1.26.12-alpine3.25 AS go-builder
ARG VERSION
ARG BUILD_TIME
ARG TARGETOS
ARG TARGETARCH
RUN apk upgrade --no-cache
WORKDIR /build
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath -ldflags="-s -w -X tano_blog/backend/internal/version.Version=${VERSION}" -o /build/server ./cmd/server

# ============================================
# Stage 2: Build Next.js frontend (standalone)
# ============================================
FROM node:22-alpine3.25 AS next-builder
ARG VERSION
ARG BUILD_TIME
RUN apk upgrade --no-cache && \
    npm install --global --ignore-scripts --no-audit --no-fund npm@11.21.3 && \
    mkdir -p /build && chown node:node /build
USER node
WORKDIR /build
COPY --chown=node:node frontend/package.json frontend/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY --chown=node:node frontend/ ./

# In Docker, API calls use relative paths (proxied via Next.js rewrites)
ENV NEXT_PUBLIC_API_URL=
ENV NEXT_PUBLIC_APP_VERSION=${VERSION}
ENV NEXT_PUBLIC_BUILD_TIME=${BUILD_TIME}

RUN npm run build

# Prepare standalone output
RUN cp -r .next/standalone/. /build/standalone/ && \
    cp -r .next/static /build/standalone/.next/static && \
    cp -r public /build/standalone/public

# ============================================
# Stage 3: Production image
# ============================================
FROM alpine:3.25 AS runtime

# Install runtime dependencies. rsync and the OpenSSH client are required by
# the optional standby pull replication feature.
RUN apk upgrade --no-cache && \
    apk add --no-cache libstdc++ ca-certificates bash tzdata rsync openssh-client

# The standalone server only needs Node. Keep npm, Yarn and their dependency
# trees in the builder, using the same Alpine release for the runtime ABI.
COPY --from=next-builder /usr/local/bin/node /usr/local/bin/node
RUN node --version

WORKDIR /app

# Copy Go binary
COPY --from=go-builder /build/server .

# Copy Next.js standalone app
COPY --from=next-builder /build/standalone ./next

# Create data directories (uploads, backups)
RUN mkdir -p /data/uploads /data/backups

# Copy entrypoint
COPY docker-entrypoint.sh /usr/local/bin/
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 3000

ENV SERVER_PORT=8080 \
    UPLOAD_DIR=/data/uploads \
    BACKUP_DIR=/data/backups \
    GIN_MODE=release

# Next binds to 0.0.0.0. BusyBox wget may resolve localhost to ::1 only.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:${SERVER_PORT}/health && \
      wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/ || exit 1

ENTRYPOINT ["docker-entrypoint.sh"]
STOPSIGNAL SIGTERM
