import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { OtCalculo } from "@/lib/ot/calculo";
import type { OtDatos } from "@/lib/ot/input";
import { colorFilmTexto, formatearMinutos, medidaTexto, tintasTexto } from "@/lib/ot/formato";
import { bobinasPrevistas } from "@/lib/ot/bobinas";
import { EMPRESA } from "./condiciones";

/**
 * Orden de trabajo, version "Excel + tablet" (diciembre 2026): el orden del
 * Excel nuevo de la planta (bloques numerados con nota, "Ejecuto", fecha y
 * terminado si/no) y, en cada sector en produccion, un QR que abre su tarea en
 * la tablet para cargar lo producido y el scrap. Sin planillas para llenar a
 * mano: eso lo registra la tablet.
 */

export type SectorPdf = "extrusion" | "impresion" | "confeccion";

/** Datos que necesita el PDF de la OT; sin dependencias de la base ni de Next. */
export type OrdenTrabajoPdfData = {
  numero: string;
  fecha: Date;
  fechaEntrega: string;
  cliente: string;
  oc: string | null;
  trabajo: string;
  codigoInterno: string | null;
  creadoPor: string;
  datos: OtDatos;
  calculo: OtCalculo;
  /** Logo en PNG. */
  logo: Buffer;
  /** Foto o boceto de la bolsa con el logo del cliente, si se cargo. */
  muestra: { data: Buffer; format: "jpg" | "png" } | null;
  /** QR (PNG) de la tarea de cada sector en la tablet; solo los que tienen etapa (OT en produccion). */
  qr: Partial<Record<SectorPdf, Buffer>>;
  /** Maquina asignada a cada etapa en produccion (manda sobre la que dice la planilla). */
  maquinas: Partial<Record<SectorPdf, string>>;
  /** Bobinas ya cargadas en la tablet: la planilla las trae completas. */
  bobinas: { numero: number; metros: number; kg: number; impresa: boolean; usada: boolean }[];
};

const VERDE = "#077A0A";
const GRIS = "#4E4E4E";
const TINTA = "#1F1F1F";
const LINEA = "#B9CDB9";
const TINTE = "#F1F7F1";
const ROJO = "#C1121F";
const PUNTOS = "………";

