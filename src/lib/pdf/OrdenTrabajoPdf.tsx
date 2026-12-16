import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { OtCalculo } from "@/lib/ot/calculo";
import type { OtDatos } from "@/lib/ot/input";
import { colorFilmTexto, formatearMinutos, medidaTexto, tintasTexto } from "@/lib/ot/formato";
import { EMPRESA } from "./condiciones";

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
};

/** Filas en blanco que llena el taller. Ajustar si la hoja no entra en una A4. */
export const FILAS_BOBINAS = 24;
export const FILAS_PESOS = 35;

const VERDE = "#077A0A";
const GRIS = "#4E4E4E";
const LINEA = "#B9CDB9";
const TINTE = "#F1F7F1";
const PUNTOS = "………………";

/**
 * Alto de la foto de muestra segun lo largo de nota, observaciones y muestra:
 * cada renglon que crece una de esas cajas se lo saca a la foto, para que la OT
 * siga entrando en una A4. Con textos cortos queda en ALTO_MUESTRA.
 */
export const ALTO_MUESTRA = 118;
const ALTO_MUESTRA_MIN = 36;
const CARACTERES_POR_RENGLON = 30;
const ALTO_RENGLON = 8.5;
export function altoMuestra(t: { nota: string; observaciones: string; muestra: string }): number {
  const renglones = (x: string) => x.split("\n").reduce((acc, l) => acc + Math.max(1, Math.ceil(l.length / CARACTERES_POR_RENGLON)), 0);
  const extra = Math.max(0, Math.max(renglones(t.nota), renglones(t.observaciones), renglones(t.muestra)) - 2);
  return Math.max(ALTO_MUESTRA_MIN, ALTO_MUESTRA - extra * ALTO_RENGLON);
}

const s = StyleSheet.create({
  pagina: { padding: 20, paddingBottom: 56, fontSize: 7.5, color: GRIS, fontFamily: "Helvetica" },
  cabecera: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  logo: { width: 105, height: 43 },
  titulo: { fontSize: 13, fontFamily: "Helvetica-Bold", color: VERDE, textAlign: "center" },
  subtitulo: { fontSize: 8, textAlign: "center", marginTop: 1 },
  cajaNumero: { borderWidth: 1, borderColor: VERDE, padding: 4, minWidth: 130 },
  numero: { fontSize: 12, fontFamily: "Helvetica-Bold", color: VERDE },
  filaDatos: { flexDirection: "row", marginTop: 5, borderWidth: 1, borderColor: LINEA, backgroundColor: TINTE },
  celdaDato: { padding: 3, flex: 1 },
  etiqueta: { fontSize: 6, textTransform: "uppercase", color: GRIS },
  valor: { fontSize: 8.5, fontFamily: "Helvetica-Bold", color: "#2B2B2B" },
  cuerpo: { flexDirection: "row", marginTop: 6, gap: 6 },
  izquierda: { flex: 1, gap: 5 },
  derecha: { width: 104 },
  seccion: { borderWidth: 1, borderColor: LINEA },
  barra: { backgroundColor: VERDE, color: "#FFFFFF", fontFamily: "Helvetica-Bold", fontSize: 8, paddingVertical: 2, paddingHorizontal: 4 },
  pares: { flexDirection: "row", flexWrap: "wrap", padding: 3 },
  par: { flexDirection: "row", paddingVertical: 1.2, paddingRight: 4 },
  parEtiqueta: { color: GRIS },
  parValor: { fontFamily: "Helvetica-Bold", color: "#2B2B2B" },
  tabla: { borderWidth: 1, borderColor: LINEA },
  th: { flexDirection: "row", backgroundColor: TINTE, borderBottomWidth: 1, borderBottomColor: LINEA },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: LINEA },
  td: { paddingVertical: 1.6, paddingHorizontal: 2, borderRightWidth: 0.5, borderRightColor: LINEA, fontSize: 6.5 },
  manual: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 3, paddingBottom: 3, gap: 8 },
  cajaTexto: { flex: 1, borderWidth: 1, borderColor: LINEA, minHeight: 34, padding: 3 },
  muestra: { width: "100%", height: ALTO_MUESTRA, objectFit: "contain", objectPosition: "center" },
  pie: {
    position: "absolute",
    bottom: 18,
    left: 20,
    right: 20,
    borderTopWidth: 1,
    borderTopColor: LINEA,
    paddingTop: 4,
    fontSize: 6.5,
    textAlign: "center",
  },
  firmas: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  firma: { width: "30%", borderTopWidth: 1, borderTopColor: GRIS, paddingTop: 2, textAlign: "center", fontSize: 7 },
});

