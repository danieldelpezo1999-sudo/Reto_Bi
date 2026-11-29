// Gráficos con Chart.js. Cada función recibe los datos que ya calculó el backend.
import { GRUPOS, num } from "./componentes.js";

const Chart = window.Chart;
const TINTA = "#172033";
const TINTA_SUAVE = "#5b6576";
const REJILLA = "#eef1f5";

Chart.defaults.font.family = '"Segoe UI", system-ui, sans-serif';
Chart.defaults.color = TINTA_SUAVE;
Chart.defaults.animation.duration = 300;

const graficos = {};

// Dibuja las líneas de umbral (x y/o y) con su texto
const pluginUmbrales = {
  id: "umbrales",
  afterDatasetsDraw(chart, _args, opciones) {
    const { ctx, chartArea: area, scales } = chart;
    ctx.save();
    ctx.strokeStyle = TINTA;
    ctx.fillStyle = TINTA;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.font = "600 11px Segoe UI, system-ui, sans-serif";
    if (opciones.x !== undefined) {
      const x = scales.x.getPixelForValue(Math.max(opciones.x, scales.x.min));
      ctx.beginPath(); ctx.moveTo(x, area.top); ctx.lineTo(x, area.bottom); ctx.stroke();
      ctx.textAlign = x > area.right - 90 ? "right" : "left";
      ctx.fillText(opciones.textoX, x + (ctx.textAlign === "left" ? 5 : -5), area.bottom - 6);
    }
    if (opciones.y !== undefined) {
      const y = scales.y.getPixelForValue(opciones.y);
      ctx.beginPath(); ctx.moveTo(area.left, y); ctx.lineTo(area.right, y); ctx.stroke();
      ctx.textAlign = "right";
      ctx.fillText(opciones.textoY, area.right - 4, y - 5);
    }
    ctx.restore();
  },
};

// Escribe el nombre junto a cada punto de la dispersión
const pluginNombres = {
  id: "nombres",
  afterDatasetsDraw(chart, _args, opciones) {
    if (!opciones.activo) return;
    const { ctx } = chart;
    ctx.save();
    ctx.font = "12px Segoe UI, system-ui, sans-serif";
    ctx.fillStyle = TINTA;
    ctx.textBaseline = "middle";
    chart.data.datasets.forEach((ds, i) => {
      chart.getDatasetMeta(i).data.forEach((p, j) => {
        const texto = ds.data[j].nombre;
        const derecha = p.x + ctx.measureText(texto).width + 14 > chart.chartArea.right;
        ctx.textAlign = derecha ? "right" : "left";
        ctx.fillText(texto, p.x + (derecha ? -10 : 10), p.y - (ds.data[j].subir ? 12 : 0));
      });
    });
    ctx.restore();
  },
};

function pintar(id, config) {
  const lienzo = document.getElementById(id);
  const caja = lienzo.parentElement;
  caja.querySelector(".vacio")?.remove();
  lienzo.classList.remove("oculto");
  if (graficos[id]) graficos[id].destroy();
  graficos[id] = new Chart(lienzo, config);
}

export function mostrarVacio(id, mensaje) {
  const lienzo = document.getElementById(id);
  if (graficos[id]) { graficos[id].destroy(); delete graficos[id]; }
  lienzo.classList.add("oculto");
  const caja = lienzo.parentElement;
  caja.querySelector(".vacio")?.remove();
  caja.insertAdjacentHTML("beforeend", `<div class="vacio">${mensaje}</div>`);
}

const ejeLog = (titulo) => ({
  type: "logarithmic",
  min: 5,
  max: 10000,
  title: { display: true, text: titulo, color: TINTA_SUAVE },
  grid: { color: REJILLA },
  ticks: {
    callback: (v) => ([10, 100, 1000, 10000].includes(v) ? num(v) : ""),
  },
});

// 1. Barras ordenadas: días sin versión por librería
export function barrasActividad(entidades, umbral, alElegir) {
  const filas = [...entidades].sort((a, b) => a.dias_sin_version - b.dias_sin_version);
  pintar("g-barras", {
    type: "bar",
    data: {
      labels: filas.map((e) => e.nombre),
      datasets: [{
        data: filas.map((e) => e.dias_sin_version),
        backgroundColor: filas.map((e) => GRUPOS[e.grupo].color),
        borderRadius: 4,
        borderSkipped: "start",
        barThickness: 16,
      }],
    },
    options: {
      indexAxis: "y",
      maintainAspectRatio: false,
      scales: {
        x: ejeLog("Días sin versión estable"),
        y: { grid: { display: false }, ticks: { color: TINTA } },
      },
      plugins: {
        legend: { display: false },
        umbrales: { x: umbral, textoX: `Umbral: ${num(umbral)} días` },
        tooltip: {
          callbacks: {
            label: (c) => `${num(c.raw)} días sin versión · ${GRUPOS[filas[c.dataIndex].grupo].nombre}`,
          },
        },
      },
      onClick: (_e, elementos) => elementos.length && alElegir(filas[elementos[0].index].clave),
      onHover: (e, elementos) => { e.native.target.style.cursor = elementos.length ? "pointer" : "default"; },
    },
    plugins: [pluginUmbrales],
  });
}

