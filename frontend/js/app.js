// Controla el estado del dashboard: filtros, simulador, selección y dibujo de cada parte
import { pedir } from "./api.js";
import {
  GRUPOS, esc, num, conSigno, fecha, fechaHora, lista,
  tarjetaKpi, mini, etiquetaGrupo, leyenda, vacio, tabla,
} from "./componentes.js";
import {
  barrasActividad, dispersionRegla, barrasEscenarios, lineaTendencia, mostrarVacio,
} from "./graficos.js";

const $ = (id) => document.getElementById(id);

const estado = {
  escenario: "base",
  estado: "todos",
  grupo: "todas",
  umbral: null,
  python: null,
  libreria: "",
  variante: "prueba1_cambia",
};
let escenarios = {};

// ---------- Carga de datos ----------

function parametros() {
  return {
    escenario: estado.escenario,
    estado: estado.estado,
    grupo: estado.grupo,
    umbral_dias: estado.umbral,
    python_lab: estado.python,
  };
}

async function iniciar() {
  try {
    const op = await pedir("/api/opciones");
    escenarios = Object.fromEntries(op.escenarios.map((e) => [e.escenario, e]));
    const opcEsc = op.escenarios.map((e) => `<option value="${e.escenario}">${e.orden} · ${esc(e.titulo)}</option>`).join("");
    $("f-escenario").innerHTML = opcEsc;
    $("s-escenario").innerHTML = opcEsc;
    $("f-estado").innerHTML = `<option value="todos">Todos</option>` +
      op.estados.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("");
    $("s-python").innerHTML = op.versiones_python.map((v) => `<option value="${v}">Python ${v}</option>`).join("");
    usarUmbralesOriginales();
    await cargar();
  } catch (e) {
    mostrarError(e.message, iniciar);
  }
}

async function cargar() {
  document.body.classList.add("esperando");
  $("cargando").classList.remove("oculto");
  try {
    const [dash, comp, ficha] = await Promise.all([
      pedir("/api/dashboard", { ...parametros(), libreria: estado.libreria }),
      pedir("/api/comparacion", { ...parametros(), variante: estado.variante }),
      estado.libreria ? pedir(`/api/librerias/${encodeURIComponent(estado.libreria)}`, parametros()) : null,
    ]);
    // Si la librería elegida ya no está en el filtro, se vuelve a la vista general
    if (estado.libreria && !dash.entidades.some((e) => e.clave === estado.libreria)) {
      estado.libreria = "";
      return cargar();
    }
    ocultarError();
    dibujar(dash, comp, ficha);
  } catch (e) {
    mostrarError(e.message, cargar);
  } finally {
    document.body.classList.remove("esperando");
    $("cargando").classList.add("oculto");
  }
}

function mostrarError(mensaje, reintentar) {
  const aviso = $("aviso-error");
  aviso.innerHTML = `<strong>No se pudieron cargar los datos.</strong> ${esc(mensaje)}
    <button class="boton secundario" type="button">Reintentar</button>`;
  aviso.querySelector("button").onclick = reintentar;
  aviso.classList.remove("oculto");
}

function ocultarError() {
  $("aviso-error").classList.add("oculto");
}

function usarUmbralesOriginales() {
  const original = escenarios[estado.escenario];
  estado.umbral = original.umbral_dias;
  estado.python = original.python_lab;
}

// ---------- Dibujo ----------

function dibujar(d, comp, ficha) {
  sincronizarControles(d);
  dibujarMeta(d);
  dibujarFiltrosActivos(d);
  dibujarLectura(d);
  dibujarKpis(d);
  dibujarGraficos(d);
  dibujarSimulador(d);
  dibujarComparacion(comp);
  dibujarDetalle(d, ficha);
  dibujarTabla(d);
  dibujarPie(d);
}

function sincronizarControles(d) {
  $("f-escenario").value = estado.escenario;
  $("s-escenario").value = estado.escenario;
  $("f-estado").value = estado.estado;
  $("f-grupo").value = estado.grupo;
  $("s-umbral").value = d.parametros.umbral_dias;
  $("s-umbral-valor").textContent = num(d.parametros.umbral_dias);
  $("s-python").value = d.parametros.python_lab;
  document.querySelectorAll(".pestana").forEach((b) =>
    b.classList.toggle("activa", b.dataset.variante === estado.variante));
}

