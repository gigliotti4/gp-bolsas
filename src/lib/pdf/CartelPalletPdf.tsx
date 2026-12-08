import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { EMPRESA, LEMA_FABRICA } from "./condiciones";

/** Cartel que va pegado al pallet (hoja "Cartel Pallet" del Excel). */
export type CartelPalletPdfData = {
  numero: string;
  fecha: Date;
  oc: string | null;
  cliente: string;
  codigoInterno: string | null;
  tipo: "Bolsa" | "Bob";
  medida: string;
  cantidad: number | null;
  pesoAprox: number | null;
  observaciones: string;
  descripcion: string;
  logo: Buffer;
};

const VERDE = "#077A0A";
const GRIS = "#4E4E4E";
const LINEA = "#B9CDB9";

const s = StyleSheet.create({
  pagina: { padding: 30, fontSize: 14, color: GRIS, fontFamily: "Helvetica" },
  cabecera: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderBottomWidth: 2, borderBottomColor: VERDE, paddingBottom: 8 },
  logo: { width: 180, height: 74 },
  contacto: { fontSize: 10, textAlign: "right" },
  grilla: { flexDirection: "row", flexWrap: "wrap", marginTop: 12 },
  celda: { borderWidth: 1, borderColor: LINEA, padding: 8 },
  etiqueta: { fontSize: 10, textTransform: "uppercase", color: GRIS, marginBottom: 2 },
  valor: { fontFamily: "Helvetica-Bold", color: "#2B2B2B" },
});

const fmtFecha = (d: Date) =>
  new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeZone: "America/Argentina/Buenos_Aires" }).format(d);
const n0 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

function Celda({ k, v, w, size = 20 }: { k: string; v: string; w: string; size?: number }) {
  return (
    <View style={[s.celda, { width: w }]}>
      <Text style={s.etiqueta}>{k}</Text>
      <Text style={[s.valor, { fontSize: size }]}>{v}</Text>
    </View>
  );
}

export function CartelPalletPdf({ d }: { d: CartelPalletPdfData }) {
  return (
    <Document title={`Cartel pallet OT ${d.numero}`} author={EMPRESA.nombre}>
      <Page size="A4" orientation="landscape" style={s.pagina}>
        <View style={s.cabecera}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- el Image de react-pdf no tiene alt */}
          <Image src={{ data: d.logo, format: "png" }} style={s.logo} />
          <View style={s.contacto}>
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 12, color: VERDE }}>{LEMA_FABRICA}</Text>
            <Text>{EMPRESA.telefono}</Text>
            <Text>{EMPRESA.emails}</Text>
          </View>
        </View>

        <View style={s.grilla}>
          <Celda k="OP interna" v={d.numero} w="34%" size={36} />
          <Celda k="Fecha" v={fmtFecha(d.fecha)} w="22%" size={22} />
          <Celda k="OC" v={d.oc ?? "—"} w="44%" size={22} />
          <Celda k="Cliente" v={d.cliente} w="100%" size={30} />
          <Celda k="Código de producto" v={d.codigoInterno ?? "—"} w="34%" size={26} />
          <Celda k="Tipo" v={d.tipo === "Bob" ? "Bobina" : "Bolsa"} w="22%" size={26} />
          <Celda k="Medida" v={d.medida} w="44%" size={26} />
          <Celda k="Cantidad" v={d.cantidad === null ? "______________" : n0.format(d.cantidad)} w="50%" size={44} />
          <Celda k="Peso aprox." v={d.pesoAprox === null ? "__________ kg" : `${n1.format(d.pesoAprox)} kg`} w="50%" size={30} />
          <Celda k="Descripción" v={d.descripcion || "—"} w="50%" size={16} />
          <Celda k="Observaciones" v={d.observaciones || " "} w="50%" size={16} />
        </View>
      </Page>
    </Document>
  );
}
