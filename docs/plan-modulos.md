# Plan de módulos y pruebas

Estado al 2026-12-11. El sistema está desplegado (Vercel + Neon) pero la fábrica todavía no lo usa: hoy trabaja con la planilla Excel (cotización y OT), iPN (notas de venta, facturas, remitos) y Asana (seguimiento de la producción y stock). El objetivo es probar módulo por módulo, corregir y recién después reemplazar cada herramienta.

## Cómo probamos

**Pedidos testigo.** No se prueba con datos inventados: se toman pedidos reales recientes, que ya pasaron por el Excel, iPN y Asana, y se rehacen en el sistema. El resultado se compara con lo que pasó de verdad (precio cotizado, kg de la OT, nota de venta, recorrido por sectores). Cada pedido ejercita un camino distinto:

| Pedido | Qué tiene | Qué prueba |
|---|---|---|
| 11-051 FALCO | Bolsa A/D natural 40x50/60, imp 1c/1c, conf fondo + riñón, NV 01-512 | Camino completo: extrusión → impresión → confección |
| 12-007 VICKY | Bobina tubo blanco B/D 25/70, sin impresión ni confección | Camino más corto: solo extrusión, "pesar y enfundar" |
| 12-017 a 12-020 Ferva | Cuatro OT de un mismo pedido, OC 52189, bobinas tubo imp 3c/1c | Varias OT por pedido, orden de compra del cliente, cliente con stock propio |
| 11-065 niveladores | Conf fondo a 4 pistas; "me faltaron 6000 bolsas" | Entrega parcial y diferencia entre pedido y producido |
| 12-032 EXTENDER | P/P 25x12,5/40, imp 3c/1c, percha + pega inviolable + solapa | Material P/P y confección con varios agregados |
| 10-063 OESTE VAPO | Impresión hecha por un tercero (Sarratea) | Trabajo tercerizado en un sector intermedio |

**Dónde.** En un entorno de pruebas separado de producción, para poder borrar y repetir sin miedo (ver Decisiones, punto 1).

**Quién.** Cada módulo lo prueba quien lo va a usar: el dueño cotiza, los vendedores cargan clientes y presupuestos, administración emite notas de venta, el encargado de planta usa la tablet. Nosotros preparamos el caso y anotamos lo que encuentran.

**Cuándo está aprobado.** Un módulo pasa cuando los pedidos testigo dan el mismo resultado que el Excel, iPN o Asana (o la diferencia está explicada y aceptada) y quien lo usa puede hacerlo sin ayuda.

**Fallas.** Todas van a la tabla del final, con el módulo, el paso exacto y qué se esperaba. Se corrigen por tanda al terminar cada módulo, no de a una en el medio de la prueba.

## Mapa de módulos

| # | Módulo | Reemplaza a | Pantallas | Depende de |
|---|---|---|---|---|
| 0 | Usuarios y permisos | (nuevo) | `/login`, `/usuarios` | — |
| 1 | Parámetros y dólar | Hoja de tarifas del Excel | `/parametros` | 0 |
| 2 | Clientes | Listado del sistema anterior | `/clientes` | 0 |
| 3 | Vendedores y comisiones | (nuevo) | `/vendedores` | 2 |
| 4 | Artículos | Catálogo de iPN | `/articulos` | 2 |
| 5 | Presupuestos (cotizador y seguimiento) | Hoja Calculo del Excel | `/presupuestos` | 1, 2, 4 |
| 6 | Notas de venta | Nota de venta de iPN | `/presupuestos/[id]/nota-venta`, `/notas-venta` | 5 |
| 7 | Órdenes de trabajo | Hoja OT Producción del Excel + tarea en Asana | `/ordenes` (PDF, muestra, etiqueta, cartel) | 5 |
| 8 | Producción por sectores | Proyectos Extrusión / Impresión / Confección de Asana | `/produccion` (tablet) | 7 |
| 9 | Facturación y remitos | Registro manual de lo emitido en iPN | detalle de presupuesto y OT | 5, 7 |
| 10 | Ventas de iPN (consulta) | Reportes de iPN | `/ventas` | 2, 4 |
| 11 | Inicio / tablero | Mirar Asana | `/` | todos |

## Orden de prueba

Se sigue el recorrido de un pedido: no tiene sentido probar la OT si el presupuesto que la genera está mal.