function dibujarMeta(d) {
  const e = d.escenario;
  $("meta").textContent =
    `Escenario activo: ${e.orden} · ${e.titulo} · Datos de PyPI al ${fecha(e.fecha_corte)} · ` +
    `Cargados en PostgreSQL: ${fechaHora(e.cargado_en)} · Última consulta: ${d.consultado_en.slice(11)}`;
}

function dibujarFiltrosActivos(d) {
  const p = d.parametros;
  const nombreGrupo = { todas: "todas", recomendada: "recomendadas",
    inactividad: "excluidas por inactividad", python: "excluidas por Python" }[p.grupo];
  const chips = [
    `Escenario: ${d.escenario.titulo}`,
    `Estado: ${p.estado === "todos" ? "todos" : p.estado}`,
    `Grupo: ${nombreGrupo}`,
  ].map((t) => `<span class="chip">${esc(t)}</span>`);
  const umbrales = `Regla: ≤ ${num(p.umbral_dias)} días y Python ≤ ${p.python_lab}`;
  chips.push(p.es_simulacion
    ? `<span class="chip sim">${esc(umbrales)} (simulación)</span>`
    : `<span class="chip">${esc(umbrales)} (originales)</span>`);
  if (estado.libreria) {
    const lib = d.entidades.find((e) => e.clave === estado.libreria);
    chips.push(`<span class="chip">Librería: ${esc(lib ? lib.nombre : estado.libreria)}</span>`);
  }
  $("filtros-activos").innerHTML = chips.join("");
}

// Prueba de los cinco segundos: qué pasa, qué requiere atención y dónde seguir
function dibujarLectura(d) {
  const ent = d.entidades;
  const p = d.parametros;
  if (!ent.length) {
    $("lectura").innerHTML = `
      <p class="principal">No hay librerías con estos filtros.</p>
      <p>Cambie el estado o el grupo, o use <strong>Restablecer todo</strong> para volver a la vista general.</p>`;
    return;
  }
  const rec = ent.filter((e) => e.grupo === "recomendada");
  const inact = ent.filter((e) => e.grupo === "inactividad");
  const py = ent.filter((e) => e.grupo === "python");
  const fuera = [];
  if (inact.length) fuera.push(`${inact.length} por llevar más de ${num(p.umbral_dias)} días sin versión (${lista(inact.map((e) => e.nombre))})`);
  if (py.length) fuera.push(`${py.length} por el Python que pide (${lista(py.map((e) => e.nombre))})`);
  const primera = rec[0];
  $("lectura").innerHTML = `
    <p class="principal">${rec.length} de ${ent.length} librerías cumplen la regla en el escenario «${esc(d.escenario.titulo)}».</p>
    ${fuera.length ? `<p>Quedan fuera ${esc(fuera.join(" y "))}.</p>` : ""}
    ${primera ? `<p>Revise primero <strong>${esc(primera.nombre)}</strong>: ${num(primera.versiones_24m)} versiones en 2 años y la última hace ${num(primera.dias_sin_version)} días.</p>` : ""}
    ${p.es_simulacion ? `<p class="sim">Está viendo una simulación. Los umbrales originales son ${num(p.umbral_original)} días y Python ${p.python_original}.</p>` : ""}
    <p class="nota">Más abajo puede simular otros umbrales, comparar escenarios y ver el detalle de cada librería.</p>`;
}

