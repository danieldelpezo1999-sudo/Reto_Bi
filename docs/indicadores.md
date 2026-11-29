# Diccionario de KPI

Los cinco indicadores se calculan en PostgreSQL con la consulta `KPIS` de `backend/consultas.py`. Todos usan los umbrales activos. Si no se mueve el simulador, son los originales: 365 días y Python 3.12.

**Granularidad común:** se cuenta una fila por librería dentro del escenario elegido.
**Filtros que los afectan:** escenario, estado de desarrollo, grupo y los dos umbrales del simulador.

## KPI 1 · Librerías evaluadas

- **Significado:** cuántas librerías tienen datos en las dos fuentes y entran a la regla.
- **Fórmula:** `COUNT(*)` de las librerías filtradas.
- **Unidad:** librerías.
- **Comparación:** ninguna. Es el total de referencia.
- **Dirección esperada:** neutra. Solo da contexto a los demás.
- **Interpretación:** si baja sin usar filtros, algo falló en la carga.
- **Responsable y acción:** quien mantiene el ETL. Si el número no es 8 sin filtros, debe revisar la carga.

## KPI 2 · Recomendadas

- **Significado:** cuántas librerías cumplen las dos condiciones de la regla.
- **Fórmula:** `COUNT(*)` donde `dias_sin_version <= umbral` y `python_minimo <= python del laboratorio`.
- **Unidad:** librerías.
- **Comparación:** la misma cifra en el escenario base (ver KPI 5).
- **Dirección esperada:** más es mejor. Hay más opciones activas y compatibles.
- **Interpretación:** son las librerías que se pueden usar en el proyecto nuevo.
- **Responsable y acción:** el líder técnico. Revisa estas librerías en el orden de la tabla.

## KPI 3 · Cumplimiento

- **Significado:** qué parte de las librerías evaluadas cumple la regla.
- **Fórmula:** `recomendadas ÷ evaluadas × 100`, con un decimal.
- **Unidad:** porcentaje.
- **Comparación:** el 50 % de la base.
- **Dirección esperada:** más es mejor.
- **Interpretación:** un valor bajo dice que la regla es estricta o que muchas librerías reciben pocos cambios.
- **Responsable y acción:** el líder técnico. Si es bajo, usa el simulador para ver si conviene ajustar un umbral.

## KPI 4 · Días medios sin versión

- **Significado:** cuánto tiempo, en promedio, llevan sin versión las librerías recomendadas.
- **Fórmula:** `AVG(dias_sin_version)` solo de las recomendadas, con un decimal.
- **Unidad:** días.
- **Comparación:** el umbral de días. En la base es 96,8 frente a 365.
- **Dirección esperada:** menos es mejor. Indica librerías con cambios más recientes.
- **Interpretación:** si se acerca al umbral, varias recomendadas están cerca de quedar fuera.
- **Responsable y acción:** el líder técnico. Si sube, adelanta la próxima revisión del dashboard.

## KPI 5 · Variación vs. base

- **Significado:** cuántas recomendadas más o menos hay frente al escenario base.
- **Fórmula:** `recomendadas del escenario − recomendadas de la base`. El porcentaje es esa diferencia `÷ recomendadas de la base × 100`. La base se calcula con los mismos filtros y umbrales.
- **Unidad:** librerías y porcentaje.
- **Comparación:** el escenario base.
- **Dirección esperada:** depende del escenario. En el escenario 3 debe ser 0, porque el duplicado no debe mover nada.
- **Interpretación:** muestra si un cambio en los datos movió la decisión.
- **Responsable y acción:** quien mantiene el ETL. Si cambia en un escenario donde no debería, revisa la limpieza.