const s = StyleSheet.create({
  pagina: { padding: 20, paddingBottom: 48, fontSize: 7.5, color: GRIS, fontFamily: "Helvetica" },
  cabecera: { flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 2, borderBottomColor: VERDE, paddingBottom: 5 },
  logo: { width: 110, height: 45, objectFit: "contain" },
  titulo: { fontSize: 16, fontFamily: "Helvetica-Bold", color: VERDE },
  numero: { fontSize: 13, fontFamily: "Helvetica-Bold", color: TINTA, marginTop: 2 },
  fechas: { width: 170, borderWidth: 1, borderColor: GRIS },
  fechasFila: { flexDirection: "row" },
  fechaCelda: { flex: 1, padding: 3 },
  etiqueta: { fontSize: 6, textTransform: "uppercase", color: GRIS },
  fechaValor: { fontSize: 9, fontFamily: "Helvetica-Bold", color: TINTA },
  urgente: { backgroundColor: ROJO, color: "#FFFFFF", fontFamily: "Helvetica-Bold", fontSize: 10, textAlign: "center", padding: 3 },
  normal: { borderTopWidth: 1, borderTopColor: LINEA, padding: 3, fontSize: 7.5 },
  bloque: { flexDirection: "row", borderWidth: 1, borderColor: GRIS, marginTop: 6 },
  numBloque: { width: 20, backgroundColor: VERDE, color: "#FFFFFF", fontFamily: "Helvetica-Bold", fontSize: 13, textAlign: "center", paddingTop: 4 },
  cuerpo: { flex: 1, padding: 4 },
  tituloBloque: { flexDirection: "row", justifyContent: "space-between", marginBottom: 2 },
  tituloTexto: { fontFamily: "Helvetica-Bold", color: VERDE, fontSize: 9 },
  maquina: { fontFamily: "Helvetica-Bold", color: TINTA, fontSize: 8.5 },
  pares: { flexDirection: "row", flexWrap: "wrap" },
  par: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 1.3, paddingRight: 8, borderBottomWidth: 0.5, borderBottomColor: "#DDDDDD", borderBottomStyle: "dotted" },
  parValor: { fontFamily: "Helvetica-Bold", color: TINTA, textAlign: "right" },
  tiempo: { flexDirection: "row", justifyContent: "space-between", backgroundColor: TINTE, paddingVertical: 2, paddingHorizontal: 4, marginTop: 3, fontFamily: "Helvetica-Bold", color: TINTA },
  carga: { flexDirection: "row", gap: 8, marginTop: 4 },
  cargaCelda: { flex: 1, borderBottomWidth: 0.8, borderBottomColor: GRIS, paddingTop: 9, fontSize: 6.5 },
  nota: { borderWidth: 0.8, borderColor: LINEA, minHeight: 16, padding: 2, marginTop: 4, fontSize: 7 },
  firma: { width: 92, borderLeftWidth: 1, borderLeftColor: GRIS, padding: 4, justifyContent: "space-between", gap: 4 },
  linea: { borderBottomWidth: 0.8, borderBottomColor: GRIS, height: 13 },
  check: { width: 7, height: 7, borderWidth: 0.8, borderColor: TINTA, marginRight: 2 },
  checkFila: { flexDirection: "row", alignItems: "center", gap: 2 },
  qr: { width: 52, height: 52, alignSelf: "center" },
  qrTexto: { fontSize: 5.5, textAlign: "center", marginTop: 2 },
  checks: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 3 },
  etapas: { flexDirection: "row", borderWidth: 1, borderColor: GRIS, marginTop: 6 },
  etapa: { flex: 1, padding: 3, borderRightWidth: 0.5, borderRightColor: LINEA },
  etapaFirma: { borderTopWidth: 0.5, borderTopColor: LINEA, marginTop: 9, paddingTop: 1, fontSize: 5.5, color: "#888888" },
  muestra: { width: 150, height: 92, objectFit: "contain" },
  pie: { position: "absolute", bottom: 16, left: 20, right: 20, borderTopWidth: 1, borderTopColor: VERDE, paddingTop: 3, fontSize: 6.5, textAlign: "center" },
});

const n0 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
const n2 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const fmtFecha = (d: Date) =>
  new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeZone: "America/Argentina/Buenos_Aires" }).format(d);
const fechaCorta = (iso: string) => iso.split("-").reverse().join("/");
/** Valor sin definir: puntos para completar a mano, como el Excel. */
const o = (v: string | number | null | undefined, sufijo = "") =>
  v === null || v === undefined || v === "" ? PUNTOS : `${v}${sufijo}`;
const siNo = (b: boolean) => (b ? "Sí" : "—");
const conCodigo = (base: string, codigo: string | undefined) => (codigo ? `${base} · cód. ${codigo}` : base);

function Par({ k, v, w = "33.3%" }: { k: string; v: string; w?: string }) {
  return (
    <View style={[s.par, { width: w }]}>
      <Text>{k}</Text>
      <Text style={s.parValor}>{v}</Text>
    </View>
  );
}

function Check({ texto, marcado = false }: { texto: string; marcado?: boolean }) {
  return (
    <View style={s.checkFila}>
      <View style={[s.check, marcado ? { backgroundColor: TINTA } : {}]} />
      <Text>{texto}</Text>
    </View>
  );
}

