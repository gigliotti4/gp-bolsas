import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { AVISO_NO_VALIDO, EMPRESA } from "./condiciones";

/** Datos que necesita el PDF; sin dependencias de la base ni de Next. */
export type NotaVentaPdfData = {
  numero: string;
  fecha: string;
  anulada: boolean;
  vendedor: string | null;
  condicionVenta: string;
  condicionEntrega: string;
  observaciones: string | null;
  cliente: {
    razonSocial: string;
    documento: string | null;
    condicionIva: string | null;
    domicilio: string | null;
    telefono: string | null;
  };
  renglones: { orden: number; codigo: string | null; descripcion: string; cantidad: number; unidad: "Unid" | "Kg"; precio: number; subtotal: number }[];
  total: number;
  totalEnLetras: string;
  presupuesto: string;
  logo: Buffer;
};

const VERDE = "#077A0A";
const GRIS = "#4E4E4E";
const LINEA = "#BFBFBF";
const TINTE = "#EDEDED";

const s = StyleSheet.create({
  pagina: { padding: 30, paddingBottom: 40, fontSize: 9, color: "#2B2B2B", fontFamily: "Helvetica" },
  marco: { borderWidth: 1, borderColor: LINEA },
  cabecera: { flexDirection: "row", padding: 10 },
  emisor: { flex: 1, paddingRight: 10 },
  logo: { width: 120, height: 49, marginBottom: 6 },
  datosNv: { flex: 1.1 },
  titulo: { fontSize: 13, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  filaDato: { flexDirection: "row", marginBottom: 1.5 },
  etiquetaDato: { width: 95, fontFamily: "Helvetica-Bold" },
  aviso: { fontFamily: "Helvetica-Bold", fontSize: 8, marginTop: 4, borderTopWidth: 1, borderTopColor: LINEA, paddingTop: 3 },
  cliente: { borderTopWidth: 1, borderTopColor: LINEA, padding: 10, flexDirection: "row" },
  negrita: { fontFamily: "Helvetica-Bold" },
  tabla: { marginTop: 10, borderWidth: 1, borderColor: LINEA },
  filaCabecera: { flexDirection: "row", backgroundColor: TINTE, borderBottomWidth: 1, borderBottomColor: LINEA },
  fila: { flexDirection: "row", borderTopWidth: 1, borderTopColor: TINTE },
  th: { padding: 4, fontFamily: "Helvetica-Bold", fontSize: 8 },
  td: { padding: 4, fontSize: 8.5 },
  pieCaja: { marginTop: 14, borderWidth: 1, borderColor: LINEA },
  pieFila: { flexDirection: "row", alignItems: "flex-end", padding: 10, minHeight: 60 },
  totalTexto: { fontSize: 11, fontFamily: "Helvetica-Bold", marginRight: 30 },
  totalValor: { fontSize: 12, fontFamily: "Helvetica-Bold", color: VERDE },
  letras: { borderTopWidth: 1, borderTopColor: LINEA, padding: 6, fontSize: 8.5 },
  pie: { position: "absolute", bottom: 18, left: 30, right: 30, fontSize: 7, color: GRIS, textAlign: "center" },
  anulada: {
    position: "absolute",
    top: 330,
    left: 90,
    fontSize: 70,
    color: "#C62828",
    opacity: 0.25,
    fontFamily: "Helvetica-Bold",
    transform: "rotate(-30deg)",
  },
});

const COL = { n: "4%", codigo: "16%", desc: "46%", cant: "12%", precio: "10%", sub: "12%" } as const;

const num = (n: number, dec = 2) => new Intl.NumberFormat("es-AR", { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n);
const cant = (n: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 }).format(n);
const fechaAr = (iso: string) => {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
};

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string | null }) {
  if (!valor) return null;
  return (
    <View style={s.filaDato}>
      <Text style={s.etiquetaDato}>{etiqueta}</Text>
      <Text style={{ flex: 1 }}>{valor}</Text>
    </View>
  );
}

