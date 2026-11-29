"""API del dashboard. Lee PostgreSQL y entrega JSON al frontend."""
import re
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path

import psycopg2
from flask import Flask, jsonify, request, send_from_directory

import consultas as q
from db import consultar

CARPETA_FRONT = Path(__file__).resolve().parent.parent / "frontend"
GRUPOS = {"todas", "recomendada", "inactividad", "python"}

app = Flask(__name__, static_folder=str(CARPETA_FRONT), static_url_path="")


class ParametroInvalido(Exception):
    pass


def limpiar(valor):
    """Convierte fechas y decimales para que se puedan enviar como JSON."""
    if isinstance(valor, list):
        return [limpiar(v) for v in valor]
    if isinstance(valor, dict):
        return {k: limpiar(v) for k, v in valor.items()}
    if isinstance(valor, (date, datetime)):
        return valor.isoformat()
    if isinstance(valor, Decimal):
        return float(valor)
    return valor


def escenarios():
    return {e["escenario"]: e for e in consultar(q.ESCENARIOS)}


def leer_parametros():
    """Lee y valida los filtros y umbrales que llegan en la URL."""
    todos = escenarios()
    esc = request.args.get("escenario", "base")
    if esc not in todos:
        raise ParametroInvalido(f"El escenario '{esc}' no existe.")
    original = todos[esc]

    try:
        umbral = int(request.args.get("umbral_dias", original["umbral_dias"]))
    except ValueError:
        raise ParametroInvalido("El umbral de días debe ser un número entero.")
    if not 0 <= umbral <= 10000:
        raise ParametroInvalido("El umbral de días debe estar entre 0 y 10000.")

    python = request.args.get("python_lab", original["python_lab"])
    if not re.fullmatch(r"3\.\d{1,2}", python):
        raise ParametroInvalido("La versión de Python debe tener la forma 3.x")

    estado = request.args.get("estado", "todos")
    grupo = request.args.get("grupo", "todas")
    if grupo not in GRUPOS:
        raise ParametroInvalido(f"El grupo '{grupo}' no existe.")

    return {
        "escenario": esc, "umbral": umbral, "python": python,
        "estado": estado, "grupo": grupo,
        "libreria": request.args.get("libreria", ""),
    }, todos


@app.errorhandler(ParametroInvalido)
def error_parametro(e):
    return jsonify({"error": str(e)}), 400


@app.errorhandler(psycopg2.Error)
def error_base(e):
    app.logger.error("Error de PostgreSQL: %s", e)
    return jsonify({"error": "No se pudo consultar PostgreSQL. Revise que la base esté encendida."}), 503


@app.get("/")
def inicio():
    return send_from_directory(CARPETA_FRONT, "index.html")


@app.get("/api/opciones")
def opciones():
    """Datos para llenar los selectores del dashboard."""
    rango = consultar(q.RANGO_PYTHON)[0]
    versiones_python = [f"3.{m}" for m in range(rango["menor"], rango["mayor"] + 2)]
    return jsonify(limpiar({
        "escenarios": list(escenarios().values()),
        "estados": [f["estado_desarrollo"] for f in consultar(q.ESTADOS)],
        "versiones_python": versiones_python,
    }))


@app.get("/api/dashboard")
def dashboard():
    """Indicadores, entidades, simulación y tendencia con los filtros activos."""
    p, todos = leer_parametros()
    original = todos[p["escenario"]]

    p_kpi = {**p, "escenarios": list({p["escenario"], "base"})}
    kpis = {f["escenario"]: f for f in consultar(q.KPIS, p_kpi)}
    vacio = {"evaluadas": 0, "recomendadas": 0, "cumplimiento": None, "dias_medios_recomendadas": None}
    actual = kpis.get(p["escenario"], vacio)
    base = kpis.get("base", vacio)
    variacion = actual["recomendadas"] - base["recomendadas"]
    variacion_pct = round(100 * variacion / base["recomendadas"], 1) if base["recomendadas"] else None

    p_esc = {**p, "escenarios": [p["escenario"]]}
    return jsonify(limpiar({
        "escenario": original,
        "parametros": {
            "umbral_dias": p["umbral"], "python_lab": p["python"],
            "umbral_original": original["umbral_dias"], "python_original": original["python_lab"],
            "estado": p["estado"], "grupo": p["grupo"],
            "es_simulacion": p["umbral"] != original["umbral_dias"] or p["python"] != original["python_lab"],
        },
        "kpis": {
            **actual,
            "recomendadas_base": base["recomendadas"],
            "variacion_vs_base": variacion,
            "variacion_vs_base_pct": variacion_pct,
        },
        "entidades": consultar(q.ENTIDADES, p_esc),
        "simulacion": consultar(q.SIMULACION, {**p_esc, "estado": "todos", "grupo": "todas"})[0],
        "tendencia": consultar(q.TENDENCIA, p_esc),
        "consultado_en": datetime.now().isoformat(timespec="seconds"),
    }))


@app.get("/api/comparacion")
def comparacion():
    """Base frente a una variante, con los mismos umbrales."""
    p, todos = leer_parametros()
    variante = request.args.get("variante", "prueba1_cambia")
    if variante not in todos or variante == "base":
        raise ParametroInvalido("La variante debe ser un escenario distinto de la base.")
    params = {**p, "escenarios": ["base", variante], "variante": variante,
              "estado": "todos", "grupo": "todas"}
    return jsonify(limpiar({
        "variante": todos[variante],
        "filas": consultar(q.COMPARACION, params),
        "limpieza": consultar(q.LIMPIEZA, params),
        "efecto_duplicados": consultar(q.EFECTO_DUPLICADOS, params),
    }))


@app.get("/api/librerias/<clave>")
def libreria(clave):
    """Detalle de una librería: su fila y su historial de versiones."""
    p, _ = leer_parametros()
    p["libreria"] = clave
    p_esc = {**p, "escenarios": [p["escenario"]], "estado": "todos", "grupo": "todas"}
    fila = [f for f in consultar(q.ENTIDADES, p_esc) if f["clave"] == clave]
    if not fila:
        return jsonify({"error": f"No hay datos de '{clave}' en este escenario."}), 404
    return jsonify(limpiar({
        "libreria": fila[0],
        "versiones": consultar(q.VERSIONES_LIBRERIA, p),
    }))


if __name__ == "__main__":
    app.run(debug=False, port=5000)
