// Piezas de interfaz que se reutilizan en todo el dashboard

export const GRUPOS = {
  recomendada: { nombre: "Recomendada", color: "#00b894" },
  inactividad: { nombre: "Excluida por inactividad", color: "#f47230" },
  python: { nombre: "Excluida por Python", color: "#257de0" },
};

const numero = new Intl.NumberFormat("es-EC", { maximumFractionDigits: 1 });
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function esc(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function num(valor) {
  return valor === null || valor === undefined ? "—" : numero.format(valor);
}

export function conSigno(valor) {
  if (valor === null || valor === undefined) return "—";
  return (valor > 0 ? "+" : "") + numero.format(valor);
}

// "2026-11-19" -> "19-nov-2026"
export function fecha(iso) {
  if (!iso) return "—";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${Number(d)}-${MESES[Number(m) - 1]}-${a}`;
}

export function fechaHora(iso) {
  if (!iso) return "—";
  return `${fecha(iso)} ${iso.slice(11, 16)}`;
}

export function lista(nombres) {
  if (!nombres.length) return "";
  if (nombres.length === 1) return nombres[0];
  return nombres.slice(0, -1).join(", ") + " y " + nombres[nombres.length - 1];
}

export function tarjetaKpi({ nombre, valor, unidad = "", detalle }) {
  return `
    <div class="kpi">
      <div class="nombre">${esc(nombre)}</div>
      <div class="valor">${esc(valor)}${unidad ? ` <small>${esc(unidad)}</small>` : ""}</div>
      <div class="detalle">${esc(detalle)}</div>
    </div>`;
}

export function mini(nombre, valor, destacado = false) {
  return `
    <div class="mini${destacado ? " destacado" : ""}">
      <div class="nombre">${esc(nombre)}</div>
      <div class="valor">${esc(valor)}</div>
    </div>`;
}

export function etiquetaGrupo(grupo) {
  const g = GRUPOS[grupo];
  return `<span class="etiqueta"><i style="background:${g.color}"></i>${esc(g.nombre)}</span>`;
}

export function leyenda(elementos) {
  return elementos
    .map((e) => `<span><i style="background:${e.color}"></i>${esc(e.nombre)}</span>`)
    .join("");
}

export function vacio(mensaje) {
  return `<div class="vacio">${esc(mensaje)}</div>`;
}

// Dibuja una tabla. columnas: [{titulo, valor(fila) -> html, num}]
export function tabla(el, columnas, filas, { marcar, alElegir, elegida } = {}) {
  if (!filas.length) {
    el.innerHTML = `<tbody><tr><td>${vacio("No hay registros con los filtros actuales.")}</td></tr></tbody>`;
    return;
  }
  const cabecera = columnas.map((c) => `<th>${esc(c.titulo)}</th>`).join("");
  const cuerpo = filas.map((f, i) => {
    const clases = [marcar && marcar(f) ? "marcada" : "", elegida && elegida(f) ? "elegida" : ""].join(" ");
    const celdas = columnas.map((c) => `<td class="${c.num ? "num" : ""}">${c.valor(f)}</td>`).join("");
    return `<tr class="${clases}" data-i="${i}">${celdas}</tr>`;
  }).join("");
  el.innerHTML = `<thead><tr>${cabecera}</tr></thead><tbody>${cuerpo}</tbody>`;
  if (alElegir) {
    el.querySelectorAll("tbody tr").forEach((tr) =>
      tr.addEventListener("click", () => alElegir(filas[Number(tr.dataset.i)])));
  }
}
