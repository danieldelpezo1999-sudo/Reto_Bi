"""Genera database/datos.sql a partir de las copias locales del reto ETL.

Usa la misma lógica del notebook reto_etl_pallets.ipynb (extraer, limpiar,
agrupar, integrar y aplicar la regla). No descarga nada de internet.

Uso:
    python database/generar_datos.py <carpeta_del_reto_etl>

La carpeta debe tener datos/original y datos/escenarios/prueba1_cambia y
datos/escenarios/prueba2_duplicado, tal como quedaron en el reto ETL.
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from bs4 import BeautifulSoup

# Mismos parámetros del reto ETL
FECHA_CORTE = pd.Timestamp("2026-11-19")
UMBRAL_DIAS = 365
PYTHON_LAB = "3.12"
VENTANA_DIAS = 730

ESCENARIOS = [
    # (escenario, orden, titulo, descripcion, carpeta)
    ("base", 1, "Base",
     "Datos originales descargados de PyPI el 19-nov-2026 con la regla inicial.",
     "datos/original"),
    ("prueba1_cambia", 2, "Cambio que altera la decisión",
     "Copia de la base con la fecha de itsdangerous 2.2.0 cambiada al 16-abr-2026.",
     "datos/escenarios/prueba1_cambia"),
    ("prueba2_duplicado", 3, "Cambio que conserva la decisión",
     "Copia de la base con la versión 8.5.0 de click duplicada en el historial.",
     "datos/escenarios/prueba2_duplicado"),
]


def normalizar_nombre(nombre):
    return re.sub(r"[-_.]+", "-", str(nombre)).strip().lower()


def es_verificacion(texto):
    return "Client Challenge" in texto


def leer_versiones(html, slug):
    soup = BeautifulSoup(html, "html.parser")
    nombre = soup.select_one("h1.project-header__name").get_text(strip=True).rsplit(" ", 1)[0]
    filas = []
    for bloque in soup.select("div.release-timeline div.release"):
        etiquetas = [b.get_text(strip=True).lower() for b in bloque.select(".release__version .badge")]
        filas.append({
            "slug": slug,
            "nombre_html": nombre,
            "version": bloque.select_one(".release__version a").get_text(strip=True),
            "fecha": bloque.select_one("time")["datetime"][:10],
            "etiquetas": ", ".join(etiquetas),
        })
    return filas


def extraer(carpeta):
    """Fuente A (HTML) y fuente B (JSON) desde las copias locales."""
    html_inicial = (carpeta / "html" / "org_pallets.html").read_text(encoding="utf-8")
    soup = BeautifulSoup(html_inicial, "html.parser")
    slugs = [a["href"].rstrip("/").split("/")[-1] for a in soup.select("a.package-snippet")]
    filas_a, filas_b, sin_ficha = [], [], []
    for slug in slugs:
        html = (carpeta / "html" / f"proyecto_{slug}.html").read_text(encoding="utf-8")
        if es_verificacion(html):
            sin_ficha.append(slug)
        else:
            filas_a.extend(leer_versiones(html, slug))
        info = json.loads((carpeta / "json" / f"{slug}.json").read_text(encoding="utf-8"))["info"]
        estado = [c.split("::")[1].strip() for c in info["classifiers"]
                  if c.startswith("Development Status")]
        filas_b.append({
            "nombre_json": info["name"],
            "requires_python": info["requires_python"] or "",
            "estado_desarrollo": estado[0] if estado else "",
        })
    return pd.DataFrame(filas_a), pd.DataFrame(filas_b)


def es_estable(fila):
    pre = re.search(r"(a|b|rc|dev)\d*$", fila["version"]) is not None
    marcada = ("pre-release" in fila["etiquetas"]) or ("yanked" in fila["etiquetas"])
    return not (pre or marcada)


def marcar_versiones(df):
    """Una fila por versión leída del HTML, con su marca de duplicado y de estable."""
    d = df.copy()
    d["clave"] = d["nombre_html"].map(normalizar_nombre)
    d["fecha"] = pd.to_datetime(d["fecha"])
    d["es_duplicado"] = d.duplicated(subset=["clave", "version"], keep="first")
    d["estable"] = d.apply(es_estable, axis=1)
    return d


def agrupar(versiones):
    limpio = versiones[~versiones["es_duplicado"]]
    est = limpio[limpio["estable"] & (limpio["fecha"] <= FECHA_CORTE)].copy()
    est["reciente"] = est["fecha"] > FECHA_CORTE - pd.Timedelta(days=VENTANA_DIAS)
    g = est.groupby("clave").agg(
        nombre=("nombre_html", "first"),
        versiones_total=("version", "count"),
        versiones_24m=("reciente", "sum"),
        fecha_ultima=("fecha", "max"),
    ).reset_index()
    g["dias_sin_version"] = (FECHA_CORTE - g["fecha_ultima"]).dt.days
    g["versiones_24m"] = g["versiones_24m"].astype(int)
    return g


def preparar_b(df):
    d = df.copy()
    d["clave"] = d["nombre_json"].map(normalizar_nombre)
    d["python_minimo"] = d["requires_python"].str.extract(r">=\s*(\d+\.\d+)", expand=False).fillna("")
    return d


def tupla(v):
    return tuple(int(x) for x in v.split("."))


def aplicar_regla(df):
    d = df.copy()
    lab = tupla(PYTHON_LAB)
    d["cumple_actividad"] = d["dias_sin_version"] <= UMBRAL_DIAS
    d["cumple_python"] = d["python_minimo"].apply(lambda v: v != "" and tupla(v) <= lab)
    d["decision"] = np.where(d["cumple_actividad"] & d["cumple_python"], "RECOMENDADA", "NO RECOMENDADA")
    d["motivo"] = ""
    d.loc[~d["cumple_actividad"], "motivo"] = f"más de {UMBRAL_DIAS} días sin versión"
    d.loc[d["cumple_actividad"] & ~d["cumple_python"], "motivo"] = f"pide Python mayor a {PYTHON_LAB}"
    return d


def run_etl(carpeta):
    a_raw, b_raw = extraer(carpeta)
    versiones = marcar_versiones(a_raw)
    proy = agrupar(versiones)
    b = preparar_b(b_raw)
    union = proy.merge(b[["clave", "python_minimo", "estado_desarrollo"]], on="clave",
                       how="outer", validate="one_to_one", indicator=True)
    sin = sorted(union.loc[union["_merge"] != "both", "clave"].tolist())
    integrada = union[union["_merge"] == "both"].drop(columns="_merge").reset_index(drop=True)
    for c in ["versiones_total", "versiones_24m", "dias_sin_version"]:
        integrada[c] = integrada[c].astype(int)
    return aplicar_regla(integrada), versiones, sin


def sql_txt(v):
    if v is None or (isinstance(v, float) and np.isnan(v)):
        return "NULL"
    if isinstance(v, (bool, np.bool_)):
        return "TRUE" if v else "FALSE"
    if isinstance(v, (int, np.integer)):
        return str(int(v))
    if isinstance(v, pd.Timestamp):
        return f"'{v.date().isoformat()}'"
    return "'" + str(v).replace("'", "''") + "'"


ESQUEMA = """-- Reto BI · Respaldo de los datos y escenarios del reto ETL
-- Generado con database/generar_datos.py a partir de las copias locales de PyPI.
-- Borra y vuelve a crear las tablas y vistas que usa el dashboard.

