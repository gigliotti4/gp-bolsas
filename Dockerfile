# syntax=docker/dockerfile:1
#
# Imagen del sistema para el servidor propio (VPS). La usa servidor/compose.yaml:
#   - "migrar": aplica las migraciones de drizzle/ y termina (corre en cada despliegue);
#   - "app": el sistema (salida autonoma de Next, server.js), sin herramientas de desarrollo.
# En desarrollo se sigue usando compose.yaml de la raiz (next dev con el codigo montado).

FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
COPY . .
RUN SALIDA_AUTONOMA=1 npm run build

# Migraciones: el mismo src/db/migrate.ts que en desarrollo (necesita tsx y el codigo).
FROM deps AS migrar
COPY . .
CMD ["npx", "tsx", "src/db/migrate.ts"]

FROM base AS app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
