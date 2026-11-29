"""Consultas SQL del dashboard.

Todas las consultas reciben los umbrales como parámetros. La regla se vuelve a
calcular en cada consulta y nunca se modifica la información guardada.
"""

# Aplica la regla de decisión con los umbrales recibidos. Sirve para uno o
# varios escenarios a la vez. Termina en la tabla temporal "filtrada".
REGLA = """
WITH param AS (
    SELECT %(umbral)s::int AS umbral,
           %(python)s::text AS python_lab,
           string_to_array(%(python)s, '.')::int[] AS py
),
evaluada AS (
    SELECT d.*,
           d.dias_sin_version <= p.umbral AS sim_actividad,
           COALESCE(string_to_array(NULLIF(d.python_minimo, ''), '.')::int[] <= p.py, FALSE) AS sim_python,
           p.umbral, p.python_lab
    FROM decision_librerias d CROSS JOIN param p
    WHERE d.escenario = ANY(%(escenarios)s)
),
simulada AS (
    SELECT e.*,
           CASE WHEN sim_actividad AND sim_python THEN 'RECOMENDADA' ELSE 'NO RECOMENDADA' END AS decision_sim,
           CASE WHEN NOT sim_actividad THEN 'inactividad'
                WHEN NOT sim_python   THEN 'python'
                ELSE 'recomendada' END AS grupo,
           CASE WHEN NOT sim_actividad    THEN 'más de ' || umbral || ' días sin versión'
                WHEN python_minimo = ''   THEN 'sin dato de Python mínimo'
                WHEN NOT sim_python       THEN 'pide Python mayor a ' || python_lab
                ELSE '' END AS motivo_sim
    FROM evaluada e
),
priorizada AS (
    SELECT s.*,
           CASE WHEN decision_sim = 'RECOMENDADA' THEN
                ROW_NUMBER() OVER (PARTITION BY escenario, decision_sim
                                   ORDER BY versiones_24m DESC, dias_sin_version ASC, clave)
           END AS prioridad_sim,
           CASE WHEN decision = 'RECOMENDADA' THEN
                ROW_NUMBER() OVER (PARTITION BY escenario, decision
                                   ORDER BY versiones_24m DESC, dias_sin_version ASC, clave)
           END AS prioridad_original
    FROM simulada s
),
filtrada AS (
    SELECT * FROM priorizada
    WHERE (%(estado)s = 'todos' OR estado_desarrollo = %(estado)s)
      AND (%(grupo)s = 'todas' OR grupo = %(grupo)s)
)
"""

ESCENARIOS = """
SELECT escenario, orden, titulo, descripcion, fecha_corte, umbral_dias, python_lab,
       ventana_dias, proyectos_sin_historial, cargado_en
FROM escenarios
ORDER BY orden
"""

ESTADOS = """
SELECT DISTINCT estado_desarrollo FROM decision_librerias ORDER BY estado_desarrollo DESC
"""

# Rango de versiones de Python que tiene sentido simular
RANGO_PYTHON = """
SELECT MIN(split_part(python_minimo, '.', 2)::int) AS menor,
       MAX(split_part(python_minimo, '.', 2)::int) AS mayor
FROM decision_librerias
WHERE python_minimo <> ''
"""

ENTIDADES = REGLA + """
SELECT clave, nombre, estado_desarrollo, versiones_total, versiones_24m, fecha_ultima,
       dias_sin_version, python_minimo, sim_actividad AS cumple_actividad,
       sim_python AS cumple_python, decision_sim AS decision, grupo, motivo_sim AS motivo,
       prioridad_sim AS prioridad, decision AS decision_original,
       prioridad_original,
       CASE WHEN decision = 'NO RECOMENDADA' AND decision_sim = 'RECOMENDADA' THEN 'entra'
            WHEN decision = 'RECOMENDADA' AND decision_sim = 'NO RECOMENDADA' THEN 'sale'
            ELSE 'igual' END AS cambio_simulacion
FROM filtrada
WHERE escenario = %(escenario)s
ORDER BY prioridad_sim NULLS LAST, dias_sin_version, clave
"""

KPIS = REGLA + """
SELECT escenario,
       COUNT(*) AS evaluadas,
       COUNT(*) FILTER (WHERE decision_sim = 'RECOMENDADA') AS recomendadas,
       ROUND(100.0 * COUNT(*) FILTER (WHERE decision_sim = 'RECOMENDADA') / NULLIF(COUNT(*), 0), 1)
           AS cumplimiento,
       ROUND(AVG(dias_sin_version) FILTER (WHERE decision_sim = 'RECOMENDADA'), 1)
           AS dias_medios_recomendadas
FROM filtrada
GROUP BY escenario
"""

