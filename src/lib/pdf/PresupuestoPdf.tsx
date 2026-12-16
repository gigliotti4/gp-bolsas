import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import {
  AVISO_NO_VALIDO,
  AVISO_PRECIOS,
  EMPRESA,
  condicionesComerciales,
} from "./condiciones";

/** Datos que necesita el PDF; sin dependencias de la base ni de Next. */
export type PresupuestoPdfData = {
  numero: string;
  fecha: Date;
  vence: Date;
  vendedor: string;
  condicion: string;
  conFactura: boolean;
  dolar: number;
  validezDias: number;
  notas: string | null;
  cliente: {
    razonSocial: string;
    cuit: string | null;
    condicionIva: string | null;
    contacto: string | null;
    telefono: string | null;
    email: string | null;
  };
  items: {
    orden: number;
    descripcion: string | null;
    codigoInterno: string | null;
    medida: string;
    micrones: number;
    material: string;
    colorMaster: string;
    impresion: string;
    tipo: string;
    cantidad: number | null;
    unidadVenta: "Unid" | "Kg";
    /** Por unidad, una bobina se vende por bobina. */
    bobina?: boolean;
    precio: number;
  }[];
  total: number;
  /** Polimero del diseño que se cobra aparte, por unica vez (0 si no se cobra). */
  polimero: number;
  /** Contenido del logo en PNG (react-pdf no lee webp ni rutas de Windows). */
  logo: Buffer;
};

const VERDE = "#077A0A";
const GRIS = "#4E4E4E";
const LINEA = "#D9E5D9";
const TINTE = "#F1F7F1";

const s = StyleSheet.create({
  pagina: { padding: 36, paddingBottom: 60, fontSize: 9, color: GRIS, fontFamily: "Helvetica" },
  cabecera: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  logo: { width: 130, height: 53 },
  derecha: { alignItems: "flex-end" },
  titulo: { fontSize: 16, fontFamily: "Helvetica-Bold", color: VERDE },
  aviso: { fontSize: 8, marginTop: 2 },
  descripcion: { marginTop: 10, fontSize: 8.5 },
  caja: { flexDirection: "row", marginTop: 12, borderWidth: 1, borderColor: LINEA, backgroundColor: TINTE },
  celdaCaja: { flex: 1, padding: 8 },
  etiqueta: { fontSize: 7, color: GRIS, textTransform: "uppercase", marginBottom: 2 },
  valor: { fontSize: 10, fontFamily: "Helvetica-Bold", color: "#2B2B2B" },
  tabla: { marginTop: 14, borderWidth: 1, borderColor: LINEA },
  fila: { flexDirection: "row", borderTopWidth: 1, borderTopColor: LINEA },
  filaCabecera: { flexDirection: "row", backgroundColor: VERDE },
  th: { color: "#FFFFFF", fontFamily: "Helvetica-Bold", fontSize: 7.5, padding: 4 },
  td: { padding: 4, fontSize: 8.5 },
  total: { flexDirection: "row", justifyContent: "flex-end", marginTop: 8, alignItems: "center" },
  totalValor: { fontSize: 13, fontFamily: "Helvetica-Bold", color: VERDE, marginLeft: 10 },
  condiciones: { marginTop: 16 },
  condTitulo: { fontFamily: "Helvetica-Bold", color: "#2B2B2B" },
  cond: { marginBottom: 3, fontSize: 8 },
  pie: {
    position: "absolute",
    bottom: 24,
    left: 36,
    right: 36,
    borderTopWidth: 1,
    borderTopColor: LINEA,
    paddingTop: 6,
    fontSize: 7.5,
    textAlign: "center",
  },
});

// Anchos de columna (suman 100%).
const COL = {
  n: "4%",
  detalle: "20%",
  medida: "14%",
  mic: "5%",
  material: "10%",
  impresion: "12%",
  tipo: "10%",
  cant: "7%",
  usd: "8%",
  ars: "10%",
} as const;

const fmtMoneda = (n: number, simbolo: string, decimales = 2) =>
  `${simbolo} ${new Intl.NumberFormat("es-AR", { minimumFractionDigits: decimales, maximumFractionDigits: decimales }).format(n)}`;
const fmtFecha = (d: Date) =>
  new Intl.DateTimeFormat("es-AR", { dateStyle: "long", timeZone: "America/Argentina/Buenos_Aires" }).format(d);
const fmtCant = (n: number) => new Intl.NumberFormat("es-AR").format(n);

