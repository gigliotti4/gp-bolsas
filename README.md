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
| `npx tsx --env-file-if-exists=.env.local scripts/importar-articulos-ipn.ts <archivo> [--aplicar]` | importa artículos y categorías exportados de iPN (ver abajo) |
| `npx tsx --env-file-if-exists=.env.local scripts/importar-ventas-ipn.ts <archivo.xlsx> [--aplicar]` | importa un mes del historial de ventas de iPN (ver abajo) |
| `npx tsx --env-file-if-exists=.env.local scripts/crear-usuarios-vendedores.ts [--aplicar] [--sin-archivo]` | crea un usuario (rol vendedor) por cada vendedor activo sin cuenta, con email provisorio `nombre.apellido@<dominio del admin>`; las contraseñas quedan en `.data/usuarios-vendedores.txt` |

## Usuarios y permisos

Cada usuario tiene un rol (administrador, vendedor, operario) que trae permisos por defecto: el vendedor ve y edita
presupuestos, clientes y el catalogo; el operario solo usa la tablet de su sector. En **Usuarios**, el administrador
ajusta los permisos de cada uno (desplegable "Permisos" en la fila): por ejemplo, que un vendedor vea solo sus propios
presupuestos y los clientes que tiene asignados, que vea las ordenes de trabajo sin editarlas, o que registre facturas
y remitos. El administrador siempre tiene todos los permisos. Un usuario sin ningun permiso ve la pantalla "Sin acceso".

## Produccion por sectores (tablets)

Cada OT pasa a produccion con el boton "Pasar a produccion" del detalle: se crean las etapas que correspondan
(extrusion, impresion si tiene colores, confeccion si no es "Sin Confeccion"), en ese orden. Cada sector tiene una
tablet con un usuario compartido (rol `operario` + sector) que entra directo a `/produccion` y ve su cola: inicia,
pausa, termina (cargando producido y merma), deja observaciones y avisa problemas. El admin ve el avance en la OT y
en el listado. Los usuarios operario se crean en /usuarios, o con el seed poniendo `SEED_OPERARIO_PASSWORD` en el
`.env` (crea `extrusion@`, `impresion@` y `confeccion@` con el dominio del admin).

## Muestra de la bolsa en la OT

En el detalle de cada orden de trabajo se puede subir una foto o boceto de la bolsa con el logo del cliente, tal como tiene que quedar (JPG o PNG, hasta 4 MB; una por OT, subir otra la reemplaza). La imagen se ve en la tablet del sector ("Asi tiene que quedar la bolsa") y se imprime en el PDF de la OT. Se guarda en la base (`ot_imagenes`), asi que no hace falta configurar almacenamiento aparte en Vercel.

## Facturacion y remitos (mientras siga iPN)

La factura y el remito los sigue emitiendo iPN. En gp-bolsas:

- **Presupuesto aceptado**: la seccion "Facturacion" arma el borrador (factura A o B segun la condicion de IVA del
  cliente, neto = lo que falta facturar, IVA 21 %) y el admin registra el comprobante que emitio iPN (punto de venta,
  numero, fecha, neto, CAE). Admite anticipos parciales y notas de credito; el presupuesto muestra "Falta facturar $X"
  hasta que queda completo. El inicio cuenta los aceptados sin facturar.
- **OT**: la seccion "Remitos / entregas" registra cada remito (numero, fecha, cantidad, kg, bultos, transporte). Puede
  haber varios por OT (entregas parciales); el listado de OT muestra lo entregado.

### Etapa 2: emitir la factura desde gp-bolsas (al dar de baja iPN)

Las tablas ya estan preparadas (`comprobantes.origen = "arca"`, `cae`, `cae_vence`). Para emitir por web service hace falta:

