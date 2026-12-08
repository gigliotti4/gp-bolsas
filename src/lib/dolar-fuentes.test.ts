import { describe, expect, it } from "vitest";
import { parsearBna, parsearNumeroAr, parsearRespaldo } from "./dolar-fuentes";

// Fragmento real de https://www.bna.com.ar/Personas (4/12/2026), recortado.
const HTML_BNA = `
<div class="tab-content">
 <div class="tab-pane fade in active" id="billetes">
  <table class="table cotizacion"><thead><tr>
   <th class="fechaCot">4/12/2026</th> <th>Compra</th> <th>Venta</th> </tr></thead>
   <tbody>
    <tr> <td class="tit">Dolar U.S.A</td> <td>1595,00</td> <td>1645,00</td> </tr>
    <tr> <td class="tit">Euro</td> <td>1715,00</td> <td>1825,00</td> </tr>
   </tbody></table>
  <div class="legal">Hora Actualización: 17:03</div>
 </div>
 <div class="tab-pane fade" id="divisas">
  <table class="table cotizacion"><tbody>
    <tr> <td class="tit">Dolar U.S.A</td> <td>1599,00</td> <td>1639,00</td> </tr>
  </tbody></table>
 </div>
</div>`;

describe("dolar BNA", () => {
  it("lee el dolar billete (no el de divisas)", () => {
    expect(parsearBna(HTML_BNA)).toEqual({
      compra: 1595,
      venta: 1645,
      fuente: "bna",
      fechaFuente: "4/12/2026 17:03",
    });
  });

  it("devuelve null si cambia el formato de la pagina", () => {
    expect(parsearBna("<html>otra cosa</html>")).toBeNull();
    expect(parsearBna(HTML_BNA.replace("Dolar U.S.A", "Moneda X"))).toBeNull();
  });

  it("rechaza valores absurdos", () => {
    expect(parsearBna(HTML_BNA.replace("1645,00", "16,45"))).toBeNull();
    expect(parsearBna(HTML_BNA.replace("1595,00", "1700,00"))).toBeNull(); // compra > venta
  });

  it("parsea numeros en formato argentino", () => {
    expect(parsearNumeroAr("1645,00")).toBe(1645);
    expect(parsearNumeroAr("1.645,50")).toBe(1645.5);
    expect(parsearNumeroAr("abc")).toBeNull();
  });
});

describe("dolar de respaldo", () => {
  it("lee la respuesta de dolarapi", () => {
    expect(
      parsearRespaldo({ compra: 1595, venta: 1645, fechaActualizacion: "2026-12-04T18:55:00.000Z" }),
    ).toEqual({ compra: 1595, venta: 1645, fuente: "dolarapi", fechaFuente: "2026-12-04T18:55:00.000Z" });
  });

  it("rechaza respuestas invalidas", () => {
    expect(parsearRespaldo(null)).toBeNull();
    expect(parsearRespaldo({ venta: "1645" })).toBeNull();
    expect(parsearRespaldo({ venta: 5 })).toBeNull();
  });
});