export function PresupuestoPdf({ d }: { d: PresupuestoPdfData }) {
  const cli = d.cliente;
  return (
    <Document title={`Presupuesto ${d.numero}`} author={EMPRESA.nombre}>
      <Page size="A4" orientation="landscape" style={s.pagina}>
        <View style={s.cabecera}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- el Image de react-pdf no tiene alt */}
          <Image src={{ data: d.logo, format: "png" }} style={s.logo} />
          <View style={s.derecha}>
            <Text style={s.titulo}>Presupuesto N° {d.numero}</Text>
            <Text style={s.aviso}>{fmtFecha(d.fecha)}</Text>
            <Text style={s.aviso}>{AVISO_NO_VALIDO}</Text>
          </View>
        </View>

        <Text style={s.descripcion}>{EMPRESA.descripcion}</Text>

        <View style={s.caja}>
          <View style={[s.celdaCaja, { flex: 2 }]}>
            <Text style={s.etiqueta}>Para</Text>
            <Text style={s.valor}>{cli.razonSocial}</Text>
            {cli.cuit && <Text>CUIT: {cli.cuit}</Text>}
            {cli.condicionIva && <Text>{cli.condicionIva}</Text>}
            {cli.contacto && <Text>Contacto: {cli.contacto}</Text>}
            {cli.telefono && <Text>Tel: {cli.telefono}</Text>}
            {cli.email && <Text>E-Mail: {cli.email}</Text>}
          </View>
          <View style={s.celdaCaja}>
            <Text style={s.etiqueta}>Condición de venta</Text>
            <Text style={s.valor}>{d.condicion}</Text>
            <Text>{d.conFactura ? "Con factura" : "Sin factura"}</Text>
          </View>
          <View style={s.celdaCaja}>
            <Text style={s.etiqueta}>Dólar oficial (venta BNA)</Text>
            <Text style={s.valor}>{fmtMoneda(d.dolar, "$")}</Text>
            <Text>Válido hasta {fmtFecha(d.vence)}</Text>
          </View>
        </View>

        <View style={s.tabla}>
          <View style={s.filaCabecera}>
            <Text style={[s.th, { width: COL.n }]}>Nº</Text>
            <Text style={[s.th, { width: COL.detalle }]}>Detalle</Text>
            <Text style={[s.th, { width: COL.medida }]}>Medida</Text>
            <Text style={[s.th, { width: COL.mic }]}>Mic</Text>
            <Text style={[s.th, { width: COL.material }]}>Material</Text>
            <Text style={[s.th, { width: COL.impresion }]}>Impresión</Text>
            <Text style={[s.th, { width: COL.tipo }]}>Tipo</Text>
            <Text style={[s.th, { width: COL.cant, textAlign: "right" }]}>Cant. aprox</Text>
            <Text style={[s.th, { width: COL.usd, textAlign: "right" }]}>Precio U$S</Text>
            <Text style={[s.th, { width: COL.ars, textAlign: "right" }]}>Precio $</Text>
          </View>
          {d.items.map((it) => {
            const por = it.unidadVenta === "Kg" ? "kg" : it.bobina ? "bob." : "unid";
            return (
              <View key={it.orden} style={s.fila} wrap={false}>
                <Text style={[s.td, { width: COL.n }]}>{it.orden}</Text>
                <View style={[s.td, { width: COL.detalle }]}>
                  <Text style={{ fontFamily: "Helvetica-Bold" }}>{it.descripcion ?? ""}</Text>
                  {it.codigoInterno && <Text style={{ fontSize: 7 }}>Cód. int: {it.codigoInterno}</Text>}
                </View>
                <Text style={[s.td, { width: COL.medida }]}>{it.medida}</Text>
                <Text style={[s.td, { width: COL.mic }]}>{it.micrones}</Text>
                <View style={[s.td, { width: COL.material }]}>
                  <Text>{it.material}</Text>
                  {it.colorMaster !== "" && <Text style={{ fontSize: 7 }}>{it.colorMaster}</Text>}
                </View>
                <Text style={[s.td, { width: COL.impresion }]}>{it.impresion}</Text>
                <Text style={[s.td, { width: COL.tipo }]}>{it.tipo}</Text>
                <Text style={[s.td, { width: COL.cant, textAlign: "right" }]}>
                  {it.cantidad !== null ? `${fmtCant(it.cantidad)} ${por}` : ""}
                </Text>
                <View style={[s.td, { width: COL.usd, alignItems: "flex-end" }]}>
                  <Text>{fmtMoneda(it.precio / d.dolar, "U$S", it.precio / d.dolar < 1 ? 4 : 2)}</Text>
                  <Text style={{ fontSize: 7 }}>x {por}</Text>
                </View>
                <View style={[s.td, { width: COL.ars, alignItems: "flex-end" }]}>
                  <Text style={{ fontFamily: "Helvetica-Bold" }}>{fmtMoneda(it.precio, "$")}</Text>
                  <Text style={{ fontSize: 7 }}>x {por}</Text>
                </View>
              </View>
            );
          })}
        </View>

        {d.total > 0 && (
          <View style={s.total} wrap={false}>
            <Text>Total (no incluye IVA)</Text>
            <Text style={s.totalValor}>{fmtMoneda(d.total, "$")}</Text>
          </View>
        )}
        {d.polimero > 0 && (
          <View wrap={false}>
            <View style={s.total}>
              <Text>Polímero (por única vez)</Text>
              <Text style={s.totalValor}>{fmtMoneda(d.polimero, "$")}</Text>
            </View>
            <View style={s.total}>
              <Text>Total completo (no incluye IVA)</Text>
              <Text style={s.totalValor}>{fmtMoneda(d.total + d.polimero, "$")}</Text>
            </View>
          </View>
        )}

        <View style={s.condiciones} wrap={false}>
          <Text style={[s.cond, { fontFamily: "Helvetica-Bold" }]}>{AVISO_PRECIOS}</Text>
          {d.notas && (
            <Text style={s.cond}>
              <Text style={s.condTitulo}>NOTAS: </Text>
              {d.notas}
            </Text>
          )}
          {condicionesComerciales(d.validezDias).map((c) => (
            <Text key={c.titulo} style={s.cond}>
              <Text style={s.condTitulo}>{c.titulo}: </Text>
              {c.texto}
            </Text>
          ))}
          <Text style={[s.cond, { marginTop: 4 }]}>Atendido por: {d.vendedor}</Text>
        </View>

        <View style={s.pie} fixed>
          <Text>
            {EMPRESA.telefono} - {EMPRESA.direccion}
          </Text>
          <Text>{EMPRESA.emails}</Text>
        </View>
      </Page>
    </Document>
  );
}