function dibujarKpis(d) {
  const k = d.kpis;
  const esBase = d.escenario.escenario === "base";
  const pct = k.variacion_vs_base_pct === null ? "" : ` (${conSigno(k.variacion_vs_base_pct)} %)`;
  $("kpis").innerHTML = [
    tarjetaKpi({ nombre: "Librerías evaluadas", valor: num(k.evaluadas),
      detalle: "con datos en las dos fuentes" }),
    tarjetaKpi({ nombre: "Recomendadas", valor: num(k.recomendadas),
      detalle: "cumplen actividad y Python" }),
    tarjetaKpi({ nombre: "Cumplimiento", valor: k.cumplimiento === null ? "—" : num(k.cumplimiento), unidad: k.cumplimiento === null ? "" : "%",
      detalle: "recomendadas ÷ evaluadas" }),
    tarjetaKpi({ nombre: "Días medios sin versión", valor: num(k.dias_medios_recomendadas), unidad: k.dias_medios_recomendadas === null ? "" : "días",
      detalle: "promedio de las recomendadas · menos es mejor" }),
    tarjetaKpi({ nombre: "Variación vs. base", valor: conSigno(k.variacion_vs_base) + pct,
      detalle: esBase ? "está viendo la base" : `recomendadas: base ${k.recomendadas_base} → ahora ${k.recomendadas}` }),
  ].join("");
}

function elegir(clave) {
  estado.libreria = clave;
  cargar().then(() => $("detalle").scrollIntoView({ behavior: "smooth", block: "start" }));
}

function dibujarGraficos(d) {
  const p = d.parametros;
  $("leyenda-grupos").innerHTML = leyenda(Object.values(GRUPOS));
  if (!d.entidades.length) {
    mostrarVacio("g-barras", "No hay librerías con estos filtros.");
    mostrarVacio("g-dispersion", "No hay librerías con estos filtros.");
    $("nota-dispersion").textContent = "";
    return;
  }
  barrasActividad(d.entidades, p.umbral_dias, elegir);
  const sinPython = d.entidades.filter((e) => !e.python_minimo);
  if (d.entidades.length === sinPython.length) {
    mostrarVacio("g-dispersion", "Las librerías filtradas no declaran Python mínimo.");
  } else {
    dispersionRegla(d.entidades, p.umbral_dias, p.python_lab, elegir);
  }
  $("nota-dispersion").textContent = sinPython.length
    ? `${lista(sinPython.map((e) => e.nombre))} no aparece porque no declara Python mínimo en PyPI.`
    : "";
}

function dibujarSimulador(d) {
  const s = d.simulacion;
  const p = d.parametros;
  const dif = s.seleccion_simulada - s.seleccion_original;
  $("resultado-sim").innerHTML = `
    <div class="numeros">
      ${mini("Selección original", num(s.seleccion_original))}
      ${mini("Selección simulada", num(s.seleccion_simulada), true)}
      ${mini("Diferencia", conSigno(dif))}
    </div>
    <div class="cambios">
      <div><strong>Entran a la recomendación</strong>${s.entran.length ? esc(lista(s.entran)) : "Ninguna"}</div>
      <div><strong>Salen de la recomendación</strong>${s.salen.length ? esc(lista(s.salen)) : "Ninguna"}</div>
    </div>
    <p class="nota">Original: regla del escenario con ${num(p.umbral_original)} días y Python ${p.python_original}.
      Simulada: ${num(p.umbral_dias)} días y Python ${p.python_lab}. Se cuentan todas las librerías del escenario.</p>`;
}

