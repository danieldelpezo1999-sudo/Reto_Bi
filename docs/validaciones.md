# Validación de resultados

Cada dato del dashboard se comparó con una consulta SQL escrita aparte. Esas consultas están en `database/validaciones.sql` y no usan el código de la app. La salida completa de las consultas está en `validaciones_salida.txt`. Las capturas están en la carpeta `screenshots/`.

| # | Condición evaluada | Resultado esperado (SQL) | Resultado observado (dashboard) | Evidencia |
|---|---|---|---|---|
| 1 | KPI 1 a 4 en el escenario base | 8 evaluadas, 4 recomendadas, 50,0 %, 96,8 días | 8, 4, 50 %, 96,8 días | V1 · `02_parte_superior.png` |
| 2 | KPI 1 a 4 en el escenario 2 | 8, 5, 62,5 %, 120,8 días | 8, 5, 62,5 %, 120,8 días | V1 · `03_escenario2_kpis.png` |
| 3 | KPI 5 frente a la base | Base 0, escenario 2 +1, escenario 3 0 | Base 0 (0 %), escenario 2 +1 (+25 %), escenario 3 0 | V1b · `02` y `03` |
| 4 | Escenarios iguales al reto ETL | Base y escenario 3: click, Werkzeug, Flask, MarkupSafe. Escenario 2: las mismas y itsdangerous en el puesto 5 | Igual. Escenario 2 marca "Entra itsdangerous" y sus días pasan de 947 a 217 | V2 · `04_comparacion_escenario2.png` |
| 5 | Escenario 3: el duplicado se detecta y no cambia nada | 430 filas leídas, 1 duplicado, 429 limpias. click: 14 versiones sin limpiar y 13 limpias | 429 → 430, 0 → 1, 429 → 429. "La decisión se conserva" | V2b y V2c · `05_comparacion_escenario3.png` |
| 6 | La tabla nueva coincide con la del ETL | 0 diferencias en versiones de 24 meses y última fecha | 0 filas | V2d · `validaciones_salida.txt` |
| 7 | Simulador con 730 días y Python 3.13 | 6 recomendadas. Entran Jinja2 y Quart | Original 4, simulada 6. Entran Jinja2 y Quart | V3 · `06_simulador_730_py313.png` |
| 8 | Simulador con 180 días y Python 3.12 | 3 recomendadas. Sale Flask | Original 4, simulada 3. Sale Flask | V3b · `08_simulador_180.png` |
| 9 | Filtro de estado "4 - Beta" | Solo Quart | 1 librería: Quart. Gráficos y tabla se actualizan | V4 · `09_filtro_beta.png` |
| 10 | Filtro de grupo "Excluidas por inactividad" | Jinja2, itsdangerous y Jinja | Las mismas tres | V4b · `10_filtro_inactividad.png` |
| 11 | Drill-down a Flask (2022 a 2026) | 8, 8, 4, 2 y 1 versiones | 8, 8, 4, 2 y 1 en la línea | V4c · `11_drilldown_flask.png` |
| 12 | Roll-up a la vista general | Vuelve a la suma de las 8 librerías | Vuelve a la vista general | `12_rollup_vista_general.png` |
| 13 | Selección sin resultados (Beta y recomendadas) | 0 filas | Mensaje "No hay librerías con estos filtros". KPI en 0 o "—" | V5 · `13_sin_resultados.png` |
| 14 | Restablecer todo | Escenario base, sin filtros, 365 días y Python 3.12 | Vuelve a la vista inicial | `17_restablecer.png` |
| 15 | PostgreSQL apagado | La app avisa el error y no se rompe | Mensaje de error y botón "Reintentar" | `16_error_sin_base.png` |
| 16 | Diseño en celular y tablet | Los componentes se acomodan en una o dos columnas | Se acomodan bien | `14_celular.png` · `15_tablet.png` |

Resultado: las 16 verificaciones coinciden.

## Notas

- La versión de Python se compara como número y no como texto. Así 3.10 queda por encima de 3.9.
- Jinja no declara Python mínimo en PyPI. Por eso nunca cumple la condición de Python y no aparece en la dispersión.
- La fecha de "Cargados en PostgreSQL" de las capturas es la de la carga en el equipo donde se probó.