/** Columna derecha de cada bloque: quien lo hizo, cuando, si termino y el QR de la tablet. */
function Firma({ qr }: { qr?: Buffer }) {
  return (
    <View style={s.firma}>
      <View>
        <Text>Ejecutó</Text>
        <View style={s.linea} />
      </View>
      <View>
        <Text>Fecha</Text>
        <View style={s.linea} />
      </View>
      <View>
        <Text style={{ marginBottom: 2 }}>Terminado</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Check texto="Sí" />
          <Check texto="No" />
        </View>
      </View>
      {qr && (
        <View>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- el Image de react-pdf no tiene alt */}
          <Image src={{ data: qr, format: "png" }} style={s.qr} />
          <Text style={s.qrTexto}>Cargar en la tablet</Text>
        </View>
      )}
    </View>
  );
}

function Bloque({
  n,
  titulo,
  maquina,
  etiquetaMaquina = "Máquina",
  qr,
  children,
}: {
  n: number;
  titulo: string;
  maquina?: string;
  etiquetaMaquina?: string;
  qr?: Buffer;
  children: React.ReactNode;
}) {
  return (
    <View style={s.bloque} wrap={false}>
      <Text style={s.numBloque}>{n}</Text>
      <View style={s.cuerpo}>
        <View style={s.tituloBloque}>
          <Text style={s.tituloTexto}>{titulo}</Text>
          {maquina !== undefined && (
            <Text style={s.maquina}>
              {etiquetaMaquina}: {maquina}
            </Text>
          )}
        </View>
        {children}
      </View>
      <Firma qr={qr} />
    </View>
  );
}

function Tiempo({ min, detalle }: { min: number; detalle?: string }) {
  return (
    <View style={s.tiempo}>
      <Text>Tiempo de producción estimado{detalle ? ` (${detalle})` : ""}</Text>
      <Text>{formatearMinutos(min)}</Text>
    </View>
  );
}

/** Lo que el operario anota (y despues carga en la tablet). */
function Carga({ hecho }: { hecho: string }) {
  return (
    <View style={s.carga}>
      {["Hs inicio", "Hs fin", hecho, "Scrap kg"].map((t) => (
        <Text key={t} style={s.cargaCelda}>
          {t}
        </Text>
      ))}
    </View>
  );
}

function Nota({ texto }: { texto?: string }) {
  return (
    <View style={s.nota}>
      <Text>
        <Text style={{ color: GRIS }}>Nota: </Text>
        <Text style={{ color: TINTA }}>{texto ?? ""}</Text>
      </Text>
    </View>
  );
}

const ETAPAS_PLANILLA = ["Logística", "Extrusión", "Impresión", "Confección", "Troquelado", "Administración", "Entrega"];

