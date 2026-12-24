# CycleSale: image aplikasi Next.js (output standalone).
# Basis Debian slim, bukan Alpine: onnxruntime-node tidak mendukung musl.
#
#   docker compose up -d --build          → db + web (migrasi berjalan otomatis saat web menyala)
#   docker compose --profile tools run --rm tools npm run db:seed
#   docker compose --profile tools run --rm tools npm run sim

ARG NODE_VERSION=22.12.0

FROM node:${NODE_VERSION}-bookworm-slim AS base
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ---------- dependensi (termasuk dev, untuk build dan alat) ----------
FROM base AS deps
# Biner CUDA onnxruntime tidak dibutuhkan; inferensi berjalan di CPU.
ENV ONNXRUNTIME_NODE_INSTALL=skip
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

# ---------- build ----------
FROM deps AS builder
ENV NEXT_OUTPUT=standalone
COPY . .
RUN npx prisma generate && npm run build

# ---------- alat: data contoh dan simulator timbangan ----------
FROM deps AS tools
COPY . .
RUN npx prisma generate
CMD ["npm", "run", "sim"]

# ---------- CLI Prisma untuk "migrate deploy" saat kontainer menyala ----------
FROM base AS migrator
ARG PRISMA_VERSION=6.19.3
WORKDIR /opt/migrate
RUN npm init -y >/dev/null \
 && npm install --no-audit --no-fund --omit=dev prisma@${PRISMA_VERSION}

# ---------- runtime ----------
FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN groupadd --system --gid 1001 neraca \
 && useradd --system --uid 1001 --gid neraca neraca \
 && mkdir -p /data/photos \
 && chown neraca:neraca /data/photos

COPY --from=builder --chown=neraca:neraca /app/.next/standalone ./
COPY --from=builder --chown=neraca:neraca /app/.next/static ./.next/static
# Paket native dimuat saat jalan; disalin utuh agar berkas .so tidak terlewat oleh pelacakan standalone.
COPY --from=builder --chown=neraca:neraca /app/node_modules/onnxruntime-node ./node_modules/onnxruntime-node
COPY --from=builder --chown=neraca:neraca /app/node_modules/onnxruntime-common ./node_modules/onnxruntime-common
COPY --from=builder --chown=neraca:neraca /app/node_modules/sharp ./node_modules/sharp
COPY --from=builder --chown=neraca:neraca /app/node_modules/@img ./node_modules/@img
# Prisma: klien hasil generate untuk aplikasi, CLI terpisah untuk migrasi.
COPY --from=builder --chown=neraca:neraca /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder --chown=neraca:neraca /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=migrator /opt/migrate/node_modules /opt/migrate/node_modules
COPY --from=builder --chown=neraca:neraca /app/prisma ./prisma
# Model lokal untuk foto sampel (boleh kosong; aplikasi tetap jalan dan petugas menghitung sendiri).
COPY --from=builder --chown=neraca:neraca /app/models ./models

USER neraca
EXPOSE 3000
CMD ["sh", "-c", "node /opt/migrate/node_modules/prisma/build/index.js migrate deploy --schema prisma/schema.prisma && node server.js"]