DROP VIEW IF EXISTS v_resumen_limpieza;
DROP VIEW IF EXISTS v_prioridad;
DROP TABLE IF EXISTS versiones_librerias;
DROP TABLE IF EXISTS decision_librerias;
DROP TABLE IF EXISTS escenarios;

-- Un escenario por fila, con los umbrales originales de su regla
CREATE TABLE escenarios (
    escenario               VARCHAR(30) PRIMARY KEY,
    orden                   INTEGER NOT NULL,
    titulo                  VARCHAR(60) NOT NULL,
    descripcion             VARCHAR(200),
    fecha_corte             DATE NOT NULL,
    umbral_dias             INTEGER NOT NULL,
    python_lab              VARCHAR(10) NOT NULL,
    ventana_dias            INTEGER NOT NULL,
    proyectos_sin_historial VARCHAR(200),
    cargado_en              TIMESTAMP NOT NULL DEFAULT now()
);

-- Misma tabla del reto ETL: una fila por librería y escenario
CREATE TABLE decision_librerias (
    escenario          VARCHAR(30) NOT NULL REFERENCES escenarios(escenario),
    clave              VARCHAR(60) NOT NULL,
    nombre             VARCHAR(60),
    versiones_total    INTEGER,
    versiones_24m      INTEGER,
    fecha_ultima       DATE,
    dias_sin_version   INTEGER,
    python_minimo      VARCHAR(10),
    estado_desarrollo  VARCHAR(40),
    cumple_actividad   BOOLEAN,
    cumple_python      BOOLEAN,
    decision           VARCHAR(20),
    motivo             VARCHAR(60),
    PRIMARY KEY (escenario, clave)
);

