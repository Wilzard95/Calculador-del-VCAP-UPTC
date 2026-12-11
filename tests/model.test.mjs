import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { calculate, adjustment, cleanState, createAnswer, rangesFor, validAnswer } from '../engine.mjs';

const model = JSON.parse(await readFile(new URL('../data/modelo.json', import.meta.url), 'utf8'));
const allQuestions = model.groups.flatMap(g => g.questions);
function scenario(score, level = 'especializacion', modality = 'presencial') {
  return { level, modality, answers: Object.fromEntries(allQuestions.map(q => {
    const option = rangesFor(model, q).findIndex(range => range.min <= score && range.max >= score) + 1;
    assert.ok(option > 0, `El puntaje de la prueba debe pertenecer a un rango de ${q.id}`);
    return [q.id, { ...createAnswer(model, q, option), score }];
  })) };
}

test('el instrumento mantiene 19 preguntas, 5 opciones y pesos que suman 100 %', () => {
  assert.deepEqual(model.groups.map(g => [g.id, g.weight, g.questions.length]), [['CP', 20, 5], ['C', 20, 5], ['E', 30, 4], ['P', 30, 5]]);
  assert.equal(new Set(allQuestions.map(q => q.id)).size, 19);
  for (const q of allQuestions) { assert.equal(q.options.length, 5); assert.ok(q.text && q.source); }
  assert.equal(model.groups.reduce((s, g) => s + g.weight, 0), 100);
});

test('las 9 bases de 2025 se actualizan sucesivamente en 8 % para 2026 y 6 % para 2027', () => {
  assert.equal(model.baseYear, 2027);
  assert.equal(model.baseUpdate.referenceYear, 2025);
  assert.deepEqual(model.baseUpdate.adjustments, [{ year: 2026, rate: 0.08 }, { year: 2027, rate: 0.06 }]);
  assert.equal(model.baseUpdate.cumulativeFactor, 1.1448);
  assert.deepEqual(model.levels.map(l => Object.values(l.referenceBases)), [[450000, 382500, 315000], [630000, 535500, 441000], [900000, 765000, 630000]]);
  assert.deepEqual(model.levels.map(l => Object.values(l.bases)), [[515160, 437886, 360612], [721224, 613040.4, 504856.8], [1030320, 875772, 721224]]);
  for (const level of model.levels) for (const modality of model.modalities) {
    // Cálculo independiente con los porcentajes enteros, sin sumar 8 + 6.
    const expectedCents = level.referenceBases[modality.id] * 108 * 106 / 100;
    assert.equal(Math.round(level.bases[modality.id] * 100), expectedCents);
    const result = calculate(model, scenario(3, level.id, modality.id));
    assert.equal(result.score, 3); assert.equal(result.factor, 1);
    assert.equal(result.base, level.bases[modality.id]);
    assert.equal(result.value, Math.round(level.bases[modality.id]));
  }
});

test('g(x) cumple los extremos, el punto neutro y la continuidad', () => {
  assert.equal(adjustment(1), 0.8); assert.equal(adjustment(3), 1); assert.equal(adjustment(5), 2.5);
  assert.ok(Math.abs(adjustment(3 - 1e-8) - adjustment(3 + 1e-8)) < 1e-7);
  assert.throws(() => adjustment(0)); assert.throws(() => adjustment(NaN)); assert.throws(() => adjustment(5.01));
  const low = calculate(model, scenario(1));
  const high = calculate(model, scenario(5));
  assert.equal(low.value, 412128); assert.equal(high.value, 1287900);
  assert.equal(low.factor, 0.8); assert.equal(high.factor, 2.5);
});

test('todos los extremos de cada rango son válidos y se rechazan puntajes ajenos a su respuesta', () => {
  assert.deepEqual(model.ranges.map(r => [r.min, r.max]), [[1, 1.7], [1.8, 2.4], [2.5, 3.2], [3.3, 3.8], [3.9, 5]]);
  for (const [i, range] of model.ranges.entries()) {
    for (const score of [range.min, range.max, range.initial]) assert.ok(validAnswer(model, { option: i + 1, score }));
    assert.equal(validAnswer(model, { option: i + 1, score: range.min - 0.1 }), false);
    assert.equal(validAnswer(model, { option: i + 1, score: range.max + 0.1 }), false);
  }
  for (const a of [{option: 0, score: 1}, {option: 6, score: 5}, {option: 3, score: 2.55}, {option: 3, score: '3'}, {option: 3, score: NaN}]) assert.equal(validAnswer(model, a), false);
  for (const q of allQuestions) for (const [i, range] of rangesFor(model, q).entries()) {
    for (const score of [range.min, range.max, range.initial]) {
      assert.ok(validAnswer(model, { ...createAnswer(model, q, i + 1), score }, q), `${q.id}, opción ${i + 1}`);
    }
    assert.equal(validAnswer(model, { ...createAnswer(model, q, i + 1), score: Number((range.min - 0.1).toFixed(1)) }, q), false);
    assert.equal(validAnswer(model, { ...createAnswer(model, q, i + 1), score: Number((range.max + 0.1).toFixed(1)) }, q), false);
  }
});