# Selección con los umbrales originales frente a la simulada (todo el escenario)
SIMULACION = REGLA + """
SELECT COUNT(*) FILTER (WHERE decision = 'RECOMENDADA')     AS seleccion_original,
       COUNT(*) FILTER (WHERE decision_sim = 'RECOMENDADA') AS seleccion_simulada,
       COALESCE(array_agg(nombre ORDER BY nombre) FILTER (
           WHERE decision = 'NO RECOMENDADA' AND decision_sim = 'RECOMENDADA'), '{}') AS entran,
       COALESCE(array_agg(nombre ORDER BY nombre) FILTER (
           WHERE decision = 'RECOMENDADA' AND decision_sim = 'NO RECOMENDADA'), '{}') AS salen
FROM priorizada
WHERE escenario = %(escenario)s
"""

# Versiones estables por año. Si llega una librería, solo esa (drill-down).
TENDENCIA = REGLA + """
, libs AS (
    SELECT clave FROM filtrada
    WHERE escenario = %(escenario)s
      AND (%(libreria)s = '' OR clave = %(libreria)s)
),
anios AS (
    SELECT generate_series(
               (SELECT MIN(EXTRACT(YEAR FROM fecha))::int FROM versiones_librerias
                WHERE escenario = %(escenario)s),
               (SELECT EXTRACT(YEAR FROM fecha_corte)::int FROM escenarios
                WHERE escenario = %(escenario)s)) AS anio
)
SELECT a.anio, COUNT(v.id) AS versiones
FROM anios a
LEFT JOIN versiones_librerias v
       ON EXTRACT(YEAR FROM v.fecha) = a.anio
      AND v.escenario = %(escenario)s
      AND v.estable AND NOT v.es_duplicado
      AND v.fecha <= (SELECT fecha_corte FROM escenarios WHERE escenario = %(escenario)s)
      AND v.clave IN (SELECT clave FROM libs)
GROUP BY a.anio
ORDER BY a.anio
"""

# Base frente a una variante, con los mismos umbrales para las dos
COMPARACION = REGLA + """
SELECT COALESCE(b.clave, v.clave) AS clave,
       COALESCE(b.nombre, v.nombre) AS nombre,
       b.dias_sin_version AS dias_base,     v.dias_sin_version AS dias_variante,
       b.versiones_24m    AS v24_base,      v.versiones_24m    AS v24_variante,
       b.fecha_ultima     AS fecha_base,    v.fecha_ultima     AS fecha_variante,
       b.decision_sim     AS decision_base, v.decision_sim     AS decision_variante,
       b.prioridad_sim    AS prioridad_base, v.prioridad_sim   AS prioridad_variante,
       CASE WHEN b.prioridad_sim IS NULL AND v.prioridad_sim IS NOT NULL THEN 'entró'
            WHEN b.prioridad_sim IS NOT NULL AND v.prioridad_sim IS NULL THEN 'salió'
            WHEN b.prioridad_sim <> v.prioridad_sim THEN 'cambió de posición'
            ELSE 'sin cambio' END AS cambio,
       (b.dias_sin_version IS DISTINCT FROM v.dias_sin_version
        OR b.versiones_24m IS DISTINCT FROM v.versiones_24m) AS cambio_valores
FROM (SELECT * FROM priorizada WHERE escenario = 'base') b
FULL JOIN (SELECT * FROM priorizada WHERE escenario = %(variante)s) v USING (clave)
ORDER BY v.prioridad_sim NULLS LAST, COALESCE(v.dias_sin_version, b.dias_sin_version)
"""

LIMPIEZA = """
SELECT escenario, filas_antes, duplicados, filas_despues
FROM v_resumen_limpieza
WHERE escenario IN ('base', %(variante)s)
"""

# Versiones en 24 meses contando o no los duplicados. Solo devuelve las que difieren.
EFECTO_DUPLICADOS = """
SELECT v.clave,
       COUNT(*) FILTER (WHERE v.estable AND v.fecha <= e.fecha_corte
                          AND v.fecha > e.fecha_corte - e.ventana_dias) AS v24_sin_limpieza,
       COUNT(*) FILTER (WHERE v.estable AND NOT v.es_duplicado AND v.fecha <= e.fecha_corte
                          AND v.fecha > e.fecha_corte - e.ventana_dias) AS v24_con_limpieza
FROM versiones_librerias v
JOIN escenarios e USING (escenario)
WHERE v.escenario = %(variante)s
GROUP BY v.clave
HAVING COUNT(*) FILTER (WHERE v.es_duplicado) > 0
"""

VERSIONES_LIBRERIA = """
SELECT version, fecha, etiquetas, estable, es_duplicado
FROM versiones_librerias
WHERE escenario = %(escenario)s AND clave = %(libreria)s
ORDER BY fecha DESC, id
"""