export function NotaVentaPdf({ d }: { d: NotaVentaPdfData }) {
  const c = d.cliente;
  return (
    <Document title={`Nota de venta ${d.numero}`} author={EMPRESA.nombre}>
      <Page size="A4" style={s.pagina}>
        {d.anulada && <Text style={s.anulada} fixed>ANULADA</Text>}
        <View style={s.marco}>
          <View style={s.cabecera}>
            <View style={s.emisor}>
              {/* eslint-disable-next-line jsx-a11y/alt-text -- el Image de react-pdf no tiene alt */}
              <Image src={{ data: d.logo, format: "png" }} style={s.logo} />
              <Text>Razón social: {EMPRESA.razonSocial}</Text>
              <Text>Domicilio: {EMPRESA.domicilioFiscal}</Text>
              <Text>{EMPRESA.localidadFiscal}</Text>
              <Text>Condición frente al IVA: IVA {EMPRESA.condicionIva}</Text>
              <Text>CUIT N°: {EMPRESA.cuit}</Text>
              <Text style={{ marginTop: 3, fontSize: 7.5 }}>{AVISO_NO_VALIDO}</Text>
            </View>
            <View style={s.datosNv}>
              <Text style={s.titulo}>NOTA DE VENTA: N° {d.numero}</Text>
              <Dato etiqueta="Fecha de emisión:" valor={fechaAr(d.fecha)} />
              <Dato etiqueta="Cond. venta:" valor={d.condicionVenta} />
              <Dato etiqueta="Cond. entrega:" valor={d.condicionEntrega} />
              <Dato etiqueta="Presupuesto:" valor={d.presupuesto} />
              <Dato etiqueta="Vendedor:" valor={d.vendedor} />
              <Dato etiqueta="Teléfono:" valor="4624-1064" />
              <Dato etiqueta="Email:" valor="Ventas@gpbolsas.com" />
              <Text style={s.aviso}>Los precios indicados NO incluyen IVA.</Text>
            </View>
          </View>

          <View style={s.cliente}>
            <View style={{ flex: 3 }}>
              <Text>
                <Text style={s.negrita}>Cliente: </Text>
                {c.razonSocial}
              </Text>
              {c.domicilio && (
                <Text>
                  <Text style={s.negrita}>Domicilio: </Text>
                  {c.domicilio}
                </Text>
              )}
              {c.condicionIva && (
                <Text>
                  <Text style={s.negrita}>Cond. IVA: </Text>
                  {c.condicionIva}
                </Text>
              )}
              {c.telefono && (
                <Text>
                  <Text style={s.negrita}>Teléfono: </Text>
                  {c.telefono}
                </Text>
              )}
            </View>
            {c.documento && (
              <Text style={{ flex: 1, textAlign: "right" }}>
                <Text style={s.negrita}>{c.documento}</Text>
              </Text>
            )}
          </View>
        </View>

        <View style={s.tabla}>
          <View style={s.filaCabecera}>
            <Text style={[s.th, { width: COL.n }]}>#</Text>
            <Text style={[s.th, { width: COL.codigo }]}>Código</Text>
            <Text style={[s.th, { width: COL.desc }]}>Descripción</Text>
            <Text style={[s.th, { width: COL.cant, textAlign: "right" }]}>Cantidad</Text>
            <Text style={[s.th, { width: COL.precio, textAlign: "right" }]}>Precio</Text>
            <Text style={[s.th, { width: COL.sub, textAlign: "right" }]}>Subtotal</Text>
          </View>
          {d.renglones.map((r) => (
            <View key={r.orden} style={s.fila} wrap={false}>
              <Text style={[s.td, { width: COL.n }]}>{r.orden}</Text>
              <Text style={[s.td, { width: COL.codigo }]}>{r.codigo ?? ""}</Text>
              <Text style={[s.td, { width: COL.desc }]}>{r.descripcion}</Text>
              <Text style={[s.td, { width: COL.cant, textAlign: "right" }]}>
                {cant(r.cantidad)}
                {r.unidad === "Kg" ? " kg" : ""}
              </Text>
              <Text style={[s.td, { width: COL.precio, textAlign: "right" }]}>{num(r.precio)}</Text>
              <Text style={[s.td, { width: COL.sub, textAlign: "right" }]}>{num(r.subtotal)}</Text>
            </View>
          ))}
        </View>

        <View style={s.pieCaja} wrap={false}>
          <View style={s.pieFila}>
            <Text style={{ flex: 1 }}>{d.observaciones ? `Observaciones: ${d.observaciones}` : ""}</Text>
            <Text style={s.totalTexto}>Importe Total</Text>
            <Text style={s.totalValor}>$ {num(d.total)}</Text>
          </View>
          <Text style={s.letras}>Importe total: {d.totalEnLetras}</Text>
        </View>

        <View style={s.pie} fixed>
          <Text>
            {EMPRESA.telefono} - {EMPRESA.direccion} · {EMPRESA.emails}
          </Text>
        </View>
      </Page>
    </Document>
  );
}