test('los pesos por pregunta son 4 %, 4 %, 7,5 % y 6 % sin renormalizar respuestas pendientes', () => {
  const state = scenario(3);
  state.answers.E1 = { option: 5, score: 5 };
  state.answers.P1 = { option: 1, score: 1 };
  state.answers.CP1 = { option: 4, score: 3.8 };
  const result = calculate(model, state);
  // 3 + 2*0,075 - 2*0,06 + 0,8*0,04 = 3,062.
  assert.equal(result.score, 3.062); assert.equal(result.factor, 1.0465); assert.equal(result.value, 539115);
  delete state.answers.C2;
  const partial = calculate(model, state);
  assert.equal(partial.complete, false); assert.equal(partial.answered, 18); assert.equal(partial.score, null); assert.equal(partial.value, null);
});

test('se calcula el factor con precisión completa y solo se redondea el valor final', () => {
  const state = scenario(3, 'maestria', 'hibrida');
  state.answers.E1 = { option: 4, score: 3.3 };
  const r = calculate(model, state);
  assert.equal(r.base, 613040.4);
  assert.equal(r.score, 3.0225); assert.equal(r.factor, 1.016875); assert.equal(r.value, 623385);
  assert.equal(calculate(model, scenario(5, 'maestria', 'hibrida')).value, 1532601);
  assert.equal(calculate(model, scenario(5, 'maestria', 'virtual')).value, 1262142);
});

test('los borradores inválidos no permiten calcular ni inyectar una base diferente', () => {
  const clean = cleanState(model, { name: 'X'.repeat(500), level: 'falso', modality: 'falsa', base: 1,
    answers: { CP1: { option: 1, score: 5 }, CP2: { option: 2, score: 2.4 }, FAKE: { option: 5, score: 5 } } });
  assert.equal(clean.name.length, 180); assert.equal(clean.level, 'especializacion'); assert.equal(clean.modality, 'presencial');
  assert.deepEqual(Object.keys(clean.answers), ['CP2']);
  assert.equal(calculate(model, clean).base, 515160); assert.equal(calculate(model, clean).complete, false);
  assert.equal(calculate(model, scenario(3, 'falso')).value, null);
});

test('P5 tiene cinco rangos propios y el último es 3,6–5,0; las otras 18 preguntas conservan sus rangos', async () => {
  const q = allQuestions.find(q => q.id === 'P5');
  const overrides = JSON.parse(await readFile(new URL('../data/rubric-overrides.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.fromEntries(Object.keys(overrides.P5).map(key => [key, q[key]])), overrides.P5);
  assert.deepEqual(rangesFor(model, q).map(r => [r.min, r.max]), [[1, 1.5], [1.6, 2.1], [2.2, 2.8], [2.9, 3.5], [3.6, 5]]);
  assert.equal(q.revision, 2);
  assert.match(q.text, /actividades curriculares/);
  for (const other of allQuestions.filter(q => q.id !== 'P5')) assert.equal(rangesFor(model, other), model.ranges);
  for (let tenth = 10; tenth <= 50; tenth++) {
    assert.equal(q.ranges.filter(r => tenth >= Math.round(r.min * 10) && tenth <= Math.round(r.max * 10)).length, 1);
  }
});

test('más actividades compartidas reduce el VCAP manteniendo iguales las demás respuestas', () => {
  const state = scenario(3);
  const values = [];
  for (let option = 1; option <= 5; option++) {
    state.answers.P5 = createAnswer(model, 'P5', option);
    const result = calculate(model, state);
    assert.equal(result.complete, true);
    values.push(result.value);
  }
  for (let i = 1; i < values.length; i++) assert.ok(values[i] > values[i - 1]);
  assert.ok(values[0] < 515160);
  assert.ok(values[4] > 515160);
});

test('el borrador anterior conserva 18 respuestas y requiere reevaluar únicamente la antigua P5', () => {
  const previous = scenario(3);
  previous.name = 'Programa con borrador';
  previous.answers.CP1.evidence = 'Soporte conservado';
  previous.answers.P5 = { option: 3, score: 3, evidence: 'Docencia externa anterior' };
  const restored = cleanState(model, previous);
  assert.equal(Object.keys(restored.answers).length, 18);
  assert.equal(restored.answers.P5, undefined);
  assert.equal(restored.name, previous.name);
  assert.equal(restored.answers.CP1.evidence, 'Soporte conservado');
  assert.equal(calculate(model, restored).complete, false);
  restored.answers.P5 = createAnswer(model, 'P5', 5, 'Sin actividades compartidas');
  assert.deepEqual(cleanState(model, restored), restored);
  assert.equal(calculate(model, restored).complete, true);
});

test('el caso neutro sigue siendo x = 3 y usa la opción 4 de P5, cuyo rango contiene 3,0', () => {
  const state = scenario(3);
  assert.equal(state.answers.P5.option, 4);
  assert.ok(validAnswer(model, state.answers.P5, 'P5'));
  assert.equal(calculate(model, state).value, 515160);
});

test('actualizar la vigencia conserva las 19 respuestas y comentarios de un borrador 1.1.0', () => {
  const previous = { ...scenario(3, 'maestria', 'virtual'), version: '1.1.0', name: 'Programa conservado' };
  previous.answers.CP1.evidence = 'Soporte del programa';
  previous.answers.P5.evidence = 'Actividades compartidas verificadas';
  const restored = cleanState(model, previous);
  assert.equal(restored.version, model.version);
  assert.equal(restored.name, previous.name);
  assert.equal(restored.modality, 'virtual');
  assert.deepEqual(restored.answers, previous.answers);
  const result = calculate(model, restored);
  assert.equal(result.answered, 19);
  assert.equal(result.complete, true);
  assert.equal(result.base, 504856.8);
  assert.equal(result.value, 504857);
});
