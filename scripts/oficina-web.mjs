#!/usr/bin/env node
// Pagina de la oficina de agentes: un plano isometrico con cada agente en su sala.
//
//   node scripts/oficina-web.mjs        y abrir http://localhost:8010
//
// Lee lo que vuelca el panel "Oficina de agentes" de Claude Code en .data/oficina/estado.json
// (quien trabaja, en que paso, eventos de hoy) y los informes de .data/revision/<tema>/.
// Solo escucha en 127.0.0.1 y solo lee: no lanza agentes ni toca el proyecto.
import { execFile } from "node:child_process";
import { readFile, readdir, stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";

const RAIZ = path.resolve(import.meta.dirname, "..");
const PUERTO = Number(process.env.OFICINA_PUERTO ?? 8010);
const PAGINA = path.join(RAIZ, "scripts/oficina-web/index.html");
const ESTADO = path.join(RAIZ, ".data/oficina/estado.json");
const REVISION = path.join(RAIZ, ".data/revision");

// tema (carpeta en .data/revision) -> tipo de agente
const TEMAS = {
  presupuestos: "revisor-presupuestos",
  ot: "revisor-ot",
  planta: "revisor-planta",
  facturacion: "revisor-facturacion",
  "cotizador-web": "revisor-cotizador-web",
  accesos: "revisor-accesos",
  pase: "revisor-pase-produccion",
};

const limpiar = (linea) => linea.replace(/^[#>*\-\s]+/, "").replace(/\*\*/g, "").trim();

function veredicto(texto) {
  const lineas = texto.split("\n").filter((l) => limpiar(l) !== "");
  const dice = lineas.find((l) => /veredicto/i.test(l));
  const sinTitulo = lineas.find((l) => !l.trimStart().startsWith("#"));
  return limpiar(dice ?? sinTitulo ?? lineas[0] ?? "").slice(0, 300);
}

/** El archivo mas nuevo de una carpeta que empieza con `prefijo`, o null. */
async function ultimo(dir, prefijo) {
  try {
    const nombres = (await readdir(dir)).filter((n) => n.startsWith(prefijo) && n.endsWith(".md"));
    let mejor = null;
    for (const n of nombres) {
      const archivo = path.join(dir, n);
      const { mtimeMs } = await stat(archivo);
      if (!mejor || mtimeMs > mejor.mtimeMs) mejor = { archivo, mtimeMs };
    }
    return mejor;
  } catch {
    return null;
  }
}

async function informes() {
  const lista = [];
  for (const [tema, tipo] of Object.entries(TEMAS)) {
    const u = await ultimo(path.join(REVISION, tema), "informe-");
    if (!u) continue;
    const texto = await readFile(u.archivo, "utf8");
    lista.push({ tema, tipo, archivo: path.relative(RAIZ, u.archivo), mtimeMs: u.mtimeMs, veredicto: veredicto(texto) });
  }
  return lista;
}

async function resumen() {
  const u = await ultimo(path.join(REVISION, "oficina"), "resumen-");
  if (!u) return null;
  const texto = await readFile(u.archivo, "utf8");
  return { archivo: path.relative(RAIZ, u.archivo), mtimeMs: u.mtimeMs, veredicto: veredicto(texto) };
}

let nocturna = { programada: false, revisado: 0 };
function revisarCron() {
  if (Date.now() - nocturna.revisado < 60_000) return;
  nocturna.revisado = Date.now();
  execFile("crontab", ["-l"], (error, salida) => {
    const linea = error ? "" : salida.split("\n").find((l) => l.includes("oficina-nocturna.sh") && !l.trim().startsWith("#"));
    nocturna = { ...nocturna, programada: Boolean(linea), linea: linea?.trim() };
  });
}

async function estado() {
  revisarCron();
  let sesion = null;
  try {
    sesion = JSON.parse(await readFile(ESTADO, "utf8"));
  } catch {
    // Todavia no hubo una sesion con el panel cargado.
  }
  return {
    ahora: Date.now(),
    sesion,
    informes: await informes(),
    resumen: await resumen(),
    nocturna: { programada: nocturna.programada, linea: nocturna.linea },
  };
}

function responder(res, codigo, tipo, cuerpo) {
  res.writeHead(codigo, {
    "content-type": `${tipo}; charset=utf-8`,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(cuerpo);
}

const servidor = createServer(async (req, res) => {
  // Solo para esta PC: corta pedidos con otro Host (DNS rebinding).
  const host = (req.headers.host ?? "").replace(/:\d+$/, "");
  if (host !== "localhost" && host !== "127.0.0.1") return responder(res, 403, "text/plain", "Solo desde esta PC.");
  if (req.method !== "GET") return responder(res, 405, "text/plain", "Solo lectura.");
  const url = new URL(req.url ?? "/", "http://localhost");
  try {
    if (url.pathname === "/") return responder(res, 200, "text/html", await readFile(PAGINA, "utf8"));
    if (url.pathname === "/estado.json") return responder(res, 200, "application/json", JSON.stringify(await estado()));
    if (url.pathname === "/informe") {
      const tema = url.searchParams.get("tema") ?? "";
      const u =
        tema === "oficina"
          ? await ultimo(path.join(REVISION, "oficina"), "resumen-")
          : Object.hasOwn(TEMAS, tema)
            ? await ultimo(path.join(REVISION, tema), "informe-")
            : null;
      if (!u) return responder(res, 404, "text/plain", "Todavia no hay informe.");
      return responder(res, 200, "text/plain", await readFile(u.archivo, "utf8"));
    }
    return responder(res, 404, "text/plain", "No existe.");
  } catch (error) {
    return responder(res, 500, "text/plain", `Error: ${error.message}`);
  }
});

servidor.listen(PUERTO, "127.0.0.1", () => {
  console.log(`Oficina de agentes en http://localhost:${PUERTO}`);
});
