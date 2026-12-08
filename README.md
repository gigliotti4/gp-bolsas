# gp-bolsas

Sistema de gestion: clientes, vendedores, presupuestos y ordenes de trabajo.
Next.js 16 + React 19, Drizzle ORM sobre PostgreSQL, Tailwind 4, Vitest.

## Desarrollo

```bash
npm install
cp .env.example .env.local   # completar SESSION_SECRET y SEED_ADMIN_*
npm run db:migrate           # crea las tablas en PGlite (./.data/pglite)
npm run db:seed              # usuario admin y parametros iniciales
npm run dev                  # http://localhost:3000
npm test
```

Sin `DATABASE_URL` la app usa PGlite (Postgres embebido en `./.data/pglite`), que no requiere instalar nada. Limite: un solo proceso a la vez; no sirve para produccion.

## Produccion (Vercel + Neon)

La app corre en Vercel y la base es Postgres administrado en Neon. No hay servidor propio.

### Instalacion, una sola vez

1. **Neon**: crear un proyecto (region `aws-us-east-1` o la mas cercana). Copiar las dos cadenas de conexion
   del panel: la *pooled* (host con `-pooler`) y la directa. Cambiar `sslmode=require` por `sslmode=verify-full`.
2. **Vercel**: importar el repo de GitHub como proyecto Next.js. En *Settings > Environment Variables* cargar:
   - `DATABASE_URL` = cadena pooled de Neon
   - `DATABASE_URL_UNPOOLED` = cadena directa de Neon
   - `SESSION_SECRET` = 32+ caracteres aleatorios (el mismo que en `.env.local` si se quiere conservar las sesiones)
3. En esta PC, crear `.env.production.local` con las mismas `DATABASE_URL` y `DATABASE_URL_UNPOOLED`
   (sirve para migrar, copiar datos y hacer backups contra produccion).
4. Para que `pg_dump`/`psql` (libpq en Windows) puedan verificar el certificado de Neon con `sslmode=verify-full`,
   guardar la CA raiz de Let's Encrypt en `%APPDATA%\postgresql\root.crt`:
   ```powershell
   New-Item -ItemType Directory -Force "$env:APPDATA\postgresql" | Out-Null
   Invoke-WebRequest https://letsencrypt.org/certs/isrgrootx1.pem -OutFile "$env:APPDATA\postgresql\root.crt"
   ```
   (El driver `pg` de Node no lo necesita: usa las CA que trae Node.)

### Pasar los datos de PGlite a Neon (migracion unica)

```bash
npm run db:migrate:prod     # crea las tablas en Neon
npm run db:copiar-a-pg      # copia los datos de ./.data/pglite
```
El script imprime el conteo por tabla en origen y destino y falla si difieren.
Si el destino ya tiene datos y hay que rehacer la copia: `npm run db:copiar-a-pg -- --forzar` (vacia las tablas destino primero).
Luego hacer push a `main`: Vercel construye y publica solo.

### Operacion

- Cada push a `main` despliega. Las migraciones **no** se corren en el build: antes del push que las necesite,
  ejecutar `npm run db:migrate:prod` desde esta PC (va por la conexion directa).
- Backup: `scripts/backup-pg.ps1` hace `pg_dump` de Neon a `C:\Backups\gp-bolsas\gp_bolsas_<fecha>.dump`
  (requiere PostgreSQL 18 instalado en la PC por sus herramientas) y borra los de mas de 30 dias.
  Programarlo a diario:
  ```powershell
  schtasks /Create /SC DAILY /ST 21:00 /TN "Backup gp-bolsas" /TR "powershell -NoProfile -ExecutionPolicy Bypass -File C:\Users\Lucas\gp-bolsas\scripts\backup-pg.ps1"
  ```
  Neon ademas permite restaurar a cualquier punto de las ultimas 6 horas (plan gratuito) o 7 dias (plan Launch).
- Restaurar un backup: `pg_restore -c -d "<DATABASE_URL_UNPOOLED>" C:\Backups\gp-bolsas\gp_bolsas_<fecha>.dump`

## Scripts

| Script | Que hace |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm test` | Vitest |
| `npm run db:generate` | genera una migracion a partir de `src/db/schema.ts` |
| `npm run db:migrate` / `db:migrate:prod` | aplica migraciones (PGlite / Neon) |
| `npm run db:seed` / `db:seed:prod` | admin inicial y parametros de costo |
| `npm run db:copiar-a-pg` | copia PGlite -> Neon (una vez) |
