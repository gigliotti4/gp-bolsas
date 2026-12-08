# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Sistema interno de GP Bolsas (fábrica de bolsas plásticas, Argentina): clientes, vendedores, presupuestos (cotizador), órdenes de trabajo y PDFs. Reemplaza una planilla Excel; muchos comentarios citan la celda de origen (`Calculo!AQ`, `E73`). El código, los comentarios y la UI están en español rioplatense; mantener ese idioma y el estilo sin tildes en identificadores.

Leer también `AGENTS.md`: esta versión de Next.js (16.x) difiere de la que conocés; la documentación está en `node_modules/next/dist/docs/`.

## Comandos

```bash
npm run dev                # next dev (PGlite en ./.data/pglite si no hay DATABASE_URL)
npm run build && npm start # producción
npm run lint               # eslint (config next core-web-vitals + typescript)
npx tsc --noEmit           # tipado (no hay script npm)
npm test                   # vitest run, todos los tests
npx vitest run src/lib/cuit.test.ts         # un archivo
npx vitest run -t "entiende formato"        # un test por nombre
npm run db:generate        # drizzle-kit: nueva migración desde src/db/schema.ts -> drizzle/
npm run db:migrate         # aplica migraciones (dev / PGlite)
npm run db:seed            # admin inicial + parámetros de costo (requiere SEED_ADMIN_* en .env.local)
npm run db:migrate:prod    # ídem contra Neon (DATABASE_URL_UNPOOLED de .env.production.local)
npm run db:copiar-a-pg     # copia única PGlite -> Neon (ver README "Produccion")
```

Vitest usa `pool: "vmThreads"` a propósito: con forks/threads falla en Windows. Los tests son unitarios y no tocan la base (`src/**/*.test.ts`).

## Entornos y base de datos

- `src/db/client.ts`: con `DATABASE_URL` usa `pg`; sin ella, PGlite embebido en `./.data/pglite`. `src/db/index.ts` exporta `db` como proxy perezoso y lo guarda en `globalThis` para que `next build` y el HMR no abran PGlite varias veces.
- **PGlite admite un solo proceso.** Si hay un `next dev`/`next start` corriendo sobre `.data/pglite`, cualquier script (`db:migrate`, `db:seed`, imports) puede corromper la base: detener el servidor antes. Con Postgres real no hace falta.
- Producción: la app en **Vercel** y la base en **Neon** (Postgres administrado). `DATABASE_URL` (pooled, host `-pooler`) la usa la app; `DATABASE_URL_UNPOOLED` (directa) la usan `migrate.ts`, la copia inicial y `scripts/backup-pg.ps1`. En esta PC esas dos variables viven en `.env.production.local` (las leen los scripts `:prod`), no en `.env.local`, para que dev siga en PGlite. Cada push a `main` despliega; las migraciones se corren a mano antes con `npm run db:migrate:prod`.
- Cambios de esquema: editar `src/db/schema.ts`, `npm run db:generate`, revisar el SQL en `drizzle/`, `npm run db:migrate`. Las migraciones `0000`–`0003` ya están aplicadas en producción.

## Arquitectura

**Capas**
- `src/app/<entidad>/`: página (`page.tsx`), server actions (`actions.ts`, `"use server"`), y componentes cliente del formulario/editor. Las páginas de lista leen Drizzle directamente dentro de un `<Suspense>` (la config tiene `cacheComponents: true`, así que todo acceso a `cookies()`/`searchParams`/base va dentro de Suspense).
- `src/lib/`: lógica pura y consultas reutilizables. Los módulos con `import "server-only"` tocan la base o la sesión (`presupuestos.ts`, `ordenes.ts`, `parametros.ts`, `dolar.ts`, `auth.ts`). Los que no lo importan (`pricing/`, `ot/`, `presupuesto-input.ts`, `session-token.ts`, `dolar-fuentes.ts`, `clientes-campos.ts`) se comparten con el navegador y son los que tienen tests.
- `src/lib/pdf/`: documentos `@react-pdf/renderer` (presupuesto, OT, etiqueta de transporte, cartel de pallet) servidos por route handlers `.../pdf/route.ts`. Un route handler no pasa por la página: verifica la sesión por su cuenta (`respuesta.ts`).
- `src/components/AppShell.tsx`: layout con menú lateral; el rol decide qué entradas se ven (`soloAdmin`).

