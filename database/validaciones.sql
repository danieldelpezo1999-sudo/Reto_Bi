-- Reto BI · Consultas de validación
-- Estas consultas no usan el código del dashboard. Se escriben aparte, con
-- condiciones equivalentes, para comparar su resultado con lo que muestra la app.
-- Ejecutar con: psql -h localhost -p 5433 -U bi_user -d bi_database -f database/validaciones.sql


-- V1. Indicadores 1 a 4 por escenario (regla original: 365 días y Python 3.12)
SELECT escenario,
       COUNT(*)                                                    AS kpi1_evaluadas,
       COUNT(*) FILTER (WHERE decision = 'RECOMENDADA')            AS kpi2_recomendadas,
       ROUND(100.0 * COUNT(*) FILTER (WHERE decision = 'RECOMENDADA') / COUNT(*), 1)
                                                                   AS kpi3_cumplimiento_pct,
       ROUND(AVG(dias_sin_version) FILTER (WHERE decision = 'RECOMENDADA'), 1)
                                                                   AS kpi4_dias_medios
FROM decision_librerias
GROUP BY escenario
ORDER BY escenario;

-- V1b. KPI 5: variación de recomendadas de cada escenario frente a la base
SELECT e.escenario,
       COUNT(*) FILTER (WHERE e.decision = 'RECOMENDADA') AS recomendadas,
       (SELECT COUNT(*) FROM decision_librerias
         WHERE escenario = 'base' AND decision = 'RECOMENDADA') AS recomendadas_base,
       COUNT(*) FILTER (WHERE e.decision = 'RECOMENDADA')
         - (SELECT COUNT(*) FROM decision_librerias
             WHERE escenario = 'base' AND decision = 'RECOMENDADA') AS kpi5_variacion
FROM decision_librerias e
GROUP BY e.escenario
ORDER BY e.escenario;


-- V2. Los tres escenarios frente a lo que dio el reto ETL
-- Esperado: base y prueba2 recomiendan click, Werkzeug, Flask y MarkupSafe.
-- prueba1 agrega itsdangerous en el puesto 5.
SELECT escenario,
       string_agg(nombre || ' (' || prioridad || ')', ', ' ORDER BY prioridad) AS recomendadas_en_orden
FROM v_prioridad
WHERE decision = 'RECOMENDADA'
GROUP BY escenario
ORDER BY escenario;

-- V2b. Escenario 3: filas antes y después de quitar el duplicado
SELECT * FROM v_resumen_limpieza ORDER BY escenario;

-- V2c. Escenario 3: versiones de click en 24 meses con y sin limpieza
SELECT v.escenario,
       COUNT(*) FILTER (WHERE v.estable AND v.fecha > e.fecha_corte - e.ventana_dias
                          AND v.fecha <= e.fecha_corte)                      AS sin_limpieza,
       COUNT(*) FILTER (WHERE v.estable AND NOT v.es_duplicado
                          AND v.fecha > e.fecha_corte - e.ventana_dias
                          AND v.fecha <= e.fecha_corte)                      AS con_limpieza
FROM versiones_librerias v
JOIN escenarios e USING (escenario)
WHERE v.clave = 'click'
GROUP BY v.escenario
ORDER BY v.escenario;

-- V2d. La tabla de versiones da los mismos indicadores que decision_librerias
-- Esperado: 0 filas (ninguna diferencia)
SELECT d.escenario, d.clave, d.versiones_24m, x.v24, d.fecha_ultima, x.ultima
FROM decision_librerias d
JOIN (
    SELECT v.escenario, v.clave,
           COUNT(*) FILTER (WHERE v.fecha > e.fecha_corte - e.ventana_dias) AS v24,
           MAX(v.fecha) AS ultima
    FROM versiones_librerias v
    JOIN escenarios e USING (escenario)
    WHERE v.estable AND NOT v.es_duplicado AND v.fecha <= e.fecha_corte
    GROUP BY v.escenario, v.clave
) x USING (escenario, clave)
WHERE d.versiones_24m <> x.v24 OR d.fecha_ultima <> x.ultima;


-- V3. Simulador: escenario base con 730 días y Python 3.13
-- La versión de Python se compara como número: 3.10 es mayor que 3.9
SELECT nombre, dias_sin_version, python_minimo, versiones_24m
FROM decision_librerias
WHERE escenario = 'base'
  AND dias_sin_version <= 730
  AND python_minimo <> ''
  AND split_part(python_minimo, '.', 2)::int <= 13
ORDER BY versiones_24m DESC, dias_sin_version, clave;

-- V3b. Simulador: escenario base con 180 días y Python 3.12
SELECT nombre, dias_sin_version, python_minimo, versiones_24m
FROM decision_librerias
WHERE escenario = 'base'
  AND dias_sin_version <= 180
  AND python_minimo <> ''
  AND split_part(python_minimo, '.', 2)::int <= 12
ORDER BY versiones_24m DESC, dias_sin_version, clave;


-- V4. Filtros. Estado "4 - Beta" en la base
SELECT nombre, estado_desarrollo, decision
FROM decision_librerias
WHERE escenario = 'base' AND estado_desarrollo = '4 - Beta';

-- V4b. Grupo "excluidas por inactividad" en la base
SELECT nombre, dias_sin_version
FROM decision_librerias
WHERE escenario = 'base' AND dias_sin_version > 365
ORDER BY dias_sin_version;

-- V4c. Drill-down: versiones estables de Flask por año (últimos cinco años)
SELECT EXTRACT(YEAR FROM fecha)::int AS anio, COUNT(*) AS versiones
FROM versiones_librerias
WHERE escenario = 'base' AND clave = 'flask' AND estable AND NOT es_duplicado
  AND fecha <= DATE '2026-11-19' AND fecha >= DATE '2022-01-01'
GROUP BY 1
ORDER BY 1;


-- V5. Selección sin resultados: estado "4 - Beta" y grupo "recomendadas"
-- Esperado: 0 filas
SELECT nombre
FROM decision_librerias
WHERE escenario = 'base' AND estado_desarrollo = '4 - Beta' AND decision = 'RECOMENDADA';