const n0 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
const n2 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const fmtFecha = (d: Date) =>
  new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeZone: "America/Argentina/Buenos_Aires" }).format(d);
const fechaCorta = (iso: string) => iso.split("-").reverse().join("/");
/** Valor sin definir: linea punteada para completar a mano, como el Excel. */
const o = (v: string | number | null | undefined, sufijo = "") =>
  v === null || v === undefined || v === "" ? PUNTOS : `${v}${sufijo}`;
const siNo = (b: boolean) => (b ? "Si" : "—");

function Par({ k, v, w = "33%" }: { k: string; v: string; w?: string }) {
  return (
    <View style={[s.par, { width: w }]}>
      <Text style={s.parEtiqueta}>{k}: </Text>
      <Text style={s.parValor}>{v}</Text>
    </View>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <View style={s.seccion} wrap={false}>
      <Text style={s.barra}>{titulo}</Text>
      {children}
    </View>
  );
}

/** Tabla vacia para llenar a mano. La primera columna se numera. */
function TablaBlanca({ columnas, filas, desde = 1 }: { columnas: { t: string; w: string }[]; filas: number; desde?: number }) {
  return (
    <View style={s.tabla}>
      <View style={s.th}>
        {columnas.map((c) => (
          <Text key={c.t} style={[s.td, { width: c.w, fontFamily: "Helvetica-Bold" }]}>
            {c.t}
          </Text>
        ))}
      </View>
      {Array.from({ length: filas }, (_, i) => (
        <View key={i} style={s.tr}>
          {columnas.map((c, j) => (
            <Text key={c.t} style={[s.td, { width: c.w }]}>
              {j === 0 ? String(desde + i) : " "}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function Manual({ items }: { items: string[] }) {
  return (
    <View style={s.manual}>
      {items.map((t) => (
        <Text key={t}>
          {t}: ____________
        </Text>
      ))}
    </View>
  );
}

export function OrdenTrabajoPdf({ d }: { d: OrdenTrabajoPdfData }) {
  const { datos, calculo: c } = d;
  const e = datos.extrusion;
  const i = datos.impresion;
  const cf = datos.confeccion;
  const em = datos.embalaje;
  const r = datos.rendimientos;
  const colBob = [
    { t: "Bob", w: "14%" },
    { t: "Kg", w: "28%" },
    { t: "Mts", w: "28%" },
    { t: "Hs", w: "30%" },
  ];
  const mitad = Math.ceil(FILAS_BOBINAS / 2);

  return (
    <Document title={`OT ${d.numero}`} author={EMPRESA.nombre}>
      <Page size="A4" style={s.pagina}>
        <View style={s.cabecera}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- el Image de react-pdf no tiene alt */}
          <Image src={{ data: d.logo, format: "png" }} style={s.logo} />
          <View>
            <Text style={s.titulo}>ORDEN DE TRABAJO</Text>
            <Text style={s.subtitulo}>Producción interna · {EMPRESA.lema}</Text>
          </View>
          <View style={s.cajaNumero}>
            <Text style={s.etiqueta}>OT N°</Text>
            <Text style={s.numero}>{d.numero}</Text>
            <Text>Cód. int.: {o(d.codigoInterno)}</Text>
            <Text>Fecha: {fmtFecha(d.fecha)}</Text>
          </View>
        </View>

        <View style={s.filaDatos}>
          <View style={[s.celdaDato, { flex: 1.4 }]}>
            <Text style={s.etiqueta}>Cliente</Text>
            <Text style={s.valor}>{d.cliente}</Text>
          </View>
          <View style={[s.celdaDato, { flex: 0.6 }]}>
            <Text style={s.etiqueta}>OC</Text>
            <Text style={s.valor}>{o(d.oc)}</Text>
          </View>
          <View style={[s.celdaDato, { flex: 1.4 }]}>
            <Text style={s.etiqueta}>Trabajo</Text>
            <Text style={s.valor}>{d.trabajo}</Text>
          </View>
          <View style={[s.celdaDato, { flex: 1.2 }]}>
            <Text style={s.etiqueta}>Material</Text>
            <Text style={s.valor}>{o(datos.descripcionMaterial)}</Text>
          </View>
          <View style={[s.celdaDato, { flex: 0.6 }]}>
            <Text style={s.etiqueta}>Entrega</Text>
            <Text style={s.valor}>{fechaCorta(d.fechaEntrega)}</Text>
          </View>
        </View>

        <View style={s.cuerpo}>
          <View style={s.izquierda}>
            <Seccion titulo="EXTRUSIÓN">
              <View style={s.pares}>
                <Par k="Máquina" v={o(e.maquina)} />
                <Par k="Medida" v={`${n2.format(e.medida)} cm`} />
                <Par k="Micronaje" v={n0.format(e.micronaje)} />
                <Par k="Metros" v={n0.format(e.metros)} />
                <Par k="Mts x bob" v={o(e.mtsPorBobina)} />
                <Par k="Total bob" v={c.totalBobinas > 0 ? n1.format(c.totalBobinas) : PUNTOS} />
                <Par k="Material" v={o(e.material)} />
                <Par k="Color" v={o(colorFilmTexto(e))} />
                <Par k="Bob. tipo" v={o(e.bobinaTipo)} />
                <Par k="Tratado" v={o(e.tratado)} />
                <Par k="% Lineal" v={`${n1.format(e.pctLineal)} %`} />
                <Par k="% Master" v={`${n1.format(e.pctMaster)} %`} />
                <Par k="Kg total" v={`${n1.format(c.kgTotal)} kg`} />
                <Par k="Kg material" v={`${n1.format(c.kgMaterial)} kg`} />
                <Par k="Kg lineal" v={`${n1.format(c.kgLineal)} kg`} />
                <Par k="Kg master" v={`${n2.format(c.kgMaster)} kg`} />
                <Par k="Kg x bobina" v={c.kgPorBobina > 0 ? `${n2.format(c.kgPorBobina)} kg` : PUNTOS} />
                <Par k="Grado" v={o(e.gradoMaster)} />
              </View>
              <View style={{ flexDirection: "row", gap: 4, paddingHorizontal: 3 }}>
                <View style={{ flex: 1 }}>
                  <TablaBlanca columnas={colBob} filas={mitad} />
                </View>
                <View style={{ flex: 1 }}>
                  <TablaBlanca columnas={colBob} filas={FILAS_BOBINAS - mitad} desde={mitad + 1} />
                </View>
              </View>
              <View style={[s.pares, { paddingBottom: 0 }]}>
                <Par k="Tiempo estimado" v={`${formatearMinutos(c.tiempoExtrusionMin)} (${n0.format(r.kgPorHoraExtrusion)} kg/h)`} w="50%" />
                <Par k="Material a utilizar" v={`${o(e.material)} · lineal ${n0.format(e.pctLineal)} % · ${o(e.gradoMaster)}`} w="50%" />
              </View>
              <Manual items={["Hs inicio", "Hs fin", "Realizado"]} />
            </Seccion>

            <Seccion titulo="IMPRESIÓN">
              <View style={s.pares}>
                <Par k="Cilindro" v={o(i.cilindro, " cm")} />
                <Par k="Bolsas x vuelta" v={i.posturas === null ? "Continuo" : String(i.posturas)} />
                <Par k="Caras iguales" v={o(i.carasIguales)} />
                <Par k="Colores" v={String(i.colores)} />
                <Par k="Caras" v={String(i.caras)} />
                <Par k="Postura" v={o(i.postura)} />
                {i.colores > 0 && <Par k="Colores" v={tintasTexto(i)} w="100%" />}
                <Par k="Taco Reg" v={siNo(i.tacoReg)} w="16.6%" />
                <Par k="Taco GP" v={siNo(i.tacoGp)} w="16.6%" />
                <Par k="Info adic" v={siNo(i.infoAdic)} w="16.6%" />
                <Par k="Ab 1/Lado" v={siNo(i.abierto1Lado)} w="16.6%" />
                <Par k="Refilado" v={siNo(i.refilado)} w="16.6%" />
                <Par k="Otros" v={siNo(i.otros)} w="16.6%" />
                <Par k="T. montado" v={formatearMinutos(c.tiempoMontadoMin)} />
                <Par k="T. impresión" v={formatearMinutos(c.tiempoImpresionMin)} />
                <Par k="Total" v={formatearMinutos(c.tiempoImpresionTotalMin)} />
              </View>
              <Manual items={["Hs inicio", "Hs fin", "Realizado", "Mts"]} />
            </Seccion>

            <Seccion titulo="CONFECCIÓN">
              <View style={s.pares}>
                <Par k="Confección" v={cf.tipo} />
                <Par k="Ancho" v={`${n2.format(c.ancho)} cm`} />
                <Par k="Largo" v={c.largo === null ? PUNTOS : `${n2.format(c.largo)} cm`} />
                <Par k="Bolsas aprox" v={c.bolsasAprox > 0 ? n0.format(c.bolsasAprox) : PUNTOS} />
                <Par k="Pista" v={cf.pista} />
                <Par k="Tiempo estimado" v={`${formatearMinutos(c.tiempoConfeccionMin)} (${n0.format(r.unidPorMinutoConfeccion)} u/min)`} />
                <Par k="Refilado" v={o(cf.refilado)} w="25%" />
                <Par k="Abierto" v={o(cf.abierto)} w="25%" />
                <Par k="Perforación" v={o(cf.perforacion)} w="25%" />
                <Par k="Adhesivo" v={o(cf.adhesivo)} w="25%" />
                <Par k="Ultrasonido" v={o(cf.ultrasonido)} w="25%" />
                <Par k="Troquelado" v={o(cf.troquelado)} w="25%" />
                <Par k="Troquel manual" v={o(cf.troquelManual)} w="25%" />
              </View>
              <Manual items={["Hs inicio", "Hs fin", "Realizado"]} />
            </Seccion>

            <Seccion titulo="EMBALAJE">
              <View style={s.pares}>
                <Par k="Tipo" v={em.tipo === "Bob" ? "Bobina" : "Bolsa"} />
                <Par k="Medida" v={medidaTexto(datos, c)} />
                <Par k="Imp" v={`${i.colores} col / ${i.caras} cara${i.caras === 2 ? "s" : ""}`} />
                <Par k="Paq ind" v={`${n0.format(r.unidPaqueteInd)} u · ${n2.format(c.kgPorPaqueteEmbalaje)} kg`} />
                <Par k="Paq grande" v={`${n0.format(r.unidPaqueteGde)} u · ${n2.format(c.kgPorPaqueteGde)} kg`} />
                <Par k="Total paq" v={c.totalPaquetesGde > 0 ? n1.format(c.totalPaquetesGde) : PUNTOS} />
                <Par k="Funda" v={`${o(em.funda)} · ${o(em.fundaMedida)}`} />
                <Par k="Pallet" v={o(em.pallet)} />
                <Par k="P/Envío transp." v={em.envioTransporte ? "Si" : "No"} />
              </View>
              <View style={{ flexDirection: "row", gap: 4, padding: 3 }}>
                <View style={s.cajaTexto}>
                  <Text style={s.etiqueta}>Nota</Text>
                  <Text>{datos.nota}</Text>
                </View>
                <View style={s.cajaTexto}>
                  <Text style={s.etiqueta}>Observaciones</Text>
                  <Text>{datos.observaciones}</Text>
                </View>
                <View style={s.cajaTexto}>
                  <Text style={s.etiqueta}>Muestra</Text>
                  <Text>{datos.muestra}</Text>
                </View>
              </View>
            </Seccion>

            {d.muestra && (
              <Seccion titulo="MUESTRA · ASÍ TIENE QUE QUEDAR LA BOLSA">
                <View style={{ padding: 3 }}>
                  {/* eslint-disable-next-line jsx-a11y/alt-text -- el Image de react-pdf no tiene alt */}
                  <Image src={d.muestra} style={[s.muestra, { height: altoMuestra(datos) }]} />
                </View>
              </Seccion>
            )}
          </View>

          <View style={s.derecha}>
            <Text style={[s.barra, { textAlign: "center" }]}>PESOS Y CANTIDADES</Text>
            <TablaBlanca
              columnas={[
                { t: "N°", w: "22%" },
                { t: "Kg x paq", w: "44%" },
                { t: "Cant", w: "34%" },
              ]}
              filas={FILAS_PESOS}
            />
            <View style={[s.tr, { borderWidth: 1, borderColor: LINEA, borderTopWidth: 0 }]}>
              <Text style={[s.td, { width: "22%", fontFamily: "Helvetica-Bold" }]}>Total</Text>
              <Text style={[s.td, { width: "44%" }]}> </Text>
              <Text style={[s.td, { width: "34%" }]}> </Text>
            </View>
          </View>
        </View>

        <View style={s.pie} fixed>
          <View style={s.firmas}>
            <Text style={s.firma}>Ejecutado</Text>
            <Text style={{ fontSize: 7.5, fontFamily: "Helvetica-Bold", color: VERDE }}>
              Tiempo estimado de trabajo completo: {formatearMinutos(c.tiempoTotalMin)}
            </Text>
            <Text style={s.firma}>Aprobado</Text>
          </View>
          <Text>
            {EMPRESA.telefono} - {EMPRESA.direccion} · {EMPRESA.emails}
          </Text>
        </View>
      </Page>
    </Document>
  );
}