export function OrdenTrabajoPdf({ d }: { d: OrdenTrabajoPdfData }) {
  const { datos, calculo: c } = d;
  const e = datos.extrusion;
  const i = datos.impresion;
  const cf = datos.confeccion;
  const em = datos.embalaje;
  const r = datos.rendimientos;
  const urgente = datos.prioridad === "Urgente";
  const imprime = i.colores > 0;
  const confecciona = cf.tipo !== "Sin Confeccion";
  const notaGeneral = [datos.nota, datos.observaciones, datos.muestra].map((t) => t.trim()).filter(Boolean).join(" · ");
  const descripcion = [d.trabajo, datos.descripcionMaterial.trim()].filter(Boolean).join(" · ");
  let n = 1;

  return (
    <Document title={`OT ${d.numero}`} author={EMPRESA.nombre}>
      <Page size="A4" style={s.pagina}>
        <View style={s.cabecera}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- el Image de react-pdf no tiene alt */}
          <Image src={{ data: d.logo, format: "png" }} style={s.logo} />
          <View style={{ flex: 1 }}>
            <Text style={s.titulo}>ORDEN DE TRABAJO</Text>
            <Text style={s.numero}>OT N° {d.numero}</Text>
          </View>
          <View style={s.fechas}>
            <View style={s.fechasFila}>
              <View style={[s.fechaCelda, { borderRightWidth: 1, borderRightColor: LINEA }]}>
                <Text style={s.etiqueta}>Ejecución</Text>
                <Text style={s.fechaValor}>{fmtFecha(d.fecha)}</Text>
              </View>
              <View style={s.fechaCelda}>
                <Text style={s.etiqueta}>Entrega</Text>
                <Text style={s.fechaValor}>{fechaCorta(d.fechaEntrega)}</Text>
              </View>
            </View>
            {urgente ? <Text style={s.urgente}>URGENTE</Text> : <Text style={s.normal}>Prioridad: Normal</Text>}
          </View>
        </View>

        <Bloque n={n++} titulo="CLIENTE">
          <View style={s.pares}>
            <Par k="Cliente" v={d.cliente} w="66.6%" />
            <Par k="OC" v={o(d.oc)} />
            <Par k="Código interno" v={o(d.codigoInterno)} w="66.6%" />
            <Par k="Armó la OT" v={d.creadoPor} />
            <Par k="Descripción" v={descripcion} w="100%" />
          </View>
          <Nota texto={notaGeneral} />
        </Bloque>

        <Bloque n={n++} titulo="EXTRUSIÓN" maquina={d.maquinas.extrusion ?? o(e.maquina)} qr={d.qr.extrusion}>
          <View style={s.pares}>
            <Par k="Kg pedido" v={e.kgPedido ? `${n1.format(e.kgPedido)} kg` : PUNTOS} />
            <Par k="Kg a extruir" v={`${n1.format(c.kgTotal)} kg`} />
            <Par k="Total bobinas" v={c.totalBobinas > 0 ? n1.format(c.totalBobinas) : PUNTOS} />
            <Par k="Ancho film" v={`${n2.format(e.medida)} cm`} />
            <Par k="Micronaje" v={n0.format(e.micronaje)} />
            <Par k="Metros" v={n0.format(e.metros)} />
            <Par k="Material" v={conCodigo(o(e.material), e.codigoMaterial)} />
            <Par k="Kg material" v={`${n1.format(c.kgMaterial)} kg`} />
            <Par k="Color" v={o(colorFilmTexto(e))} />
            <Par k="Lineal" v={conCodigo(`${n1.format(e.pctLineal)} %`, e.codigoLineal)} />
            <Par k="Kg lineal" v={`${n1.format(c.kgLineal)} kg`} />
            <Par k="Tratado" v={o(e.tratado)} />
            <Par k="Master" v={`${n1.format(e.pctMaster)} % · ${n2.format(c.kgMaster)} kg`} />
            <Par k="Master color" v={conCodigo(o(e.masterColor), e.codigoMaster)} />
            <Par k="Grado" v={o(e.gradoMaster)} />
            <Par k="Bobina tipo" v={o(e.bobinaTipo)} />
            <Par k="Mts x bobina" v={o(e.mtsPorBobina)} />
            <Par k="Kg x bobina" v={c.kgPorBobina > 0 ? `${n2.format(c.kgPorBobina)} kg` : PUNTOS} />
          </View>
          <Tiempo min={c.tiempoExtrusionMin} detalle={`${n0.format(r.kgPorHoraExtrusion)} kg/h`} />
          <Carga hecho="Kg hechos" />
          <Nota texto={e.nota} />
        </Bloque>

        {imprime ? (
          <Bloque n={n++} titulo="IMPRESIÓN" maquina={d.maquinas.impresion ?? o(i.maquina)} qr={d.qr.impresion}>
            <View style={s.pares}>
              <Par k="Colores / caras" v={`${i.colores} / ${i.caras}`} />
              <Par k="Cilindro Ø" v={o(i.cilindro, " cm")} />
              <Par k="Bolsas x vuelta" v={i.posturas === null ? "Continuo" : String(i.posturas)} />
              <Par k="Colores" v={tintasTexto(i)} w="100%" />
              <Par k="Caras iguales" v={o(i.carasIguales)} />
              <Par k="Postura" v={o(i.postura)} />
              <Par k="T. montado" v={formatearMinutos(c.tiempoMontadoMin)} />
            </View>
            <View style={s.checks}>
              <Check texto="Taco reg." marcado={i.tacoReg} />
              <Check texto="Taco GP" marcado={i.tacoGp} />
              <Check texto="Info adic." marcado={i.infoAdic} />
              <Check texto="Ab. 1 lado" marcado={i.abierto1Lado} />
              <Check texto="Refilado" marcado={i.refilado} />
              <Check texto="Otros" marcado={i.otros} />
            </View>
            <Tiempo
              min={c.tiempoImpresionTotalMin}
              detalle={`montado ${formatearMinutos(c.tiempoMontadoMin)} + impresión ${formatearMinutos(c.tiempoImpresionMin)}`}
            />
            <Carga hecho="Mts hechos" />
            <Nota texto={i.nota} />
          </Bloque>
        ) : null}

        {confecciona ? (
          <Bloque
            n={n++}
            titulo="CONFECCIÓN"
            maquina={d.maquinas.confeccion ? `${d.maquinas.confeccion} · ${cf.tipo}` : cf.tipo}
            etiquetaMaquina={d.maquinas.confeccion ? "Máquina" : "Tipo"}
            qr={d.qr.confeccion}
          >
            <View style={s.pares}>
              <Par k="Ancho x largo" v={`${n2.format(c.ancho)} x ${c.largo === null ? PUNTOS : n2.format(c.largo)} cm`} />
              <Par k="Bolsas aprox." v={c.bolsasAprox > 0 ? n0.format(c.bolsasAprox) : PUNTOS} />
              <Par k="Velocidad" v={`${n0.format(r.unidPorMinutoConfeccion)} u/min`} />
              <Par k="Refilado" v={o(cf.refilado)} />
              <Par k="Abierto" v={o(cf.abierto)} />
              <Par k="Perforación" v={o(cf.perforacion)} />
              <Par k="Adhesivo" v={o(cf.adhesivo)} />
              <Par k="Ultrasonido" v={o(cf.ultrasonido)} />
              <Par k="Troquelado" v={o(cf.troquelado)} />
              <Par k="Troquel manual" v={o(cf.troquelManual)} />
              <Par k="Pista" v={cf.pista} />
            </View>
            <Tiempo min={c.tiempoConfeccionMin} />
            <Carga hecho="Bolsas hechas" />
            <Nota texto={cf.nota} />
          </Bloque>
        ) : null}

        <View style={s.bloque} wrap={false}>
          <Text style={s.numBloque}>{n++}</Text>
          <View style={s.cuerpo}>
            <Text style={[s.tituloTexto, { marginBottom: 2 }]}>EMBALAJE</Text>
            <View style={s.pares}>
              <Par k="Tipo" v={em.tipo === "Bob" ? "Bobina" : "Bolsa"} w="50%" />
              <Par k="Medida" v={medidaTexto(datos, c)} w="50%" />
              <Par k="Paq. individual" v={`${n0.format(r.unidPaqueteInd)} u · ${n2.format(c.kgPorPaqueteEmbalaje)} kg`} w="50%" />
              <Par k="Paq. grande" v={`${n0.format(r.unidPaqueteGde)} u · ${n2.format(c.kgPorPaqueteGde)} kg`} w="50%" />
              <Par k="Total paquetes" v={c.totalPaquetesGde > 0 ? n1.format(c.totalPaquetesGde) : PUNTOS} w="50%" />
              <Par k="Funda" v={`${o(em.funda)} · ${o(em.fundaMedida)}`} w="50%" />
              <Par k="Pallet" v={o(em.pallet)} w="50%" />
              <Par k="Para envío" v={siNo(em.envioTransporte)} w="50%" />
            </View>
          </View>
          {d.muestra && (
            <View style={{ borderLeftWidth: 1, borderLeftColor: GRIS, padding: 3 }}>
              <Text style={[s.etiqueta, { marginBottom: 2 }]}>Muestra</Text>
              {/* eslint-disable-next-line jsx-a11y/alt-text -- el Image de react-pdf no tiene alt */}
              <Image src={d.muestra} style={s.muestra} />
            </View>
          )}
        </View>

        <PlanillaBobinas d={d} />

        <View style={s.etapas} wrap={false}>
          {ETAPAS_PLANILLA.map((t) => (
            <View key={t} style={s.etapa}>
              <Check texto={t} />
              <Text style={s.etapaFirma}>fecha y firma</Text>
            </View>
          ))}
        </View>

        <View style={s.pie} fixed>
          <Text style={{ fontFamily: "Helvetica-Bold", color: VERDE, marginBottom: 2 }}>
            Tiempo estimado de trabajo completo: {formatearMinutos(c.tiempoTotalMin)}
          </Text>
          <Text>
            {EMPRESA.telefono} - {EMPRESA.direccion} · {EMPRESA.emails}
          </Text>
        </View>
      </Page>
    </Document>
  );
}