// 2. Dispersión: días sin versión frente a Python mínimo (las dos variables de la regla)
export function dispersionRegla(entidades, umbral, pythonLab, alElegir) {
  const conPython = entidades.filter((e) => e.python_minimo);
  const menor = (v) => Number(v.split(".")[1]);
  // Si dos puntos quedan casi encima, el nombre del segundo sube un poco
  const vistos = [];
  const punto = (e) => {
    const p = { x: e.dias_sin_version, y: menor(e.python_minimo), nombre: e.nombre, clave: e.clave };
    p.subir = vistos.some((v) => v.y === p.y && Math.abs(Math.log10(v.x) - Math.log10(p.x)) < 0.15);
    vistos.push(p);
    return p;
  };
  const datasets = Object.entries(GRUPOS)
    .map(([clave, g]) => ({
      label: g.nombre,
      data: conPython.filter((e) => e.grupo === clave).map(punto),
      backgroundColor: g.color,
      borderColor: "#ffffff",
      borderWidth: 2,
      pointRadius: 8,
      pointHoverRadius: 10,
    }))
    .filter((d) => d.data.length);
  const ys = conPython.map((e) => menor(e.python_minimo)).concat(menor(pythonLab));

  pintar("g-dispersion", {
    type: "scatter",
    data: { datasets },
    options: {
      maintainAspectRatio: false,
      scales: {
        x: ejeLog("Días sin versión estable"),
        y: {
          min: Math.min(...ys) - 1,
          max: Math.max(...ys) + 1,
          title: { display: true, text: "Python mínimo que pide", color: TINTA_SUAVE },
          grid: { color: REJILLA },
          ticks: { stepSize: 1, callback: (v) => `3.${v}` },
        },
      },
      plugins: {
        legend: { position: "bottom", labels: { usePointStyle: true, boxWidth: 8, color: TINTA } },
        nombres: { activo: true },
        umbrales: {
          x: umbral, textoX: `${num(umbral)} días`,
          y: menor(pythonLab), textoY: `Python del laboratorio: ${pythonLab}`,
        },
        tooltip: {
          callbacks: {
            label: (c) => `${c.raw.nombre}: ${num(c.raw.x)} días · pide Python 3.${c.raw.y}`,
          },
        },
      },
      onClick: (_e, el) => {
        if (el.length) alElegir(datasets[el[0].datasetIndex].data[el[0].index].clave);
      },
      onHover: (e, el) => { e.native.target.style.cursor = el.length ? "pointer" : "default"; },
    },
    plugins: [pluginUmbrales, pluginNombres],
  });
}

// 3. Comparación de escenarios: días sin versión en la base y en la variante
export function barrasEscenarios(filas, tituloVariante) {
  pintar("g-escenarios", {
    type: "bar",
    data: {
      labels: filas.map((f) => f.nombre),
      datasets: [
        {
          label: "Base",
          data: filas.map((f) => f.dias_base),
          backgroundColor: "#a3adba",
          borderRadius: 4, borderSkipped: "start", barThickness: 9,
        },
        {
          label: tituloVariante,
          data: filas.map((f) => f.dias_variante),
          backgroundColor: "#334155",
          borderRadius: 4, borderSkipped: "start", barThickness: 9,
        },
      ],
    },
    options: {
      indexAxis: "y",
      maintainAspectRatio: false,
      scales: {
        x: ejeLog("Días sin versión estable"),
        y: { grid: { display: false }, ticks: { color: TINTA } },
      },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${num(c.raw)} días` } },
      },
    },
  });
}

// 4. Línea temporal: versiones estables por año
export function lineaTendencia(tendencia, etiqueta) {
  pintar("g-tendencia", {
    type: "line",
    data: {
      labels: tendencia.map((t) => t.anio),
      datasets: [{
        label: etiqueta,
        data: tendencia.map((t) => t.versiones),
        borderColor: "#334155",
        backgroundColor: "#334155",
        borderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 6,
        tension: 0,
      }],
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      scales: {
        x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 8 } },
        y: {
          beginAtZero: true,
          title: { display: true, text: "Versiones estables", color: TINTA_SUAVE },
          grid: { color: REJILLA },
          ticks: { precision: 0 },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (c) => `${num(c.raw)} versiones estables` } },
      },
    },
  });
}