function dibujarComparacion(c) {
  const filas = c.filas;
  const entro = filas.filter((f) => f.cambio === "entró").map((f) => f.nombre);
  const salio = filas.filter((f) => f.cambio === "salió").map((f) => f.nombre);
  const movio = filas.filter((f) => f.cambio === "cambió de posición").map((f) => f.nombre);
  let resumen;
  if (!entro.length && !salio.length && !movio.length) {
    resumen = "La decisión se conserva: ninguna librería entra, sale ni cambia de puesto.";
  } else {
    const partes = [];
    if (entro.length) partes.push(`Entra ${lista(entro)}`);
    if (salio.length) partes.push(`Sale ${lista(salio)}`);
    if (movio.length) partes.push(`Cambia de puesto ${lista(movio)}`);
    resumen = `La decisión cambia. ${partes.join(". ")}.`;
  }
  $("resumen-comp").textContent = resumen;

  $("leyenda-comp").innerHTML = leyenda([
    { nombre: "Base", color: "#a3adba" },
    { nombre: c.variante.titulo, color: "#334155" },
  ]);
  barrasEscenarios(filas, c.variante.titulo);

  const lb = c.limpieza.find((l) => l.escenario === "base");
  const lv = c.limpieza.find((l) => l.escenario !== "base");
  const efecto = c.efecto_duplicados.map((e) =>
    `<p><strong>${esc(e.clave)}</strong>: ${e.v24_sin_limpieza} versiones en 24 meses sin limpiar y ${e.v24_con_limpieza} después de limpiar. La limpieza evita contar dos veces la misma versión.</p>`).join("");
  $("limpieza").innerHTML = `
    ${mini("Filas leídas", `${num(lb.filas_antes)} → ${num(lv.filas_antes)}`)}
    ${mini("Duplicados", `${num(lb.duplicados)} → ${num(lv.duplicados)}`)}
    ${mini("Filas limpias", `${num(lb.filas_despues)} → ${num(lv.filas_despues)}`)}
    ${efecto || "<p>Esta variante no tiene registros duplicados.</p>"}`;

  const flecha = (a, b) => (a === b ? num(a) : `${num(a)} → <strong>${num(b)}</strong>`);
  tabla($("t-comparacion"), [
    { titulo: "Librería", valor: (f) => esc(f.nombre) },
    { titulo: "Puesto", valor: (f) => flecha(f.prioridad_base, f.prioridad_variante), num: true },
    { titulo: "Días sin versión", valor: (f) => flecha(f.dias_base, f.dias_variante), num: true },
    { titulo: "Versiones 24 m", valor: (f) => flecha(f.v24_base, f.v24_variante), num: true },
    { titulo: "Cambio", valor: (f) => esc(f.cambio) },
  ], filas, { marcar: (f) => f.cambio !== "sin cambio" || f.cambio_valores });
}

function dibujarDetalle(d, ficha) {
  const n = d.entidades.length;
  if (!n) {
    $("ruta").innerHTML = "";
    $("ayuda-tendencia").textContent = "";
    mostrarVacio("g-tendencia", "No hay librerías con estos filtros.");
    $("ficha").innerHTML = "";
    $("btn-general").classList.add("oculto");
    return;
  }
  const corte = fecha(d.escenario.fecha_corte);
  if (!ficha) {
    $("ruta").innerHTML = `<strong>Vista general:</strong> ${n} librerías del filtro`;
    $("ayuda-tendencia").textContent =
      `Suma de versiones estables por año de las librerías filtradas. El último año llega hasta el ${corte}.`;
    lineaTendencia(d.tendencia, "Librerías filtradas");
    $("btn-general").classList.add("oculto");
    $("ficha").innerHTML = vacio("Haga clic en una librería de la tabla o de los gráficos para ver su historial de versiones.");
    return;
  }
  const l = ficha.libreria;
  $("ruta").innerHTML = `Vista general (${n} librerías) › <strong>${esc(l.nombre)}</strong>`;
  $("ayuda-tendencia").textContent =
    `Versiones estables de ${l.nombre} por año. El último año llega hasta el ${corte}.`;
  lineaTendencia(d.tendencia, l.nombre);
  $("btn-general").classList.remove("oculto");

  $("ficha").innerHTML = `
    <div class="ficha">
      <h3>${esc(l.nombre)} ${etiquetaGrupo(l.grupo)}</h3>
      <dl>
        <dt>Puesto</dt><dd>${l.prioridad ? num(l.prioridad) : "Sin puesto"}</dd>
        <dt>Motivo</dt><dd>${esc(l.motivo || "Cumple las dos condiciones")}</dd>
        <dt>Días sin versión</dt><dd>${num(l.dias_sin_version)}</dd>
        <dt>Última versión estable</dt><dd>${fecha(l.fecha_ultima)}</dd>
        <dt>Python mínimo</dt><dd>${l.python_minimo || "No lo declara"}</dd>
        <dt>Versiones en 24 meses</dt><dd>${num(l.versiones_24m)} de ${num(l.versiones_total)} estables</dd>
        <dt>Estado de desarrollo</dt><dd>${esc(l.estado_desarrollo)}</dd>
      </dl>
      <div class="tabla-scroll"><table class="tabla" id="t-versiones"></table></div>
    </div>`;
  tabla($("t-versiones"), [
    { titulo: "Versión", valor: (v) => esc(v.version) },
    { titulo: "Fecha", valor: (v) => fecha(v.fecha) },
    { titulo: "Tipo", valor: (v) => (v.estable ? "Estable" : "Pre-release o retirada") },
    { titulo: "Duplicado", valor: (v) => (v.es_duplicado ? "Sí, se descarta" : "No") },
  ], ficha.versiones, { marcar: (v) => v.es_duplicado || !v.estable });
}