### Fase 0 · Preparación

- [ ] Elegir el entorno de pruebas y copiar ahí los datos actuales.
- [ ] Emails reales de los vendedores en lugar de los `@gpbolsas.local` provisorios.
- [ ] Dueño: cargar parámetros de costo vigentes y porcentajes de comisión por canal.
- [ ] Juntar de cada pedido testigo: la cotización del Excel, la NV y factura de iPN, y la tarea de Asana (PDF de la OT y comentarios de lo producido).
- [ ] Confirmar quién hace qué en la fábrica (ver Decisiones, punto 3).

### Fase 1 · Datos base (módulos 0 a 4)

**0 · Usuarios y permisos**
- [ ] Entra cada rol (admin, vendedor, operario) y ve solo lo suyo.
- [ ] Un vendedor sin `clientes.todos` no ve clientes de otro vendedor.
- [ ] Un operario cae directo en la tablet de su sector.

**1 · Parámetros y dólar**
- [ ] El dólar del BNA se actualiza; el modo manual funciona y se nota cuando está desactualizado.
- [ ] Guardar parámetros nuevos no cambia el precio de un presupuesto ya guardado.

**2 · Clientes**
- [ ] Buscar por razón social, CUIT y código de los clientes de los pedidos testigo.
- [ ] Alta de un cliente nuevo (pantalla completa y el modal rápido desde el presupuesto).
- [ ] Condición de IVA, transporte y canal correctos en los clientes testigo.

**3 · Vendedores y comisiones**
- [ ] Cada cliente testigo tiene vendedor y canal.
- [ ] Un presupuesto aceptado muestra la comisión correcta, primera compra y siguientes.

**4 · Artículos**
- [ ] Los códigos internos de los testigos (596-FALCO-01, 635-GLASSHIELO, E02-39-068…) existen y están vinculados a su cliente.
- [ ] El buscador del presupuesto los encuentra mientras se escribe.

### Fase 2 · Comercial (módulos 5 y 6)

**5 · Presupuestos**
- [ ] Cotizar cada pedido testigo y comparar el precio con el Excel, renglón por renglón. **Es la prueba más importante**: si el cotizador no coincide, no se avanza.
- [ ] Sugerencia de código interno para un diseño nuevo (NNN-Apodo-NN).
- [ ] Duplicar ítem, agregar debajo, PDF para el cliente.
- [ ] Estados borrador → enviado → aceptado/rechazado y notas en la bitácora.
- [ ] Un vendedor ve y edita solo sus presupuestos.

**6 · Notas de venta**
- [ ] Emitir la NV de un testigo y compararla con la de iPN: emisor, cliente, renglones, total, importe en letras.
- [ ] El número sigue el correlativo de iPN.
- [ ] Anular una NV (no se borra).

### Fase 3 · Producción (módulos 7 y 8)

**7 · Órdenes de trabajo**
- [ ] Generar la OT desde el ítem aceptado y comparar kg, bobinas y tiempos con el PDF de la OT que está adjunto en Asana.
- [ ] Subir el boceto (como el de FALCO) y verlo en el PDF y en la tablet.
- [ ] Ferva: cuatro OT del mismo pedido con la OC del cliente.
- [ ] PDF de la OT, etiqueta de transporte y cartel de pallet.

**8 · Producción por sectores**
- [ ] VICKY genera solo la etapa de extrusión; FALCO, las tres.
- [ ] Un sector no puede empezar hasta que termine el anterior.
- [ ] Iniciar, pausar, reanudar y terminar con cantidad, unidad y merma (comparar con los comentarios de Asana: "34126 bolsas, 263 kg, 34 paquetes").
- [ ] "Hay un problema" llega a la oficina.
- [ ] OESTE VAPO: cómo se registra la impresión hecha por un tercero.
- [ ] Prueba en la tablet real, en la planta, con el encargado.

### Fase 4 · Administración (módulos 9 a 11)

**9 · Facturación y remitos**
- [ ] Registrar la factura de iPN de un testigo; el saldo a facturar baja.
- [ ] niveladores: dos remitos parciales contra la misma OT.

**10 · Ventas de iPN**
- [ ] Los testigos aparecen en `/ventas` y en la ficha del cliente con los mismos importes que iPN.

