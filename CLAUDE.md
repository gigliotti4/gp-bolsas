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
npx tsx --env-file-if-exists=.env.local scripts/importar-articulos-ipn.ts <xlsx|csv> [--aplicar]   # catálogo de iPN (ver README)
npx tsx --env-file-if-exists=.env.local scripts/importar-ventas-ipn.ts <xlsx> [--aplicar]           # un mes del historial de ventas de iPN (ver README)
npx tsx --env-file-if-exists=.env.local scripts/crear-usuarios-vendedores.ts [--aplicar]           # usuario de login por cada vendedor sin cuenta (contraseñas en .data/usuarios-vendedores.txt)
```

Vitest usa `pool: "vmThreads"` a propósito: con forks/threads falla en Windows. Los tests son unitarios y no tocan la base (`src/**/*.test.ts`).

## Entornos y base de datos

- `src/db/client.ts`: con `DATABASE_URL` usa `pg`; sin ella, PGlite embebido en `./.data/pglite`. `src/db/index.ts` exporta `db` como proxy perezoso y lo guarda en `globalThis` para que `next build` y el HMR no abran PGlite varias veces.
- **`npm start` (`next start`) usa Neon, no PGlite**: en modo producción Next carga `.env.production.local`, que tiene `DATABASE_URL`. Para ver datos de `.data/pglite` en el navegador, usar `next dev` (p. ej. `npx next dev -p 3001`).
- **PGlite admite un solo proceso.** Si hay un `next dev`/`next start` corriendo sobre `.data/pglite`, cualquier script (`db:migrate`, `db:seed`, imports) puede corromper la base: detener el servidor antes. Con Postgres real no hace falta.
- Producción: la app en **Vercel** y la base en **Neon** (Postgres administrado). `DATABASE_URL` (pooled, host `-pooler`) la usa la app; `DATABASE_URL_UNPOOLED` (directa) la usan `migrate.ts`, la copia inicial y `scripts/backup-pg.ps1`. En esta PC esas dos variables viven en `.env.production.local` (las leen los scripts `:prod`), no en `.env.local`, para que dev siga en PGlite. Cada push a `main` despliega; las migraciones se corren a mano antes con `npm run db:migrate:prod`.
- Cambios de esquema: editar `src/db/schema.ts`, `npm run db:generate -- --name <nombre>`, revisar el SQL en `drizzle/`, `npm run db:migrate`. Las migraciones `0000`–`0011` están aplicadas en Neon (producción, datos copiados desde la PC el 2026-12-09; la `0010_ventas_ipn` y la `0011_precio_proveedores` se aplicaron ese mismo día, con el historial de ventas nov-2024 a nov-2026 y los 1.324 artículos de las tres listas de iPN importados) y en `.data/pglite` (la copia local, con los mismos datos; respaldos en `.data/pglite-respaldo-2026120*`). La de prueba `.data/pglite-mvp` llega hasta la `0009`. La `0012_notas_venta` está aplicada en Neon (2026-12-09) pero todavía no en `.data/pglite`.
- Para probar sin tocar la base local: `PGLITE_DIR=./.data/pglite-mvp` delante de `db:migrate`, `db:seed`, `next dev -p 3001` y los scripts. Antes de migrar o importar, matar el `next dev` que tenga esa carpeta abierta (el proceso hijo de node puede sobrevivir al kill de la tarea; verificar con `netstat -ano | grep :3001`).

## Arquitectura

**Capas**
- `src/app/<entidad>/`: página (`page.tsx`), server actions (`actions.ts`, `"use server"`), y componentes cliente del formulario/editor. Las páginas de lista leen Drizzle directamente dentro de un `<Suspense>` (la config tiene `cacheComponents: true`, así que todo acceso a `cookies()`/`searchParams`/base va dentro de Suspense).
- `src/lib/`: lógica pura y consultas reutilizables. Los módulos con `import "server-only"` tocan la base o la sesión (`presupuestos.ts`, `ordenes.ts`, `parametros.ts`, `dolar.ts`, `auth.ts`). Los que no lo importan (`pricing/`, `ot/`, `presupuesto-input.ts`, `session-token.ts`, `dolar-fuentes.ts`, `clientes-campos.ts`) se comparten con el navegador y son los que tienen tests.
- `src/lib/pdf/`: documentos `@react-pdf/renderer` (presupuesto, OT, etiqueta de transporte, cartel de pallet) servidos por route handlers `.../pdf/route.ts`. Un route handler no pasa por la página: verifica la sesión por su cuenta (`respuesta.ts`).
- `src/components/AppShell.tsx`: layout con menú lateral; cada entrada pide un permiso (Usuarios es solo del admin).

**Auth y permisos**: cookie `gp_session` con JWT HS256 (`session-token.ts`, sin dependencias de Next ni base). `src/proxy.ts` solo redirige a `/login` si el token no es válido; la verificación real (usuario existe, activo, permisos) la hace `getUsuarioActual()` en `src/lib/auth.ts` en cada página y acción, deduplicada por request con `cache()`. Los permisos son por usuario (`src/lib/permisos.ts`, puro con tests): `PERMISOS` (presupuestos.ver/todos/editar, clientes.ver/todos/editar/vendedor, articulos.ver, ordenes.ver/editar, facturacion, ventas, produccion.tablet, vendedores, parametros), cada rol trae defaults (`PERMISOS_POR_ROL`, iguales al comportamiento histórico) y el admin los ajusta en /usuarios (`usuarios.permisos` jsonb, null = los del rol; el admin siempre tiene todos). `UsuarioSesion.permisos` trae los efectivos; páginas y acciones usan `requerirPermiso(...alguno)` (redirige a `inicioDe(usuario)`: oficina, `/produccion` o `/sin-acceso`) y `tienePermiso` para mostrar u ocultar controles; `requerirAdmin()` queda solo para /usuarios. Sin `presupuestos.todos` el usuario ve y toca solo los presupuestos que creó (`presupuestos.vendedorId`); sin `clientes.todos`, solo los clientes de su vendedor vinculado (`usuarios.vendedorId` → `clientes.vendedorId`); sin `clientes.vendedor` el vendedor asignado del cliente no se cambia (`guardarCliente` lo ignora y el alta lo asigna al vendedor del usuario). Roles: `admin`, `vendedor` y `operario` (tablet de un sector, `usuarios.sector`; quien además tiene `ordenes.editar` supervisa: elige sector, fuerza acciones y reabre). Los vendedores importados con los clientes reciben su cuenta con `scripts/crear-usuarios-vendedores.ts`. Los route handlers usan `rechazarSiNoPermiso` / `usuarioConPermiso` (`src/lib/pdf/respuesta.ts`); el botón de cabecera del AppShell se gatea con `AccionConPermiso`.

**Motor de cotización** (`src/lib/pricing/`): calcula "por 1000 metros de film" y reparte por unidad o kg, replicando la hoja Calculo del Excel. `tarifas.ts` define `ParametrosUsd` (lo que carga el dueño en /parametros, en USD con recargo) y `tarifasDesdeUsd()` los pasa a pesos con el dólar del día. `engine.ts` lanza `PricingError` con mensaje para el usuario cuando falta una tarifa.

**Parámetros versionados**: cada guardado en /parametros inserta una fila nueva en `parametros_costo`; la vigente es la última (`parametrosVigentes()`). Cada presupuesto guarda `parametrosId` y `dolar` con los que se cotizó, y cada item guarda `entrada` y `resultado` en jsonb, así un presupuesto viejo se reproduce tal cual. El servidor **siempre recalcula** al guardar (`presupuesto-input.ts`); el cliente solo usa el mismo módulo para el precio en vivo.

**Dólar** (`dolar.ts` + `dolar-fuentes.ts`): modo `bna` (scrapea la página del BNA, respaldo dolarapi.com, cachea 5 min en `cotizaciones_dolar`, marca `desactualizado` pasadas 24 h) o `manual`. `contextoCotizacion()` en `parametros.ts` junta parámetros + dólar + tarifas resueltas: es el punto de entrada para cotizar.

**Órdenes de trabajo** (`src/lib/ot/`): `input.ts` (schema Zod y `OtDatos`), `calculo.ts` (fórmulas de la hoja OT Produccion, `OtCalculo`, se congela en jsonb al guardar), `opciones.ts` (listas desplegables y coeficientes), `desde-presupuesto.ts` (precarga una OT desde un item de presupuesto aceptado), `numero.ts`.

**Producción por sectores** (`src/lib/ot/etapas.ts`, puro con tests; `src/lib/produccion.ts`, server-only): al "Pasar a producción" la OT pasa a `en_produccion` y se insertan sus etapas en `ot_etapas` (`sectoresRequeridos`: extrusión siempre, impresión si `colores > 0`, confección si no es "Sin Confeccion"). Secuencia fija: una etapa se habilita cuando terminaron las anteriores (`estaHabilitada`). `aplicarAccion` (iniciar/pausar/reanudar/terminar/reabrir) acumula `minutosTrabajados` y exige el cierre (producido, unidad, merma) al terminar; la OT pasa a `terminada` sola (`estadoOtDerivado`). Las actions de `src/app/produccion/actions.ts` actualizan con `where estado = previo` (optimista) y revalidan `/produccion` y `/ordenes`. La tablet (`src/app/produccion/`) no usa AppShell: layout propio, `AutoRefresh` cada 60 s, botones `.btn-xl`. Editar una OT en producción solo agrega o quita etapas **pendientes** (`diferenciaEtapas`).

**Seguimiento del presupuesto** (`src/lib/presupuesto-estados.ts`): transiciones validadas (`transicionesPermitidas`), `estadoEn` con la fecha del último cambio y bitácora en `presupuesto_eventos` (cambios de estado y notas).

**Facturación y remitos** (`src/lib/facturacion.ts`, puro con tests; `src/lib/comprobantes.ts`, server-only): iPN sigue emitiendo; acá se registra. `comprobantes` (FA/FB/NCA/NCB, punto de venta + número únicos, neto/IVA/total recalculados en el servidor, `cae`, `origen`) cuelga del presupuesto aceptado; `borradorFactura` precarga tipo según `condicionIva` del cliente y el saldo (`saldoAFacturar`, las notas de crédito restan). `remitos` cuelga de la OT (número tal cual lo dio iPN, cantidad/kg/bultos). Solo admin. Etapa 2 (emitir por WSFEv1) documentada en el README.

**Notas de venta** (`src/lib/nota-venta.ts`, puro con tests; `src/lib/notas-venta.ts`, server-only; `src/app/notas-venta/`): reemplazan la nota de venta de iPN. Se emiten desde el presupuesto (`/presupuestos/[id]/nota-venta`, permiso `presupuestos.editar` y alcance del presupuesto) en borrador, enviado o aceptado; si no estaba aceptado pasa a aceptado con evento en la bitácora. `notas_venta` (punto de venta 1 + número únicos, correlativo desde `PRIMER_NUMERO_NOTA_VENTA` = 534 para seguir a iPN, con el reintento de `esViolacionUnica`) y `notas_venta_items` (código, descripción, cantidad, unidad, precio y subtotal congelados; `presupuesto_item_id` con `set null`). Importes a centavos (`subtotalRenglon`, `totalNotaVenta`) e `importeEnLetras` como iPN. No se borran: estado `anulada`. PDF en `/notas-venta/[id]/pdf` (`NotaVentaPdf`). `numeroDeTextoNv` lee números a la argentina ("18.333" = 18333).

**Artículos de iPN** (`src/lib/articulos-ipn.ts`, puro con tests; `src/db/leer-xlsx.ts`, lector mínimo de .xlsx sin dependencias; `scripts/importar-articulos-ipn.ts`): catálogo importado por upsert en `articulos`/`categorias`; el cliente se vincula por el prefijo numérico del código. `/articulos` lista y busca; el editor de presupuesto ofrece un `datalist` que precarga descripción y `codigoInterno`. `leer-xlsx.ts` acepta etiquetas con prefijo de namespace (`<x:row>`), como las del export de ventas.

**Historial de ventas de iPN** (`src/lib/ventas-ipn.ts`, puro con tests; `scripts/importar-ventas-ipn.ts`): importa el export "Detalle de ventas realizadas" (Encabezados - Detalles - Valores, un mes por archivo) a `ventas_ipn` (comprobante, upsert por `id_operacion`) y `ventas_ipn_items` (renglón con costo, upsert por `id_fila`). Archivo de consulta: no mueve saldos, comisiones ni `comprobantes`. Cliente por `clientes.id_externo` o CUIT; artículo por código. Pantallas `/ventas` (filtros en vivo con `BuscadorVentas`: texto, tipo, cuenta, meses y `?cliente=ID`; totales en SQL, páginas de 100) y `/ventas/[id]` (renglones con costo), más la sección "Ventas en iPN" en la ficha del cliente; consultas en `src/lib/ventas-ipn-datos.ts` (server-only); permiso `ventas` (separado de `facturacion`: quien carga facturas no ve el historial). `cuentaDeTipo` (RE/NC/ND internas = cuenta B, el resto A) es inferida del relevamiento y falta confirmarla.

**Muestra de la bolsa en la OT** (`src/lib/imagen-ot.ts`, puro con tests; `src/lib/imagenes-ot.ts`, server-only): una imagen JPG/PNG por OT (tabla `ot_imagenes`, contenido en base64 porque Vercel no tiene disco), subida por server action desde el detalle de la OT (`PanelImagen`), servida por `/ordenes/[id]/imagen` (admin y operario), visible en la tarea de la tablet y en el PDF de la OT (sección "Muestra", altura fija para que la hoja siga entrando en una A4). El tope de subida está en `IMAGEN_MAX_BYTES` y `experimental.serverActions.bodySizeLimit` en `next.config.ts` debe superarlo.

**Numeración**: presupuestos `AAAA-NNNN`, OT `AAAA-MM-NNN` (reinicia por mes, en zona horaria de la fábrica, `ZONA_HORARIA` en `ot/formato.ts`). Las actions calculan el siguiente número y reintentan hasta 3 veces si salta el índice único (`esViolacionUnica` en `src/lib/db-errores.ts`, válido para pg y PGlite). Seguir ese patrón para cualquier correlativo nuevo.

**Comisiones** (`src/lib/comisiones.ts`, puro con tests; `src/lib/comisiones-datos.ts`, server-only): la regla es por canal de venta (`CANALES_VENTA`: propio, gpbolsas, instagram, web), no por vendedor, y distingue primera compra del cliente de las siguientes. Tabla `comisiones_canal` (una fila por canal, fracciones; las que faltan valen 0), editable en /vendedores; el canal se carga en la ficha del cliente (`clientes.canal`). `comisionDelPresupuesto` calcula el importe de un presupuesto aceptado (primera compra = sin otro aceptado anterior y sin `fechaUltimaVenta` importada) y se muestra al admin en el detalle. Todavía no hay liquidación ni reporte.

**Clientes**: `src/lib/clientes-campos.ts` es la única fuente de los campos editables; de ahí salen el formulario, la validación y la fila a guardar. Agregar un campo = una entrada ahí + columna en `schema.ts` + migración. Muchas columnas vienen del listado del sistema anterior (`id_externo`, saldos, etc.) y solo se muestran.

**UI**: acciones de fila o de ítem con `BotonIcono` (`src/components/BotonIcono.tsx`: solo icono de lucide-react, `title` + `aria-label` obligatorios), nunca texto "Editar/Quitar". Los botones principales llevan icono y texto. Tema claro/oscuro por `data-theme` en `<html>` (script inline en `layout.tsx` + `SelectorTema`); usar solo los tokens de `globals.css` (`bg-surface`, `bg-tint`, `border-line`, `text-strong`, `text-brand`, `text-danger`, `.aviso-error`, `.aviso-atencion`), no colores fijos de Tailwind.

**Formularios**: server actions con `useActionState`; los editores complejos (presupuesto, OT) serializan el estado como JSON en un campo `payload` y el servidor lo valida con el mismo schema Zod que usa el navegador. Tras guardar: `revalidatePath` de la lista y el detalle, y `redirect`.