/** Columnas de la planilla de bobinas lado a lado. */
const GRUPOS_BOBINAS = 3;

/**
 * Planilla de bobinas: una fila por bobina prevista (o cargada), con metros,
 * peso y las marcas de impresion y confeccion. Lo que ya se cargo en la tablet
 * sale completo; el resto queda para anotar a mano.
 */
function PlanillaBobinas({ d }: { d: OrdenTrabajoPdfData }) {
  const mts = d.datos.extrusion.mtsPorBobina;
  const previstas = bobinasPrevistas(d.datos);
  const total = Math.max(previstas, d.bobinas.reduce((m, b) => Math.max(m, b.numero), 0));
  if (total === 0) return null;
  const conImpresion = d.datos.impresion.colores > 0;
  const filas = Math.ceil(total / GRUPOS_BOBINAS);
  const celda = { borderRightWidth: 0.5, borderRightColor: LINEA, paddingHorizontal: 2, paddingTop: 2, paddingBottom: 1 } as const;
  const anchos = conImpresion ? ["12%", "22%", "22%", "22%", "22%"] : ["14%", "29%", "29%", "28%"];
  const titulos = conImpresion ? ["N°", "Metros", "Kg", "Impr.", "Conf."] : ["N°", "Metros", "Kg", "Conf."];
  return (
    <View style={s.bloque} wrap={false}>
      <View style={s.cuerpo}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 2 }}>
          <Text style={s.tituloTexto}>PLANILLA DE BOBINAS</Text>
          <Text style={s.etiqueta}>
            {previstas > 0 ? `${previstas} bobinas de ${n0.format(mts ?? 0)} m` : ""}
          </Text>
        </View>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {Array.from({ length: GRUPOS_BOBINAS }, (_, g) => (
            <View key={g} style={{ flex: 1, borderWidth: 0.5, borderColor: GRIS }}>
              <View style={{ flexDirection: "row", backgroundColor: TINTE, borderBottomWidth: 0.5, borderBottomColor: GRIS }}>
                {titulos.map((t, i) => (
                  <Text key={t} style={[celda, s.etiqueta, { width: anchos[i] }]}>
                    {t}
                  </Text>
                ))}
              </View>
              {Array.from({ length: filas }, (_, f) => {
                const numero = g * filas + f + 1;
                if (numero > total) return <View key={f} style={{ minHeight: 12 }} />;
                const b = d.bobinas.find((x) => x.numero === numero);
                const valores = [
                  String(numero),
                  b ? n0.format(b.metros) : mts ? n0.format(mts) : "",
                  b ? n1.format(b.kg) : "",
                  ...(conImpresion ? [b?.impresa ? "X" : ""] : []),
                  b?.usada ? "X" : "",
                ];
                return (
                  <View key={f} style={{ flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: LINEA, minHeight: 12 }}>
                    {valores.map((v, i) => (
                      <Text key={i} style={[celda, { width: anchos[i], fontSize: 7, textAlign: i === 0 ? "left" : "center" }]}>
                        {v}
                      </Text>
                    ))}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}