**Auth**: cookie `gp_session` con JWT HS256 (`session-token.ts`, sin dependencias de Next ni base). `src/proxy.ts` solo redirige a `/login` si el token no es válido; la verificación real (usuario existe, activo, rol) la hace `getUsuarioActual()`/`requerirAdmin()` en `src/lib/auth.ts` en cada página y acción, deduplicada por request con `cache()`. Roles: `admin` (dueño, todo) y `vendedor` (presupuestos y clientes).

**Motor de cotización** (`src/lib/pricing/`): calcula "por 1000 metros de film" y reparte por unidad o kg, replicando la hoja Calculo del Excel. `tarifas.ts` define `ParametrosUsd` (lo que carga el dueño en /parametros, en USD con recargo) y `tarifasDesdeUsd()` los pasa a pesos con el dólar del día. `engine.ts` lanza `PricingError` con mensaje para el usuario cuando falta una tarifa.

**Parámetros versionados**: cada guardado en /parametros inserta una fila nueva en `parametros_costo`; la vigente es la última (`parametrosVigentes()`). Cada presupuesto guarda `parametrosId` y `dolar` con los que se cotizó, y cada item guarda `entrada` y `resultado` en jsonb, así un presupuesto viejo se reproduce tal cual. El servidor **siempre recalcula** al guardar (`presupuesto-input.ts`); el cliente solo usa el mismo módulo para el precio en vivo.

**Dólar** (`dolar.ts` + `dolar-fuentes.ts`): modo `bna` (scrapea la página del BNA, respaldo dolarapi.com, cachea 5 min en `cotizaciones_dolar`, marca `desactualizado` pasadas 24 h) o `manual`. `contextoCotizacion()` en `parametros.ts` junta parámetros + dólar + tarifas resueltas: es el punto de entrada para cotizar.

**Órdenes de trabajo** (`src/lib/ot/`): `input.ts` (schema Zod y `OtDatos`), `calculo.ts` (fórmulas de la hoja OT Produccion, `OtCalculo`, se congela en jsonb al guardar), `opciones.ts` (listas desplegables y coeficientes), `desde-presupuesto.ts` (precarga una OT desde un item de presupuesto aceptado), `numero.ts`.

**Numeración**: presupuestos `AAAA-NNNN`, OT `AAAA-MM-NNN` (reinicia por mes, en zona horaria de la fábrica, `ZONA_HORARIA` en `ot/formato.ts`). Las actions calculan el siguiente número y reintentan hasta 3 veces si salta el índice único (`esViolacionUnica` en `src/lib/db-errores.ts`, válido para pg y PGlite). Seguir ese patrón para cualquier correlativo nuevo.

**Clientes**: `src/lib/clientes-campos.ts` es la única fuente de los campos editables; de ahí salen el formulario, la validación y la fila a guardar. Agregar un campo = una entrada ahí + columna en `schema.ts` + migración. Muchas columnas vienen del listado del sistema anterior (`id_externo`, saldos, etc.) y solo se muestran.

**UI**: acciones de fila o de ítem con `BotonIcono` (`src/components/BotonIcono.tsx`: solo icono de lucide-react, `title` + `aria-label` obligatorios), nunca texto "Editar/Quitar". Los botones principales llevan icono y texto. Tema claro/oscuro por `data-theme` en `<html>` (script inline en `layout.tsx` + `SelectorTema`); usar solo los tokens de `globals.css` (`bg-surface`, `bg-tint`, `border-line`, `text-strong`, `text-brand`, `text-danger`, `.aviso-error`, `.aviso-atencion`), no colores fijos de Tailwind.

**Formularios**: server actions con `useActionState`; los editores complejos (presupuesto, OT) serializan el estado como JSON en un campo `payload` y el servidor lo valida con el mismo schema Zod que usa el navegador. Tras guardar: `revalidatePath` de la lista y el detalle, y `redirect`.