function dibujarTabla(d) {
  tabla($("t-detalle"), [
    { titulo: "Puesto", valor: (e) => (e.prioridad ? num(e.prioridad) : "—"), num: true },
    { titulo: "Librería", valor: (e) => `<strong>${esc(e.nombre)}</strong>` },
    { titulo: "Decisión", valor: (e) => etiquetaGrupo(e.grupo) },
    { titulo: "Días sin versión", valor: (e) => num(e.dias_sin_version), num: true },
    { titulo: "Python mínimo", valor: (e) => e.python_minimo || "—" },
    { titulo: "Versiones 24 m", valor: (e) => num(e.versiones_24m), num: true },
    { titulo: "Última versión", valor: (e) => fecha(e.fecha_ultima) },
    { titulo: "Estado", valor: (e) => esc(e.estado_desarrollo) },
    { titulo: "Frente a la regla original", valor: (e) =>
      ({ entra: "Entra con la simulación", sale: "Sale con la simulación", igual: "Sin cambio" }[e.cambio_simulacion]) },
  ], d.entidades, {
    marcar: (e) => e.cambio_simulacion !== "igual",
    elegida: (e) => e.clave === estado.libreria,
    alElegir: (e) => elegir(e.clave),
  });
}

function dibujarPie(d) {
  const e = d.escenario;
  $("pie").innerHTML = `
    <p><strong>Fuente:</strong> PyPI. Fichas HTML de cada proyecto (historial de versiones) y API JSON (Python mínimo y estado). Datos al ${fecha(e.fecha_corte)}.</p>
    <p><strong>Granularidad:</strong> una fila por librería y escenario. El gráfico por año y la ficha usan una fila por versión publicada.</p>
    <p><strong>Sin historial:</strong> ${esc(e.proyectos_sin_historial)}. PyPI respondió con una página de verificación y no se pudieron evaluar.</p>
    <p><strong>Escenario:</strong> ${esc(e.descripcion)}</p>`;
}

// ---------- Eventos ----------

$("f-escenario").addEventListener("change", (e) => cambiarEscenario(e.target.value));
$("s-escenario").addEventListener("change", (e) => cambiarEscenario(e.target.value));

function cambiarEscenario(valor) {
  estado.escenario = valor;
  if (valor !== "base") estado.variante = valor;
  cargar();
}

$("f-estado").addEventListener("change", (e) => { estado.estado = e.target.value; cargar(); });
$("f-grupo").addEventListener("change", (e) => { estado.grupo = e.target.value; cargar(); });
$("btn-actualizar").addEventListener("click", () => (escenarios.base ? cargar() : iniciar()));

$("btn-restablecer").addEventListener("click", () => {
  if (!escenarios.base) return iniciar();
  Object.assign(estado, { escenario: "base", estado: "todos", grupo: "todas", libreria: "", variante: "prueba1_cambia" });
  usarUmbralesOriginales();
  cargar();
});

let espera;
$("s-umbral").addEventListener("input", (e) => {
  $("s-umbral-valor").textContent = num(Number(e.target.value));
  clearTimeout(espera);
  espera = setTimeout(() => { estado.umbral = Number(e.target.value); cargar(); }, 300);
});
$("s-python").addEventListener("change", (e) => { estado.python = e.target.value; cargar(); });
$("btn-originales").addEventListener("click", () => { usarUmbralesOriginales(); cargar(); });

document.querySelectorAll(".pestana").forEach((b) =>
  b.addEventListener("click", () => { estado.variante = b.dataset.variante; cargar(); }));

$("btn-general").addEventListener("click", () => { estado.libreria = ""; cargar(); });

iniciar();