**11 · Inicio**
- [ ] Muestra los presupuestos por responder, las OT en producción y los aceptados sin facturar, y coincide con la realidad.

## Faltantes detectados (no construidos)

Surgieron de comparar con Asana. No bloquean las pruebas, pero hay que decidir si entran antes de arrancar a usar el sistema.

1. **Estados después de producción.** Asana sigue la OT hasta "Facturado y avisado al cliente", "Transporte" y "Finalizado". En el sistema la OT termina en "Terminada".
2. **Material encargado.** Quién pidió el material para la OT (hoy en la descripción de Asana).
3. **Fecha de ejecución.** Cuándo se programa la OT, aparte de la fecha de entrega.
4. **Más de una imagen por OT.** En Asana a veces pegan dos o tres bocetos; el sistema guarda una.
5. **Sectores tercerizados.** Impresión en Sarratea, extrusión de terceros: hoy solo se contempla la extrusión.
6. **Stock y racks.** El proyecto STOCK DE LA FÁBRICA y los RACK A–D de Asana no tienen equivalente.
7. **Puente con Asana.** Crear la tarea desde el sistema mientras convivan.
8. **Liquidación de comisiones.** El cálculo existe; falta el reporte o la liquidación.
9. **Quién hizo cada etapa.** La etapa guarda cuándo se inició, pausó y terminó, pero no qué operario lo hizo. Hay dos personas por sector; en Asana cada comentario queda firmado.

## Decisiones pendientes

1. **Entorno de pruebas: rama `pruebas` en Neon** (decidido el 2026-12-11). Es una copia de producción que se puede tirar y rehacer. La app de pruebas es un deploy de *Preview* de Vercel desde la rama git `pruebas`, con `DATABASE_URL` de Preview apuntando a la rama de Neon. Las conexiones van en `.env.pruebas.local`. Los usuarios se cargan con `scripts/sincronizar-usuarios.ts` y la lista `.data/usuarios-fabrica.json`. Un usuario por persona, para registrar quién hace cada cosa.
2. **Qué faltantes entran antes de usar el sistema** y cuáles después.
3. **Roles reales en la fábrica** (definido el 2026-12-11):

   | Persona | Hace | Cuenta en el sistema | Permisos |
   |---|---|---|---|
   | Mauro Ugarteche | Dueño: parámetros de costo, comisiones, aprueba | Vendedor (existe) → **pasar a admin** | Todos |
   | Delfina Gelpi | Cotiza, nota de venta, OT, carga facturas | Vendedor (existe) | Rol vendedor + **agregar** `ordenes.ver`, `ordenes.editar`, `facturacion` |
   | Natacha Meert ("Natu", "NATTU" en Asana) | Cotiza, nota de venta, OT, carga facturas | Vendedor (existe) | Ídem Delfina |
   | Dalila Paradiso ("Dali") | Crea OT, mueve los sectores en Asana | **Crear** | `ordenes.ver`, `ordenes.editar`, `produccion.tablet` (supervisa la tablet) |
   | Naty Godoy | Ya no trabaja | Vendedor (existe) | **Desactivar** la cuenta; reasignar sus clientes |
   | Marino Zetta, Walter (apellido?) | Extrusión | **Crear** | Operario, sector extrusión |
   | Nicolás Flores, Gastón Acosta | Impresión | **Crear** | Operario, sector impresión |
   | Ariel Longueira, Stéfano Venturini | Confección | **Crear** | Operario, sector confección |
4. **Cómo se reemplaza cada herramienta.** Propuesta: primero el Excel (cotizador y OT), después Asana para producción, por último iPN para la NV. La factura electrónica queda en iPN hasta la etapa 2.

## Preguntas para el cliente

Respondidas el 2026-12-14 (ítem del presupuesto):

- La medida se escribe ancho × largo / micrones ("25x50/60mic").
- El riñón va con la confección: "Conf Fondo + Riñón".
- La bobina se vende por kilo o por unidad (la unidad es la bobina, según sus metros).
- Los metros por bobina, por ahora, se anotan ("15x500Mts/60mic").
- Impresión: hasta 6 colores y 2 caras (presupuesto y OT).

- Color "Color": se escribe el nombre del color (campo propio desde el 2026-12-14).
- Los pedidos testigo no tienen cotización en el Excel; se cotizaron con el sistema (presupuestos 2026-0004 a 2026-0009 en `pruebas`).

