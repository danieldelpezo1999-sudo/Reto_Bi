# Radar Pallets

Aplicación web de inteligencia de negocios. Ayuda a decidir qué librerías de Pallets conviene usar en un proyecto Flask nuevo y en qué orden revisarlas.

Autor: Anegl Daniel Del Pezo Pozo · Inteligencia de Negocios · Reto BI: del ETL al dashboard decisional.

![Vista general del dashboard](screenshots/01_vista_general.png)

## Problema, audiencia y objetivo

Pallets es el grupo que mantiene Flask y otras librerías de Python. No todas reciben el mismo cuidado. Algunas sacan versiones seguido y otras llevan años sin cambios.

- **Audiencia:** el desarrollador o líder técnico que va a empezar un proyecto Flask en el laboratorio.
- **Decisión:** qué librerías recomendar y en qué orden revisarlas.
- **Regla:** una librería se recomienda si lleva **365 días o menos sin una versión estable** y si pide **Python 3.12 o menor**.
- **Objetivo:** que la persona tome la decisión sin abrir notebooks, sin escribir SQL y sin tocar código.

Los datos vienen del reto anterior, _Reto ETL: dos fuentes, una decisión_. Ahí se extrajo el historial de versiones de las fichas HTML de PyPI y el Python mínimo de su API JSON. Todo se cargó en PostgreSQL con tres escenarios.

## Tecnologías

| Capa                    | Tecnología                                                   |
| ----------------------- | ------------------------------------------------------------ |
| Presentación            | HTML, CSS y JavaScript propios. Chart.js 4 para los gráficos |
| Procesamiento analítico | Python 3 con Flask 3 y psycopg2                              |
| Base de datos           | PostgreSQL 16 (en Docker)                                    |

