# Diseño del dashboard

Este documento define el dashboard antes de construirlo. Todo parte del reto ETL anterior.

## 1. Elementos de diseño

| Elemento | Definición |
|---|---|
| Audiencia | El desarrollador o líder técnico que va a empezar un proyecto Flask en el laboratorio. No necesita saber SQL ni abrir el notebook. |
| Decisión | Seleccionar qué librerías de Pallets recomendar y priorizar en qué orden revisarlas. |
| Alcance | Táctico. Es una decisión sobre el stack de un proyecto concreto. No es una política de la organización ni una tarea diaria. |
| Frecuencia | Al empezar un proyecto nuevo. También cuando se actualizan los datos de PyPI o cambia la versión de Python del laboratorio. El propósito es confirmar que las librerías siguen activas antes de elegirlas. |
| Preguntas de negocio | P1, P2, P3 y P4 (abajo). |

### Preguntas de negocio

- **P1.** ¿Qué librerías siguen activas?
- **P2.** ¿Cuáles cumplen las dos condiciones de la regla y por qué quedan fuera las demás?
- **P3.** ¿Qué cambia en la recomendación si cambian los datos o los umbrales?
- **P4.** ¿El ritmo de versiones de cada librería se mantiene en el tiempo?

## 2. Wireframe

![Wireframe](wireframe.png)

Cada componente responde una pregunta. Si no respondía ninguna, no se incluyó.

| Componente | Pregunta que responde |
|---|---|
| Lectura rápida | Qué pasa, qué requiere atención y por dónde seguir |
| 5 tarjetas KPI | P2 y P3 |
| Barras de días sin versión | P1 |
| Dispersión de la regla | P2 |
| Simulador | P3 |
| Comparación de escenarios | P3 |
| Línea por año y ficha | P4 |
| Tabla de detalle | En qué orden revisarlas |

## 3. Datos usados

Se reutilizan los datos del reto ETL. No se buscaron fuentes nuevas.

| Objeto en PostgreSQL | Tipo | Granularidad (qué es una fila) | Uso en la app |
|---|---|---|---|
| `decision_librerias` | Tabla del reto ETL | Una librería en un escenario (8 × 3 = 24 filas) | KPI, barras, dispersión, simulador, tabla |
| `versiones_librerias` | Tabla nueva | Una versión leída del HTML en un escenario (429 + 429 + 430 filas) | Línea por año, ficha, prueba del duplicado |
| `escenarios` | Tabla nueva | Un escenario con sus umbrales originales (3 filas) | Selector, valores originales, fecha de corte y de carga |
| `v_prioridad` | Vista del reto ETL | Una librería en un escenario con su puesto | Validaciones |
| `v_resumen_limpieza` | Vista nueva | Un escenario con sus filas antes y después de limpiar | Comparación del escenario 3 |

### Ajustes que se hicieron

1. **Tabla `versiones_librerias`.** El reto ETL solo guardaba el resultado agrupado. Sin el detalle por versión no se puede hacer el gráfico por año ni el drill-down. Tampoco se puede mostrar con números que el duplicado del escenario 3 se detecta. Por eso se guardan las filas de la fuente A antes de limpiar, con la marca `es_duplicado`.
2. **Tabla `escenarios`.** Guarda los umbrales originales de cada escenario (365 días y Python 3.12). El simulador los usa para comparar y para restablecer.

Las dos tablas salen de las mismas copias locales y de la misma lógica del notebook. El script es `database/generar_datos.py`. Se comprobó que la tabla nueva da los mismos indicadores que `decision_librerias` (validación V2d).

### Consultas

Todas las consultas están en `backend/consultas.py`. La consulta base se llama `REGLA`. Recibe los umbrales como parámetros y vuelve a calcular la decisión en cada pedido. Nunca escribe en la base.

## 4. Stack y arquitectura

```
Navegador (HTML + CSS + JavaScript + Chart.js)
        ↕  fetch a /api/... (JSON)
Flask (Python) · consultas SQL, indicadores y regla de decisión
        ↕  psycopg2
PostgreSQL · tablas y vistas del reto ETL
```

Por qué este stack:

- **Conectividad.** psycopg2 es el mismo driver que usó el ETL. La conexión se hace solo en el servidor y las credenciales se leen de `.env`.
- **Facilidad de desarrollo.** Todo el backend está en Python, igual que el ETL. El frontend no necesita compilarse.
- **Personalización.** La interfaz está hecha a mano. Chart.js solo dibuja los gráficos. No se usó ninguna herramienta de BI.
- **Mantenibilidad.** Las consultas SQL están en un solo archivo. La interfaz usa componentes reutilizables (`frontend/js/componentes.js`) y los gráficos están en `frontend/js/graficos.js`.
- **Despliegue.** Un solo proceso de Flask sirve la API y la página. No hace falta un servidor aparte para el frontend.

Hay también un detalle de coherencia. La pregunta del proyecto es qué librerías de Pallets usar con Flask. La app está hecha justamente con Flask, que trae consigo varias de esas librerías.

## 5. Gráficos elegidos

| Gráfico | Necesidad | Por qué |
|---|---|---|
| Barras horizontales ordenadas | Comparar entidades | Muestra quién lleva más tiempo sin versión y la línea del umbral. Se usa escala logarítmica porque Jinja tiene 6942 días y las demás menos de 1000. |
| Dispersión | Relacionar variables | Cruza las dos variables de la regla. Las dos líneas de umbral forman la zona que cumple. |
| Línea por año | Analizar tendencias | Las fechas de cada versión son una dimensión temporal real. Por eso sí se puede mostrar una tendencia. |
| Barras agrupadas base vs. variante | Comparar escenarios | Pone la base y la variante juntas por librería. Así se ve qué valor cambió. |

Las variantes no se muestran como periodos de tiempo ni se suman. Cada una se compara con la base por separado.

## 6. Interacción y OLAP

| Interacción | Operación OLAP |
|---|---|
| Selector de escenario | Slice: se toma un corte de los datos (un escenario) |
| Filtros de estado de desarrollo y grupo | Dice: se combinan dos condiciones a la vez |
| Clic en una librería (tabla, barras o puntos) | Drill-down: de la suma de todas las librerías a una sola y a sus versiones |
| Botón "Volver a la vista general" | Roll-up: de una librería al total por año |
| Restablecer todo | Vuelve a la vista general con los valores originales |

Colores con un solo significado en toda la app: verde agua para recomendada, naranja para excluida por inactividad y azul para excluida por Python. La paleta se probó para daltonismo. Además cada color va con su texto, así que nunca es lo único que informa.