Pendientes (actualizadas el 2026-12-14):

**Cálculo de la OT**

1. **Tiempo de confección con varias bolsas por vuelta.** De las 40 OT de 2026 con 2 o 3 bolsas por vuelta, en 11 el Excel multiplica el tiempo por esa cantidad (Seller 141, Extender 161, Tecnodyc, Lulu, Sanogas, Central Óptica) y en 26 no (02-060, 03-015, 09-011, 11-042). Hoy el sistema siempre multiplica (falla 3). ¿Cuál es la regla?
2. **Pista doble.** De 46 OT con pista doble, el Excel divide el tiempo por 2 en unas y no en otras, sobre todo en las abiertas al medio (07-045, 09-045, 12-003). ¿La pista doble siempre divide el tiempo?
3. **Colores de film.** En 2026 hubo film amarillo, rosa, rojo, celeste, azul, verde y pastel. Hoy se elige "Color" y se escribe el nombre. ¿Alcanza o quieren una lista fija de colores o pigmentos ("RosaF1761")?
4. **Tratado "0 caras".** ¿Significa sin tratado? Hoy queda sin definir.

**Cotizador**

5. **Condición y margen habituales.** Con margen 15 % y 30 días, lo facturado en iPN da el 94 % de lo cotizado (mediana), casi la diferencia entre "30 días" y "Contado". ¿Cotizan normalmente al contado, o con otro margen? Para dejar ese valor por defecto.
6. **Arranque.** Es la única terminación del Excel que falta (perforación, pega, solapa, ultrasonido y refilado ya están). ¿Se usa? ¿Cuánto se cobra?

**Clientes**

7. **Códigos que no coinciden.** En 26 OT el COD. INT y el código entre paréntesis difieren ("Gassman (138)" es Sanitarios Gaona; el COD. INT dice 061-Gassmann). ¿Cuál vale?
8. **Clientes que no están.** 70 OT son de clientes que no están en la base (Ferva con códigos E02-…, Tonietti 009, nuevos 620 a 636). ¿Están en iPN? Pedir el listado actualizado.

**Usuarios y planta**

9. **Usuarios.** Apellido y email de Walter (extrusión); email de Ariel Longueira (confección); a quién pasan los clientes de Naty Godoy.
10. **Tablet.** ¿Cada operario entra con su usuario o la tablet es compartida y eligen quién trabaja? (faltante 9).

**Administración**

11. **Comisiones.** Porcentaje por canal (propio, gpbolsas, instagram, web), primera compra y siguientes; si se liquidan por mes y sobre lo facturado o lo cobrado.
12. **Cuenta A/B.** ¿RE, NC y ND internos van a la cuenta B y el resto a la A? (deducido del historial de iPN).

**Arranque del sistema**

13. **Qué entra antes y en qué orden.** Cuáles de los faltantes 1 a 7 entran antes de arrancar (estados después de producción, material encargado, fecha de ejecución, más de un boceto, tercerizados, stock y racks, puente con Asana); el orden de reemplazo (propuesta: Excel, Asana, NV de iPN); quién prueba con nosotros y cuándo se prueba la tablet en planta.
**Tiempo de confección**

14. **Cómo se calcula el tiempo de confección.** En 114 de las 738 OT de 2026 no coincide con el sistema. El Excel usa bolsas ÷ unidades por minuto en la mayoría, metros ÷ 15 en 19 (01-004, 01-005) y en unas 74 valores fijos repetidos entre OT distintas (269 min en 02-049, 03-021, 03-047; 227 min en 02-032, 02-033, 05-016). ¿Cuál es la cuenta? ¿Cambia por máquina, confección o largo? ¿Se corrige a mano?
**Costos y datos para cerrar la carga**