1. El CUIT de GP Bolsas y su condicion (Responsable Inscripto) en `EMPRESA` (`src/lib/pdf/condiciones.ts`).
2. Un certificado digital: generar clave y CSR con OpenSSL, subir el CSR en ARCA ("Administrador de Certificados
   Digitales") y asociar el certificado al servicio `wsfe` en "Administrador de Relaciones". Primero en homologacion
   (`wsaahomo`/`wswhomo`), despues en produccion.
3. Un punto de venta electronico de tipo "web services" dado de alta en ARCA.
4. Variables de entorno `ARCA_CUIT`, `ARCA_CERT`, `ARCA_KEY` (contenido PEM) y `ARCA_ENTORNO=homologacion|produccion`.
5. En el codigo: un modulo `src/lib/arca.ts` (WSAA para el ticket de acceso y WSFEv1 `FECompUltimoAutorizado` +
   `FECAESolicitar` con neto, IVA, total y condicion IVA del receptor), una action "Emitir en ARCA" que reemplace la
   carga manual y guarde `numero`, `cae`, `cae_vence`, `origen = "arca"`, y un PDF de factura con el QR de ARCA.

## Notas de venta

La nota de venta (el pedido confirmado, "NOTA DE VENTA N° 0001-00000534") se emite desde el presupuesto con el boton
**Nota de venta**, en lugar de hacerla en iPN. Precarga un renglon por item (codigo interno, descripcion armada con
medida, material, impresion y confeccion, cantidad y precio sin IVA a centavos); se puede ajustar cantidad y precio
(p. ej. redondear 7,63 a 8), sacar renglones o agregar uno suelto. Condicion de venta: la del cliente importado de iPN
o, si no, "Cuenta corriente" / "Contado" segun el presupuesto. Al emitirla:

- toma el numero siguiente del punto de venta 0001, empezando en el **534** (la ultima de iPN fue la 0001-00000533,
  `PRIMER_NUMERO_NOTA_VENTA` en `src/lib/nota-venta.ts`). Mientras se sigan haciendo notas en iPN en paralelo, los
  numeros se pisan: conviene dejar de emitirlas alla el mismo dia;
- si el presupuesto no estaba aceptado, pasa a aceptado (queda en la bitacora con el numero de la nota);
- el PDF (`/notas-venta/[id]/pdf`) sigue el formato de iPN: cliente, condiciones, vendedor, renglones, total e importe
  en letras.

Una nota no se borra: se **anula** y el numero queda usado. El listado esta en **Notas de venta**; quien no tiene
"ver todos los presupuestos" ve solo las de sus presupuestos. No es un comprobante fiscal: la factura sigue saliendo
de iPN.

## Importar artículos y categorías de iPN

En iPN: Inventario > Artículos, elegir la **Lista** de precios ("Clientes"), Buscar sin filtros, "Exportación de
artículos" > "Exportar todos los artículos" (+ "Incluir atributos") > Generar y aceptar. iPN crea una tarea programada:
el archivo (un `.zip` con el `.xlsx`) se baja desde Configuración > Tareas programadas > Otros > la tarea > "Descargar
archivo" (también llega por mail a la casilla del usuario de iPN). iPN exporta **una lista de precios por vez**: repetir
con "Ferva - Dema" y "Proveedores" (cada una trae artículos propios: la segunda, insumos como tubos de cartón) e
importar los tres archivos; lo que un archivo no trae
(la otra lista, el ID) no se pisa. Con el `.xlsx` (o `.csv`):

```bash
npx tsx --env-file-if-exists=.env.local scripts/importar-articulos-ipn.ts articulos.xlsx            # muestra el resumen, no guarda
npx tsx --env-file-if-exists=.env.local scripts/importar-articulos-ipn.ts articulos.xlsx --aplicar  # guarda (upsert por codigo)
npx tsx --env-file-if-exists=.env.local --env-file-if-exists=.env.production.local scripts/importar-articulos-ipn.ts articulos.xlsx --aplicar   # contra Neon
```

Reconoce las columnas por nombre (Código, Articulo / Detalle o Descripción, Categoría, Marca, Clientes, Ferva - Dema,
Proveedores, ID), aunque haya filas de título antes de los encabezados; el resto (Familia, Descripción fiscal, % IVA, medidas, fechas)
queda en `atributos`. Después de importar artículos, volver a correr las ventas para vincular sus renglones. El prefijo numerico del codigo (`123-Cliente-02`) se vincula con `clientes.codigo` o `clientes.id_externo`.
Se puede volver a correr con una exportacion nueva. Con PGlite, detener `next dev` antes. Los artículos se ven en
/articulos y se pueden elegir en el editor de presupuesto (precargan descripcion y codigo interno).

## Importar el historial de ventas de iPN

En iPN: Reportes > Ventas > "Detalle de ventas realizadas", elegir un mes (iPN no deja mas de 31 dias), "Buscar",
"Exportar Excel" > "Exportación directa" > **"Encabezados - Detalles - Valores"**. Un archivo por mes:

```bash
npx tsx --env-file-if-exists=.env.local scripts/importar-ventas-ipn.ts ventas-2026-11.xlsx            # muestra el resumen, no guarda
npx tsx --env-file-if-exists=.env.local scripts/importar-ventas-ipn.ts ventas-2026-11.xlsx --aplicar  # guarda
npx tsx --env-file-if-exists=.env.local --env-file-if-exists=.env.production.local scripts/importar-ventas-ipn.ts ventas-2026-11.xlsx --aplicar   # contra Neon
```

Guarda cada comprobante (facturas, remitos, notas de credito y debito, con CAE, comprobante asociado y nota de venta)
en `ventas_ipn` y sus renglones (articulo, costo, cantidad, precio) en `ventas_ipn_items`. Es un archivo de consulta:
no mueve saldos ni comisiones. Upsert por "ID operación" e "ID de fila", asi un mes se puede volver a importar. El
cliente se vincula por `clientes.id_externo` (o por CUIT) y el renglon por codigo de articulo: si los articulos se
importan despues, volver a correr las ventas para completar el vinculo. El resumen muestra el neto por cuenta A
(facturas y notas con letra) y B (remitos y notas internas) para compararlo con el mismo reporte de iPN filtrado por
cuenta; esa asignacion de cuentas es inferida y falta confirmarla con el dueno.

El historial se ve en **Ventas (iPN)** (quien tenga el permiso de facturacion): busqueda por cliente, CUIT, numero,
vendedor o articulo, filtros por tipo, cuenta y meses, totales del filtro y el detalle de cada comprobante con sus
renglones y costos. La ficha de cada cliente muestra sus ultimas compras con un enlace a todas.

## Asistente del sitio (Gepé)

Chat de gpbolsas.com.ar hecho con Claude Managed Agents (beta de Anthropic, modelo Claude Haiku 5.5): Anthropic corre el agente y este servidor contesta sus dos herramientas, `cotizar` (el motor del cotizador web) y `dejar_pedido` (la bandeja "Pedidos web"; el visitante confirma un resumen antes de que se guarde). Las charlas quedan en `/presupuestos/web/charlas`.

Definicion versionada en `anthropic/` (se aplica con el CLI `ant`, que guarda los ids en `claude-lock.json`):

```bash
docker compose exec -T app npx tsx scripts/generar-agente-asistente.ts   # despues de tocar src/lib/asistente-web.ts
ant apply --dry-run anthropic/agents/asistente-web.md anthropic/environments/asistente-web.yaml
ant apply anthropic/agents/asistente-web.md anthropic/environments/asistente-web.yaml   # crea o actualiza (pide confirmar)
```

En el servidor, en `/srv/gp-bolsas/.env`: `ANTHROPIC_API_KEY` (clave del mismo workspace de la Console donde se hizo `ant apply`), `ASISTENTE_AGENTE_ID` y `ASISTENTE_ENTORNO_ID` (de `claude-lock.json`) y `ASISTENTE_WEB_ACTIVO=1`; despues `volver.sh "$(cat version)"` para que la app tome las variables. `ASISTENTE_WEB_ACTIVO=0` lo apaga (el chat avisa que no esta disponible y ofrece WhatsApp). Cada charla tiene un tope de gasto de USD 0,20 que corta Anthropic, 30 mensajes y limites por IP; conviene ademas un limite de gasto mensual en la Console. En el sitio: `PUBLIC_ASISTENTE_API` y `PUBLIC_ASISTENTE_ACTIVO=true` en `.env.production`.

Probarlo sin el sitio (base local, credencial de `ant auth login`):

```bash
docker compose exec -T -e ASISTENTE_WEB_ACTIVO=1 -e ASISTENTE_AGENTE_ID=agent_... -e ASISTENTE_ENTORNO_ID=env_... \
  -e ANTHROPIC_AUTH_TOKEN="$(ant auth print-credentials --access-token)" \
  app npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/probar-asistente.ts "Hola" "Bolsas camiseta 40x50 con logo, 5000"
```

## Notificaciones al celular

Las manda la app con dos claves propias (VAPID) que se generan una sola vez y viven solo en `/srv/gp-bolsas/.env`. Sin ellas, el boton "Activar notificaciones" no aparece. El `compose.yaml` del servidor tiene que ser el que las pasa a la app (`servidor/compose.yaml`). En el servidor:

```bash
bash activar-notificaciones.sh   # servidor/activar-notificaciones.sh: genera las claves si faltan y reinicia la app
```

No cambiar las claves despues: cada celular tendria que activar las notificaciones de nuevo.