No se usó ninguna herramienta de BI (Power BI, Streamlit, Tableau, etc.). La justificación del stack está en [docs/diseno.md](docs/diseno.md#4-stack-y-arquitectura).

## Arquitectura

```
Navegador  →  HTML + CSS + JavaScript + Chart.js
   ↕  fetch /api/... (JSON)
Flask      →  consultas SQL, indicadores y regla de decisión
   ↕  psycopg2 (credenciales en .env)
PostgreSQL →  decision_librerias, versiones_librerias, escenarios y vistas
```

- El navegador nunca se conecta a la base. Solo llama a la API.
- La regla se vuelve a calcular en SQL con los umbrales que llegan como parámetros. El simulador no modifica la base.

```
reto-bi/
├── backend/        app.py (API), consultas.py (SQL), db.py (conexión), requirements.txt
├── frontend/       index.html, css/, js/ (app, componentes, gráficos, api), vendor/chart.umd.min.js
├── database/       datos.sql, validaciones.sql, generar_datos.py
├── docs/           diseno.md, wireframe.png, indicadores.md, validaciones.md, hallazgos.md
├── screenshots/    capturas del dashboard y evidencias
├── .env.example
└── README.md
```

## Funcionalidades

- **Lectura rápida:** dice qué pasa, qué requiere atención y por dónde seguir.
- **Cinco KPI:** evaluadas, recomendadas, cumplimiento, días medios sin versión y variación frente a la base.
- **Gráficos:** barras de días sin versión, dispersión de las dos variables de la regla, comparación de escenarios y línea de versiones por año.
- **Filtros:** escenario, estado de desarrollo y grupo (recomendadas, excluidas por inactividad o por Python). Se ven arriba como chips.
- **Simulador:** cambia los días máximos y la versión de Python. Muestra la selección original y la simulada, y qué librerías entran o salen.
- **Comparación de escenarios:** base frente al escenario 2 (cambio que altera la decisión) y al escenario 3 (duplicado que no la altera).
- **Drill-down y roll-up:** clic en una librería para ver su línea por año y su historial. Botón para volver a la vista general.
- **Tabla de detalle:** librerías priorizadas con todos sus valores.
- **Estados de carga, error y sin resultados.** Diseño adaptable a celular y tablet.
- **Actualización:** el botón "Actualizar datos" vuelve a consultar PostgreSQL. Arriba se ve la fecha de corte, la fecha de carga y la hora de la última consulta.

## Instalación y ejecución

### 1. Requisitos

- Python 3.10 o superior.
- PostgreSQL. Se puede usar el mismo contenedor del reto ETL.

Si no tiene un PostgreSQL, puede crear uno con Docker:

```
docker run --name bi_postgres -e POSTGRES_USER=bi_user -e POSTGRES_PASSWORD=su_contrasena -e POSTGRES_DB=bi_database -p 5433:5432 -d postgres:16
```

### 2. Inicializar la base de datos

El archivo `database/datos.sql` crea las tablas, carga los tres escenarios y crea las vistas. Si las tablas ya existen, las borra y las vuelve a crear.

Con Docker (cambie `bi_postgres` por el nombre de su contenedor, que se ve con `docker ps`):

```
docker cp database/datos.sql bi_postgres:/datos.sql
docker exec -it bi_postgres psql -U bi_user -d bi_database -f /datos.sql
```

Con psql instalado en el equipo:

```
psql -h localhost -p 5433 -U bi_user -d bi_database -f database/datos.sql
```

También se puede abrir `datos.sql` en pgAdmin y ejecutarlo completo.

### 3. Configurar la conexión

Copie `.env.example` como `.env` y ponga su contraseña:

```
PGHOST=localhost
PGPORT=5433
PGDATABASE=bi_database
PGUSER=bi_user
PGPASSWORD=su_contrasena
```

### 4. Instalar y ejecutar

En Windows (PowerShell), desde la carpeta del proyecto:

```
python -m venv .venv
.venv\Scripts\activate
pip install -r backend/requirements.txt
python backend/app.py
```

En Linux o macOS se activa con `source .venv/bin/activate`.

Luego abra **http://localhost:5000** en el navegador.

### 5. Regenerar los datos (opcional)

`datos.sql` ya viene listo. Si quiere generarlo de nuevo desde las copias locales del reto ETL:

```
pip install pandas numpy beautifulsoup4
python database/generar_datos.py ruta/a/reto_etl
```

## Validación

Las consultas de `database/validaciones.sql` revisan los indicadores, los escenarios, el simulador y los filtros sin usar el código de la app. Las 16 verificaciones coinciden con el dashboard. Detalle en [docs/validaciones.md](docs/validaciones.md).

## Resultado

Con los datos al 19-nov-2026 se recomiendan 4 de 8 librerías, en este orden: **click, Werkzeug, Flask y MarkupSafe**. Quedan fuera Jinja2, itsdangerous y Jinja por inactividad, y Quart porque pide Python 3.13. Hallazgos, acción recomendada y limitaciones en [docs/hallazgos.md](docs/hallazgos.md).

## Capturas

| Simulador                                            | Comparación del escenario 3                               |
| ---------------------------------------------------- | --------------------------------------------------------- |
| ![Simulador](screenshots/06_simulador_730_py313.png) | ![Escenario 3](screenshots/05_comparacion_escenario3.png) |

| Drill-down a Flask                                | Celular                                |
| ------------------------------------------------- | -------------------------------------- |
| ![Drill-down](screenshots/11_drilldown_flask.png) | ![Celular](screenshots/14_celular.png) |

## Documentación complementaria

- [Diseño, datos usados, stack y OLAP](docs/diseno.md)
- [Wireframe](docs/wireframe.png)
- [Diccionario de KPI](docs/indicadores.md)
- [Validaciones](docs/validaciones.md)
- [Hallazgos y acción recomendada](docs/hallazgos.md)

## Video de demostración

Enlace: https://drive.google.com/file/d/1ofskSg-vEa4PwSXZjpI4tYiKFi0ju0KL/view?usp=sharing