15. **Tarifas de confección.** En el Excel y en /parametros están en $0 salvo Man-01 ($750) y Man-02 ($900): la confección no suma costo al presupuesto. ¿Cuánto cuesta cada una cada 1000 bolsas?
16. **Clientes que no encontramos.** Los 12 creados al cargar las OT en `pruebas` (nota "Creado al cargar las OT 2026"): Ecommers, Sebastián 063 (Ghiplast), Emprendedoras, 3 Aguilas, Gerd-Plast, Enirsa, "Almohadas", GP Bolsas, Nicolás Dobro 623, Nicolás 632, Javier 634, Matías 636. ¿Existen en iPN y con qué código?
17. **Ventas a nombre de otro cliente.** Ferva (056) → Fundiciones San Justo (042); Mayre (116) → Matías Julián San Cristóbal (436); Gastón (594) → Lo de Carlitos (595); Cristian (351) → Los Especialistas en Filtros (627). En `pruebas` las OT quedaron con el cliente de la venta.
18. **Bolsas de más.** Ludo Empanadas, diciembre: 5.086 entregadas contra 4.667 de la OT 11-045 y 2.905 contra 2.667 de la 12-008 (+9 %). ¿Se fabrica de más a propósito, cuánto y cómo se decide?

### Revisión de las OT de 2026 (2026-12-14)

Se leyeron los 738 PDF de `Downloads/gpbolsas/2026` (enero a diciembre; 657 con la plantilla nueva y 81 con la vieja "Orden de Producción") y se recalcularon con el sistema. Scripts y planilla en `.data/ot2026/` (fuera de git): `extraer.py` y `leer.py` sacan los campos, `comparar.ts` arma cada OT con el schema y la calcula, `revision-ot-2026.csv` es la planilla para revisar.

- Coinciden: montaje en las 736, kilos en 717 de 736, bobinas en 735 de 738 (el Excel muestra el total redondeado), tiempo de extrusión en 656 de 673.
- Bolsas distintas en 134: en 109 el largo de confección se cargó a mano y no es cilindro ÷ posturas (01-004: cilindro 30, largo 25). Ver falla 7.
- Errores del Excel que el sistema no repite: "Lámina" escrita con tilde no divide por 2 y duplica los kilos (15 OT de Sigas, 881 kg en vez de 440,5); "B/D Rec" Rec Tuti da 0 kg (04-022, 04-023); sin "Caras" la impresión da 0 min (22 OT); el tiempo total pasa de 24 h y vuelve a cero (01-012 muestra 2:55 en vez de 26:55); 16 OT con `#¡DIV/0!`.
- 24 bobinas sin confección quedaron con "Lateral" o "Fondo" de la plantilla y sin largo; al cargarlas van como "Sin Confeccion".
- Cotizador contra lo facturado en iPN (`cotizar.ts`, mismo código de artículo que el COD. INT, 582 OT con venta): con los valores por defecto del editor (margen 15 %, 30 días) y las ventas desde junio (333), lo facturado es el 94 % de lo cotizado (mediana); 61 % cae a ±10 % y 84 % a ±20 %. Ese 6 % es la distancia entre "30 días" y "Contado" (1,34 contra 1,28). Enero a marzo dan 63 % a 70 % por el dólar de entonces. Pedidos testigo: Ferva 99 %, Extender 98 %, Niveladores 89 %, FALCO 79 %; Oeste Vapor solo tiene venta de 2025 y VICKY ninguna. Quedaron como presupuestos 2026-0004 a 2026-0009 en `pruebas`, con el precio de iPN en las notas.
- El cotizador no tenía "abierto al medio" (dos bolsas por ancho) ni dividía los kg de la lámina (falla 9, resuelta).
- Presupuesto → OT (`ot-desde-testigo.ts`): las 6 OT salen válidas y con los mismos kg y bolsas que las reales. No pasan metros por bobina, cilindro ni posturas (el presupuesto no los tiene); el color y los metros, ver falla 10.
- Clientes: 668 de 738 se cruzan por código con la base; en 26 el código del COD. INT y el del paréntesis no coinciden ("Gassman (138)" es Sanitarios Gaona; el COD. INT dice 061-Gassmann) y 70 no están (Ferva con códigos E02-…, Tonietti 009, clientes nuevos 620 a 636).

## Registro de fallas

