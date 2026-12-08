import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { OtTransporte } from "@/lib/ot/input";
import { EMPRESA, LEMA_FABRICA } from "./condiciones";

/** Etiqueta de transporte, dos copias por hoja (hoja "Transporte" del Excel). */
export type EtiquetaTransportePdfData = {
  numero: string;
  fecha: Date;
  transporte: OtTransporte;
  logo: Buffer;
};

const VERDE = "#077A0A";
const GRIS = "#4E4E4E";
const LINEA = "#B9CDB9";

const s = StyleSheet.create({
  pagina: { padding: 24, fontSize: 11, color: GRIS, fontFamily: "Helvetica", flexDirection: "row" },
  etiqueta: { width: "50%", paddingHorizontal: 10 },
  separador: { borderRightWidth: 1, borderRightColor: LINEA, borderRightStyle: "dashed" },
  cabecera: { alignItems: "center", borderBottomWidth: 2, borderBottomColor: VERDE, paddingBottom: 6 },
  logo: { width: 150, height: 62 },
  contacto: { fontSize: 8, textAlign: "center" },
  titulo: { fontSize: 15, fontFamily: "Helvetica-Bold", color: VERDE, textAlign: "center", marginVertical: 8 },
  bloque: { borderWidth: 1, borderColor: LINEA, padding: 6, marginBottom: 8 },
  bloqueTitulo: { fontSize: 9, textTransform: "uppercase", color: VERDE, fontFamily: "Helvetica-Bold", marginBottom: 3 },
  fila: { flexDirection: "row", paddingVertical: 1.5 },
  k: { width: 70, fontSize: 9 },
  v: { flex: 1, fontFamily: "Helvetica-Bold", color: "#2B2B2B" },
});

const fmtFecha = (d: Date) =>
  new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeZone: "America/Argentina/Buenos_Aires" }).format(d);

function Fila({ k, v, size = 11 }: { k: string; v: string; size?: number }) {
  return (
    <View style={s.fila}>
      <Text style={s.k}>{k}</Text>
      <Text style={[s.v, { fontSize: size }]}>{v || " "}</Text>
    </View>
  );
}

function Etiqueta({ d, separador }: { d: EtiquetaTransportePdfData; separador: boolean }) {
  const { remitente: r, destinatario: t } = d.transporte;
  return (
    <View style={[s.etiqueta, separador ? s.separador : {}]}>
      <View style={s.cabecera}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- el Image de react-pdf no tiene alt */}
        <Image src={{ data: d.logo, format: "png" }} style={s.logo} />
        <Text style={[s.contacto, { fontFamily: "Helvetica-Bold" }]}>{LEMA_FABRICA}</Text>
        <Text style={s.contacto}>{EMPRESA.telefono}</Text>
        <Text style={s.contacto}>{EMPRESA.emails}</Text>
      </View>
      <Text style={s.titulo}>Etiqueta para transporte</Text>
      <Text style={{ fontSize: 9, textAlign: "right", marginBottom: 4 }}>
        OT {d.numero} · {fmtFecha(d.fecha)}
      </Text>

      <View style={s.bloque}>
        <Text style={s.bloqueTitulo}>Remitente</Text>
        <Fila k="Nombre" v={r.nombre} size={13} />
        <Fila k="DNI / CUIT" v={r.dni} />
        <Fila k="Localidad" v={r.localidad} />
        <Fila k="Teléfono" v={r.telefono} />
      </View>

      <View style={s.bloque}>
        <Text style={s.bloqueTitulo}>Destinatario</Text>
        <Fila k="Nombre" v={t.nombre} size={16} />
        <Fila k="DNI / CUIT" v={t.dni} />
        <Fila k="Dirección" v={t.direccion} size={14} />
        <Fila k="Localidad" v={t.localidad} size={14} />
        <Fila k="Cód. postal" v={t.codigoPostal} />
        <Fila k="Teléfono" v={t.telefono} />
      </View>

      <View style={s.bloque}>
        <Fila k="Bultos" v={d.transporte.bultos} size={18} />
        <Fila k="Observaciones" v={d.transporte.observaciones} />
      </View>
    </View>
  );
}

export function EtiquetaTransportePdf({ d }: { d: EtiquetaTransportePdfData }) {
  return (
    <Document title={`Etiqueta transporte OT ${d.numero}`} author={EMPRESA.nombre}>
      <Page size="A4" orientation="landscape" style={s.pagina}>
        <Etiqueta d={d} separador />
        <Etiqueta d={d} separador={false} />
      </Page>
    </Document>
  );
}
