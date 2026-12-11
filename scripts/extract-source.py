"""Extrae las 19 rúbricas del instrumento local sin publicar el documento Word."""
import json
import re
from decimal import Decimal
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
GROUPS = [
    ("CP", "Características del programa", 20, "Condiciones académicas, recursos especializados y población objetivo.",
     ["Infraestructura y recursos", "Costos de la disciplina", "Mercado potencial", "Capacidad económica", "Dinámica del sector"]),
    ("C", "Competencia de mercado", 20, "Oferta comparable, precios y diferenciación del programa.",
     ["Oferta comparable", "Precio de los competidores", "Atributos diferenciales", "Presión de precios", "Evolución de la oferta"]),
    ("E", "Estudiantes", 30, "Demanda, matrícula y apertura de cohortes del programa.",
     ["Tendencia de la matrícula", "Demanda por cupo", "Meta de matrícula", "Apertura de cohortes"]),
    ("P", "Profesores", 30, "Disponibilidad, especialización y costos de la estructura docente.",
     ["Carga cubierta por planta", "Disponibilidad de perfiles", "Costo docente comparado", "Docencia especializada", "Actividades curriculares compartidas"]),
]

with ZipFile(ROOT / "MVV_v5_UPTC.docx") as archive:
    document = ET.fromstring(archive.read("word/document.xml"))

questions = {}
for table in document.findall(".//w:tbl", NS):
    for row in table.findall("w:tr", NS):
        cells = [" ".join(t.text or "" for t in c.findall(".//w:t", NS)) for c in row.findall("w:tc", NS)]
        if not cells or not re.match(r"^(CP|C|E|P)\d\.", cells[0]):
            continue
        code, text = cells[0].split(".", 1)
        options = re.split(r"\(Op[1-5]\)\s*", cells[1])[1:]
        assert len(options) == 5, code
        questions[code] = {
            "id": code,
            "text": re.sub(r"\s+", " ", text).strip(),
            "options": [re.sub(r"\s+", " ", v).strip() for v in options],
            "source": re.sub(r"\s+", " ", cells[2]).strip(),
        }

overrides = json.loads((ROOT / "data/rubric-overrides.json").read_text(encoding="utf-8"))
for code, override in overrides.items():
    questions[code].update(override)

model = {
    "version": "1.2.0",
    "baseYear": 2027,
    "baseUpdate": {
        "referenceYear": 2025,
        "adjustments": [{"year": 2026, "rate": 0.08}, {"year": 2027, "rate": 0.06}],
        "cumulativeFactor": 1.1448,
        "note": "Proyección solicitada el 11 de diciembre de 2026: datos base de 2025, incremento de 8 % para 2026 y luego de 6 % para 2027, sin redondeos intermedios.",
    },
    "currency": "COP",
    "sources": {
        "rubric": "MVV_v5_UPTC.docx · tablas 2 y 3 y numerales 3.1 a 3.4",
        "base": "Documento Técnico Acuerdo Financiero · figura 10 · datos base de 2025, según aclaración del solicitante. Proyección para 2027: VBCI 2025 × 1,08 × 1,06, por instrucción del 11 de diciembre de 2026.",
        "interpretation": "Rangos de la tabla 3, con selección de puntaje en pasos de 0,1 por instrucción del solicitante. Esta instrucción prevalece sobre las referencias contradictorias a puntajes fijos del documento.",
        "adaptation": "P5 fue sustituida por actividades curriculares compartidas, con porcentajes estimados y rangos propios, por instrucción del solicitante el 23 de noviembre de 2026. Las otras 18 preguntas conservan el instrumento MVV v5.",
    },
    "levels": [
        {"id": "especializacion", "label": "Especialización", "bases": {"presencial": 450000, "hibrida": 382500, "virtual": 315000}},
        {"id": "maestria", "label": "Maestría", "bases": {"presencial": 630000, "hibrida": 535500, "virtual": 441000}},
        {"id": "doctorado", "label": "Doctorado", "bases": {"presencial": 900000, "hibrida": 765000, "virtual": 630000}},
    ],
    "modalities": [
        {"id": "presencial", "label": "Presencial"},
        {"id": "hibrida", "label": "Híbrida"},
        {"id": "virtual", "label": "Virtual"},
    ],
    "ranges": [
        {"min": 1, "max": 1.7, "initial": 1.4},
        {"min": 1.8, "max": 2.4, "initial": 2.1},
        {"min": 2.5, "max": 3.2, "initial": 3},
        {"min": 3.3, "max": 3.8, "initial": 3.6},
        {"min": 3.9, "max": 5, "initial": 4.5},
    ],
    "groups": [],
}
# Las referencias originales permanecen fijas: reconstruir el modelo no vuelve
# a incrementar bases que ya fueron actualizadas.
base_factor = Decimal("1")
for adjustment in model["baseUpdate"]["adjustments"]:
    base_factor *= Decimal("1") + Decimal(str(adjustment["rate"]))
assert base_factor == Decimal(str(model["baseUpdate"]["cumulativeFactor"]))
for level in model["levels"]:
    level["referenceBases"] = level["bases"]
    level["bases"] = {
        modality: float(Decimal(value) * base_factor)
        for modality, value in level["referenceBases"].items()
    }
for code, label, weight, description, titles in GROUPS:
    items = [dict(questions[f"{code}{i+1}"], title=title) for i, title in enumerate(titles)]
    model["groups"].append({"id": code, "label": label, "weight": weight, "description": description, "questions": items})
assert len(questions) == 19
(ROOT / "data").mkdir(exist_ok=True)
(ROOT / "data/modelo.json").write_text(json.dumps(model, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
print("19 preguntas y 9 VBCI proyectados a 2027: referencia 2025 × 1,08 × 1,06.")