| # | Fecha | Módulo | Pedido / paso | Qué pasó | Qué se esperaba | Estado |
|---|---|---|---|---|---|---|
| 1 | 2026-12-11 | 5 · Presupuestos | Cargar un ítem | El ítem no distingue bolsa de bobina y el largo es obligatorio siempre | Elegir primero la categoría (bolsa o bobina); cada una pide sus campos y la bobina no obliga a poner el largo | Resuelto en `pruebas` (2026-12-14): categoría, tipo, color, riñón, metros por bobina y descripción armada (`src/lib/descripcion-item.ts`) |
| 2 | 2026-12-14 | 7 · OT | 12-030 Tidar (sin impresión) | El tiempo de impresión sumaba 44 min aunque no hubiera colores | 00:00:00, como el Excel | Resuelto en `pruebas` (test "OT reales del Excel") |
| 3 | 2026-12-14 | 7 · OT | 12-032 Extender (2 posturas) | Confección 4:00 h; el Excel da 8:00 h porque multiplica por las posturas | 8:00 h, como el Excel | Resuelto en `pruebas`: la fábrica confirmó que se multiplica por las posturas |
| 4 | 2026-12-14 | 7 · OT | 12-033 y 12-032 | La OT no guarda el nombre de cada color (azul, celeste; blanco, naranja, negro). El Excel tiene 4 casilleros y ahora se imprime hasta 6 | Un nombre por color, hasta 6, en el editor, el PDF y la tablet | Resuelto en `pruebas`: un nombre por color (hasta 6) en el editor, el detalle, el PDF y la tablet |
| 5 | 2026-12-14 | 5 · Presupuestos | 12-032 Extender | La confección real combina varias cosas: "Lateral + Percha + Pega Inviolable + Solapa", con refilado y ultrasonido. El ítem admite una confección y el riñón | Elegir confección + perforación (riñón, percha, círculo) + pega + ultrasonido/solapa, y que pase a la OT | Resuelto en `pruebas`: perforación (riñón, percha, círculo), pega, solapa, ultrasonido y refilado; suman su tarifa y pasan a la OT (la solapa, a observaciones) |
| 6 | 2026-12-14 | 7 · OT | 12-030 Tidar | La bolsa sin imprimir tiene cilindro 0 y largo 15 en el Excel; el sistema pide el cilindro para sacar el largo | Cargar el largo aunque no haya cilindro (bolsa sin impresión) | Resuelto en `pruebas`: largo en Confección cuando no hay cilindro; la OT desde un presupuesto sin impresión lo carga ahí |
| 7 | 2026-12-14 | 7 · OT | 109 OT de 2026 (01-004, 01-058, 02-005…) | Con cilindro, el sistema toma largo = cilindro ÷ posturas y no deja cambiarlo; en el Excel se pisa a mano con el largo real de la bolsa | Poder cargar el largo aunque haya cilindro (si se carga, manda para bolsas y confección) | Resuelto en `pruebas`: el largo cargado manda; vacío, sale del cilindro ÷ bolsas por vuelta. Con el largo del PDF, las OT con bolsas distintas bajan de 134 a 42 (el PDF muestra el largo redondeado) |
| 8 | 2026-12-14 | 7 · OT | OT de 2026 | Faltan opciones en las listas: fuelles de 2, 4, 6, 8, 10, 18 y 20 cm; colores de film; Camiseta, Fondo Sin Soldar, abierto Extrusora, máquina 3, tratado 0 | Que la OT acepte lo que se usó en el año | Resuelto en `pruebas`: fuelles de 2 a 20, color "Color" con su nombre (detalle, PDF y tablet), Camiseta, Fondo Sin Soldar, abierto Extrusora y máquina 3. "0 caras" de tratado queda como sin definir |
| 9 | 2026-12-14 | 5 · Presupuestos | Sigas (lámina 54/70), 09-045 (abierta al medio) | El cotizador cobraba la lámina con el peso de un tubo del mismo ancho y no tenía "abierta al medio" (dos bolsas por ancho) | Cargar el ancho del film, como en la OT, y que el cálculo lo resuelva | Resuelto en `pruebas`: la lámina pesa la mitad y "Abierta al medio" duplica las bolsas cada 1000 m; pasa a la OT como abierto Medio con la mitad de metros |
| 10 | 2026-12-14 | 7 · OT | Presupuestos 2026-0004 a 2026-0009 | La OT creada desde un presupuesto no traía el color del film (cristal, natural) y los metros salían con decimales al vender por kg | Color y metros enteros | Resuelto en `pruebas`: sin master, A/D es natural y el resto cristal; "Color" pasa como Color; metros redondeados; Camiseta y Fondo S/Soldar pasan como su confección |
