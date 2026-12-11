# Calculador del VCAP UPTC

Página interactiva para estimar el **Valor del Crédito Académico de Posgrado** a partir del instrumento MVV v5. Conserva 19 preguntas; P5 se adapta a actividades curriculares compartidas. Cada respuesta habilita un deslizable dentro de su rango. El nivel y la modalidad seleccionan el VBCI proyectado a 2027.

## Valores base

Valores en pesos colombianos para 2027. Se toman las referencias de la figura 10 del Documento Técnico Acuerdo Financiero, aclaradas como datos de 2025 por el solicitante, y se incrementan sucesivamente un 8 % para 2026 y un 6 % para 2027.

| Nivel | Presencial | Híbrida | Virtual |
| --- | ---: | ---: | ---: |
| Especialización | $515.160 | $437.886 | $360.612 |
| Maestría | $721.224 | $613.040,40 | $504.856,80 |
| Doctorado | $1.030.320 | $875.772 | $721.224 |

`VBCI 2027 = VBCI 2025 × 1,08 × 1,06 = VBCI 2025 × 1,1448`.

El aumento acumulado es del **14,48 %**. Esta proyección provisional fue solicitada el 11 de diciembre de 2026. Se conservan los centavos de las bases; solo se redondea el VCAP final al peso. El ejemplo hipotético del instrumento no se utiliza como base.

`data/modelo.json` conserva las nueve referencias originales en `levels[].referenceBases`, las tasas y vigencias en `baseUpdate`, y las bases actualizadas en `levels[].bases`. El extractor siempre parte de las referencias originales para evitar aplicar el incremento dos veces. Los borradores guardados conservan sus respuestas y comentarios; sus resultados se recalculan con los VBCI de 2027. Las descargas JSON nuevas incluyen la referencia de 2025 y los ajustes aplicados.

## Método

- CP: 20 %, cinco preguntas de igual peso.
- Competencia: 20 %, cinco preguntas de igual peso.
- Estudiantes: 30 %, cuatro preguntas de igual peso.
- Profesores: 30 %, cinco preguntas de igual peso.

`x = 0,20 CP + 0,20 C + 0,30 E + 0,30 P`

`g(x) = 0,80 + 0,10 (x − 1)` para `1 ≤ x ≤ 3`.

`g(x) = 1,00 + 0,75 (x − 3)` para `3 < x ≤ 5`.

`VCAP = VBCI × g(x)`; solo se redondea el resultado final al peso.

| Respuesta | Puntaje permitido | Puntaje inicial |
| --- | --- | ---: |
| Opción 1 | 1,0–1,7 | 1,4 |
| Opción 2 | 1,8–2,4 | 2,1 |
| Opción 3 | 2,5–3,2 | 3,0 |
| Opción 4 | 3,3–3,8 | 3,6 |
| Opción 5 | 3,9–5,0 | 4,5 |

Los rangos proceden de la tabla 3. Los puntajes iniciales son referencias de interfaz, ajustables en pasos de 0,1. El documento también habla de puntajes fijos; la instrucción del solicitante de usar deslizables prevalece para esta implementación. Los espacios de 0,1 entre rangos se conservan tal como están definidos en la tabla.

### P5 Actividades curriculares compartidas

Desde el 23 de noviembre de 2026, P5 pregunta: «¿Qué proporción de las actividades curriculares del programa se comparte con otros programas mediante grupos y docencia conjuntos?». Se estima la proporción por créditos del plan de estudios con oferta y docencia conjuntas. Estos umbrales son una propuesta de valoración solicitada para el calculador; no proceden de la rúbrica original del Word.

| Respuesta | Proporción compartida | Rango de puntaje | Puntaje inicial |
| --- | --- | --- | ---: |
| 1 · Muy alta integración | 60 % o más | 1,0–1,5 | 1,3 |
| 2 · Alta integración | 40 % a menos de 60 % | 1,6–2,1 | 1,9 |
| 3 · Integración media | 20 % a menos de 40 % | 2,2–2,8 | 2,5 |
| 4 · Baja integración | Más de 0 % y menos de 20 % | 2,9–3,5 | 3,2 |
| 5 · Sin integración | 0 % | 3,6–5,0 | 4,3 |

Más actividades compartidas implica menor puntaje de P5 y menor VCAP, manteniendo iguales las demás respuestas. P5 conserva el peso del 6 % en x. Las otras 18 preguntas mantienen los rangos generales. La adaptación está en `data/rubric-overrides.json` y el extractor la aplica al reconstruir `data/modelo.json`.

La nueva P5 tiene revisión 2. Al recuperar un borrador anterior se conservan las otras 18 respuestas y se deja P5 pendiente de revisión, para no interpretar la respuesta sobre docencia externa como si tratara de actividades compartidas.

El cálculo final requiere las 19 respuestas. No se reemplazan respuestas pendientes por supuestos ni se renormalizan los pesos. El caso neutro utiliza 3,0 en todas las preguntas y produce un VCAP igual a la base seleccionada redondeada al peso; en P5 selecciona la opción 4, cuyo rango contiene 3,0.

## Uso y desarrollo

Es un sitio estático, sin instalación de dependencias ni compilación. Requiere un navegador moderno. Para servirlo localmente con Node.js:

```sh
npm start
```

Abrir `http://127.0.0.1:4173`. Para verificar el modelo:

```sh
npm test
```

Las respuestas se guardan en `localStorage` del navegador; no se envían a un servidor de la aplicación. La evaluación completa puede descargarse como JSON o imprimirse y guardarse como PDF. La tipografía se solicita a Google Fonts y dispone de fuentes locales de respaldo.

El botón **Imprimir / PDF** prepara un reporte A4: la primera página presenta los datos del programa y el panel completo de estimación (valor, descuento o incremento, completitud, VBCI, puntaje, factor, escala y gráficas de las cuatro variables). La matriz de las 19 respuestas y sus comentarios comienza en la página siguiente y repite los encabezados de tabla cuando continúa. Se incluyen la vigencia y la fecha de generación en hora de Colombia. Al cerrar la impresión se restaura la apertura anterior de la matriz, sin modificar respuestas ni soportes. Los estilos del reporte están en `print.css`.

La identidad visual incluye los logos de UPTC, Departamento de Posgrados, Dirección de Planeación y VAFI, además de dos fotografías oficiales de la Sede Central de Tunja. La procedencia y el tratamiento de cada recurso están documentados en [assets/README.md](assets/README.md).

Los parámetros y las preguntas están en `data/modelo.json`; la lógica en `engine.mjs`. `scripts/extract-source.py` permite reproducir la extracción de las rúbricas si se dispone del documento local `MVV_v5_UPTC.docx`. El documento Word y los archivos de revisión local están excluidos del repositorio.

## GitHub Pages

Publicación estática desde la raíz de la rama `main` (Settings → Pages → Deploy from a branch → `main` → `/ (root)`). `.nojekyll` permite servir los archivos directamente. No se requieren secretos ni servicios externos para calcular.

La estimación es un soporte técnico para la valoración institucional; la adopción del valor depende de las instancias competentes.