-- Ajuste para el dashboard: una fila por versión leída del HTML (fuente A),
-- antes de la limpieza. es_duplicado marca la copia repetida (proyecto + versión).
CREATE TABLE versiones_librerias (
    id            SERIAL PRIMARY KEY,
    escenario     VARCHAR(30) NOT NULL REFERENCES escenarios(escenario),
    clave         VARCHAR(60) NOT NULL,
    version       VARCHAR(30) NOT NULL,
    fecha         DATE NOT NULL,
    etiquetas     VARCHAR(60),
    estable       BOOLEAN NOT NULL,
    es_duplicado  BOOLEAN NOT NULL
);
CREATE INDEX idx_versiones_esc_clave ON versiones_librerias (escenario, clave);
"""

VISTAS = """
-- Vista del reto ETL: orden de prioridad de las recomendadas
CREATE VIEW v_prioridad AS
SELECT escenario,
       CASE WHEN decision = 'RECOMENDADA' THEN
            ROW_NUMBER() OVER (PARTITION BY escenario, decision
                               ORDER BY versiones_24m DESC, dias_sin_version ASC, clave)
       END AS prioridad,
       nombre, decision, dias_sin_version, python_minimo, versiones_24m, motivo
FROM decision_librerias;

-- Filas de la fuente A antes y después de quitar duplicados, por escenario
CREATE VIEW v_resumen_limpieza AS
SELECT escenario,
       COUNT(*)                                  AS filas_antes,
       COUNT(*) FILTER (WHERE es_duplicado)      AS duplicados,
       COUNT(*) FILTER (WHERE NOT es_duplicado)  AS filas_despues
FROM versiones_librerias
GROUP BY escenario;
"""


def main():
    if len(sys.argv) < 2:
        print("Uso: python database/generar_datos.py <carpeta_del_reto_etl>")
        sys.exit(1)
    raiz = Path(sys.argv[1])
    salida = Path(__file__).with_name("datos.sql")
    partes = [ESQUEMA]

    for esc, orden, titulo, desc, carpeta in ESCENARIOS:
        res, versiones, sin = run_etl(raiz / carpeta)
        partes.append(f"\n-- Escenario {orden}: {esc}")
        partes.append(
            "INSERT INTO escenarios (escenario, orden, titulo, descripcion, fecha_corte, umbral_dias, "
            "python_lab, ventana_dias, proyectos_sin_historial) VALUES ("
            + ", ".join(sql_txt(v) for v in [esc, orden, titulo, desc, FECHA_CORTE, UMBRAL_DIAS,
                                             PYTHON_LAB, VENTANA_DIAS, ", ".join(sin)]) + ");")

        cols = ["clave", "nombre", "versiones_total", "versiones_24m", "fecha_ultima",
                "dias_sin_version", "python_minimo", "estado_desarrollo", "cumple_actividad",
                "cumple_python", "decision", "motivo"]
        filas = [f"({sql_txt(esc)}, " + ", ".join(sql_txt(f[c]) for c in cols) + ")"
                 for _, f in res.sort_values("clave").iterrows()]
        partes.append("INSERT INTO decision_librerias (escenario, " + ", ".join(cols) + ") VALUES\n"
                      + ",\n".join(filas) + ";")

        cols_v = ["clave", "version", "fecha", "etiquetas", "estable", "es_duplicado"]
        filas_v = [f"({sql_txt(esc)}, " + ", ".join(sql_txt(f[c]) for c in cols_v) + ")"
                   for _, f in versiones.iterrows()]
        partes.append("INSERT INTO versiones_librerias (escenario, " + ", ".join(cols_v) + ") VALUES\n"
                      + ",\n".join(filas_v) + ";")

        print(f"{esc}: {len(res)} librerías | {len(versiones)} versiones leídas | "
              f"{int(versiones['es_duplicado'].sum())} duplicados | recomendadas: "
              f"{res.loc[res.decision == 'RECOMENDADA', 'nombre'].tolist()}")

    partes.append(VISTAS)
    salida.write_text("\n".join(partes), encoding="utf-8")
    print("Archivo generado:", salida)


if __name__ == "__main__":
    main()
