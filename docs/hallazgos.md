# Hallazgos y toma de decisiones

Datos de PyPI al 19-nov-2026. Regla original: hasta 365 días sin versión estable y Python mínimo hasta 3.12.

## Hallazgo 1 · Flask es la recomendada más cerca de quedar fuera

- **Situación observada:** Flask está recomendada en el puesto 3. Pero es la recomendada con más días sin versión. Le quedan 92 días de margen antes del umbral.
- **Indicador o visualización:** gráfico de barras "¿Cuáles siguen activas?" y simulador.
- **Valores:** Flask lleva 273 días sin versión. Las otras recomendadas llevan 13, 48 y 53. Si el umbral baja a 180 días, la selección pasa de 4 a 3 y sale Flask.
- **Escenario y filtros:** escenario base, sin filtros. Simulador en 180 días y Python 3.12.
- **Limitaciones:** los días sin versión miden cuándo se publicó algo, no la calidad. Una librería madura puede sacar pocas versiones y seguir siendo confiable.

## Hallazgo 2 · Quart queda fuera por la versión de Python, no por inactividad

- **Situación observada:** Quart es la única excluida que sí está activa. Queda fuera solo porque pide Python 3.13.
- **Indicador o visualización:** dispersión "¿Dónde cae cada librería frente a la regla?" y simulador.
- **Valores:** Quart lleva 82 días sin versión y sacó 5 versiones en 24 meses. Flask lleva 273 días y sacó 3. Con Python 3.13 en el simulador, Quart entra en el puesto 3.
- **Escenario y filtros:** escenario base, sin filtros. Simulador en 365 días y Python 3.13.
- **Limitaciones:** Python 3.12 es una suposición sobre el laboratorio. Además, el Python mínimo lo declara cada proyecto en PyPI y no se probó instalando la librería. Quart también es la única en estado Beta.

## Acción recomendada

- **Qué se propone:** usar en el proyecto nuevo click, Werkzeug, Flask y MarkupSafe, y revisarlas en ese orden. Volver a consultar el dashboard antes del 19-feb-2027. Ese día Flask cumple 365 días sin versión si no publica otra.
- **Quién la ejecuta:** el líder técnico del proyecto.
- **Evidencia:** 4 de 8 librerías cumplen la regla (50 %). Las recomendadas llevan en promedio 96,8 días sin versión. La decisión no cambia con un registro duplicado (escenario 3). Solo cambia cuando cambia un dato real (escenario 2).
- **Si el laboratorio sube a Python 3.13:** evaluar Quart, porque pasa a cumplir la regla.

## Precaución

Este análisis es descriptivo. No prueba por qué una librería saca más o menos versiones. Tampoco prueba que una librería con muchos días sin versión esté abandonada.

La regla mira cada librería por separado. No tiene en cuenta que unas dependen de otras. Por ejemplo, el JSON de PyPI muestra que Flask pide Jinja2 e itsdangerous. Esas dos quedan fuera de la recomendación, pero igual se instalan al instalar Flask.
