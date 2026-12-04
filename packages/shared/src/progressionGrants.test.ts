import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyProgressionUndo,
  buildProgressionHistoryEntry,
  canUseProgressionGrant,
  capFromSteps,
  countStepsBetween,
  detectProgressionStep,
  evaluateProgressionSave,
  getNextProgressionValue,
  getProgressionLabel,
  getProgressionMode,
  isNewMasterGrant,
} from './progressionGrants';

const combatente = (nex: number, extra: Record<string, unknown> = {}) => ({
  characterClass: 'combatente',
  nex,
  ...extra,
});

test('getNextProgressionValue segue os passos de cada modo', () => {
  assert.equal(getNextProgressionValue(0, 'nex'), 5);
  assert.equal(getNextProgressionValue(5, 'nex'), 10);
  assert.equal(getNextProgressionValue(95, 'nex'), 99);
  assert.equal(getNextProgressionValue(99, 'nex'), null);
  assert.equal(getNextProgressionValue(19, 'level'), 20);
  assert.equal(getNextProgressionValue(20, 'level'), null);
  assert.equal(getNextProgressionValue(4, 'survivorStage'), 5);
  assert.equal(getNextProgressionValue(5, 'survivorStage'), null);
  assert.equal(getNextProgressionValue(10, 'none'), null);
});

test('countStepsBetween e capFromSteps', () => {
  assert.equal(countStepsBetween(5, 25, 'nex'), 4);
  assert.equal(countStepsBetween(90, 99, 'nex'), 2);
  assert.equal(countStepsBetween(25, 25, 'nex'), 0);
  assert.equal(countStepsBetween(3, 6, 'level'), 3);
  assert.equal(capFromSteps(5, 2, 'nex'), 15);
  assert.equal(capFromSteps(90, 5, 'nex'), 99);
  assert.equal(capFromSteps(18, 5, 'level'), 20);
});

test('getProgressionLabel', () => {
  assert.equal(getProgressionLabel(25, 'nex'), 'NEX 25%');
  assert.equal(getProgressionLabel(4, 'level'), 'Nível 4');
  assert.equal(getProgressionLabel(3, 'survivorStage'), 'Estágio 3');
});

test('getProgressionMode escolhe o modo pela ficha e pelas regras da mesa', () => {
  assert.equal(getProgressionMode({ characterClass: 'sobrevivente' }, null, true), 'survivorStage');
  assert.equal(getProgressionMode({ characterClass: 'mundano' }, null, true), 'none');
  assert.equal(getProgressionMode(combatente(10), { patentEvolution: true }, true), 'none');
  assert.equal(getProgressionMode(combatente(10), { separateNexAndLevel: true }, true), 'level');
  assert.equal(getProgressionMode(combatente(10), null, true), 'nex');
});

test('canUseProgressionGrant', () => {
  const g = (remaining: number, cap: number) => ({ remaining, cap, grantedAt: '' });
  assert.equal(canUseProgressionGrant(g(1, 25), 'nex', 20), true);
  assert.equal(canUseProgressionGrant(g(0, 25), 'nex', 20), false);
  assert.equal(canUseProgressionGrant(g(1, 20), 'nex', 20), false);
  assert.equal(canUseProgressionGrant(undefined, 'nex', 20), false);
  assert.equal(canUseProgressionGrant(g(1, 99), 'none', 20), false);
});

test('evaluateProgressionSave', () => {
  const grant = { remaining: 2, cap: 25, grantedAt: '' };
  const ev = (prev: any, next: any, gr: any = grant, rules: any = null) =>
    evaluateProgressionSave({ prevSheet: prev, nextSheet: next, seriesRules: rules, grant: gr }).kind;
  assert.equal(ev(combatente(10), combatente(15)), 'consume');
  assert.equal(ev(combatente(10), combatente(15), null), 'reject');
  assert.equal(ev(combatente(10), combatente(20)), 'reject');
  assert.equal(ev(combatente(20), combatente(25), { remaining: 1, cap: 20, grantedAt: '' }), 'reject');
  assert.equal(ev(combatente(15), combatente(15)), 'unchanged');
  assert.equal(ev(combatente(15), combatente(10)), 'unchanged');
  // NEX & Nível separados: o NEX % sobe por exposição sem gastar liberação
  assert.equal(
    ev(combatente(10, { level: 2 }), combatente(13, { level: 2 }), null, { separateNexAndLevel: true }),
    'unchanged'
  );
  assert.equal(
    ev(combatente(10, { level: 2 }), combatente(10, { level: 3 }), grant, { separateNexAndLevel: true }),
    'consume'
  );
  // Recrutar um Sobrevivente muda o modo: recusado sem edição livre
  assert.equal(
    ev({ characterClass: 'sobrevivente', survivorStage: 2, nex: 0 }, combatente(5)),
    'reject'
  );
  assert.equal(
    ev({ characterClass: 'sobrevivente', survivorStage: 2 }, { characterClass: 'sobrevivente', survivorStage: 3 }, { remaining: 1, cap: 5, grantedAt: '' }),
    'consume'
  );
});

test('detectProgressionStep só reconhece subida de exatamente um passo', () => {
  assert.deepEqual(detectProgressionStep(combatente(95), combatente(99), null), { mode: 'nex', from: 95, to: 99 });
  assert.equal(detectProgressionStep(combatente(10), combatente(20), null), null);
  assert.equal(detectProgressionStep(combatente(10), combatente(10), null), null);
});

test('evoluir e depois desfazer devolve a ficha e as barras', () => {
  const prev = {
    sheetData: combatente(10, {
      attributes: { agi: 2, for: 1 },
      abilities: [{ id: 'a', uses: 0 }],
      skills: { luta: { trained: false } },
    }),
    vitals: [
      { id: 'pv', current: 20, max: 24 },
      { id: 'pe', current: 4, max: 6 },
    ],
  };
  const next = {
    sheetData: combatente(15, {
      attributes: { agi: 3, for: 1 },
      trail: 'aniquilador',
      abilities: [{ id: 'a', uses: 0 }, { id: 'b' }],
      skills: { luta: { trained: true } },
      nexProgChoices: { pen25: 'diplomacia' },
      // Mudança de cena que entrou no mesmo save: não faz parte da evolução
      activeConditions: ['abalado'],
    }),
    vitals: [
      { id: 'pv', current: 24, max: 28 },
      { id: 'pe', current: 6, max: 8 },
    ],
  };
  const step = detectProgressionStep(prev.sheetData, next.sheetData, null)!;
  const entry = buildProgressionHistoryEntry(prev, next, step, true, '2026-12-04T00:00:00Z');
  assert.deepEqual(
    [...entry.changedKeys].sort(),
    ['abilities', 'attributes', 'nex', 'nexProgChoices', 'skills', 'trail']
  );

  // Depois da evolução: dano, uma condição, o mestre deu o poder "c" e o poder "a" foi usado
  const current = {
    sheetData: {
      ...next.sheetData,
      activeConditions: ['caido'],
      abilities: [{ id: 'a', uses: 1 }, { id: 'b' }, { id: 'c' }],
    },
    vitals: [
      { id: 'pv', current: 10, max: 28 },
      { id: 'pe', current: 8, max: 8 },
    ],
  };
  const undone = applyProgressionUndo(current, entry, null);
  assert.equal(undone.status, 'done');
  if (undone.status !== 'done') return;
  assert.equal(undone.sheetData.nex, 10);
  assert.deepEqual(undone.sheetData.attributes, { agi: 2, for: 1 });
  assert.equal('trail' in undone.sheetData, false);
  assert.equal('nexProgChoices' in undone.sheetData, false);
  assert.deepEqual(undone.sheetData.skills, { luta: { trained: false } });
  // Mantém o que veio depois: uso do poder "a" e o poder "c"; remove só o "b" da evolução
  assert.deepEqual(undone.sheetData.abilities, [{ id: 'a', uses: 1 }, { id: 'c' }]);
  assert.deepEqual(undone.sheetData.activeConditions, ['caido']);
  assert.deepEqual(undone.overwritten, []);
  // Barras: o máximo volta; o valor atual só é limitado ao máximo antigo
  assert.deepEqual(undone.vitals, [
    { id: 'pv', current: 10, max: 24 },
    { id: 'pe', current: 6, max: 6 },
  ]);
});

test('applyProgressionUndo aponta conflito e só sobrescreve com force', () => {
  const prev = { sheetData: combatente(10, { trail: 'x', affinity: null }), vitals: [] };
  const next = { sheetData: combatente(15, { trail: 'aniquilador', affinity: 'Sangue' }), vitals: [] };
  const entry = buildProgressionHistoryEntry(prev, next, detectProgressionStep(prev.sheetData, next.sheetData, null)!, false, '');
  const current = { sheetData: { ...next.sheetData, affinity: 'Morte' }, vitals: [] };
  const r = applyProgressionUndo(current, entry, null);
  assert.equal(r.status, 'conflict');
  if (r.status === 'conflict') assert.deepEqual(r.conflicts, ['affinity']);
  const forced = applyProgressionUndo(current, entry, null, { force: true });
  assert.equal(forced.status, 'done');
  if (forced.status === 'done') {
    assert.equal(forced.sheetData.affinity, null);
    assert.equal(forced.sheetData.trail, 'x');
    assert.deepEqual(forced.overwritten, ['affinity']);
  }
});

test('applyProgressionUndo recusa se a ficha já não está no valor da subida', () => {
  const step = { mode: 'nex' as const, from: 10, to: 15 };
  const entry = buildProgressionHistoryEntry(
    { sheetData: combatente(10), vitals: [] },
    { sheetData: combatente(15), vitals: [] },
    step,
    false,
    ''
  );
  const r = applyProgressionUndo({ sheetData: combatente(20), vitals: [] }, entry, null);
  assert.equal(r.status, 'error');
});

test('liberação de outro modo não vale', () => {
  const g = { remaining: 1, cap: 25, grantedAt: '', mode: 'nex' as const };
  assert.equal(canUseProgressionGrant(g, 'level', 3), false);
  assert.equal(canUseProgressionGrant(g, 'nex', 20), true);
  const v = evaluateProgressionSave({
    prevSheet: combatente(10, { level: 2 }),
    nextSheet: combatente(10, { level: 3 }),
    seriesRules: { separateNexAndLevel: true },
    grant: g,
  });
  assert.equal(v.kind, 'reject');
});

test('modo Nível: NEX subindo sem campo level (ex.: Chef +3%) não conta como subida de nível', () => {
  const rules = { separateNexAndLevel: true };
  const grant = { remaining: 1, cap: 5, grantedAt: '' };
  // Ficha sem "level": o nível é deduzido do NEX (13% → 2, 16% → 3)
  const v = evaluateProgressionSave({
    prevSheet: combatente(13),
    nextSheet: combatente(16),
    seriesRules: rules,
    grant: null,
  });
  assert.equal(v.kind, 'unchanged');
  assert.equal(detectProgressionStep(combatente(13), combatente(16), rules), null);
  // O assistente sempre grava "level": essa subida vale
  const up = evaluateProgressionSave({
    prevSheet: combatente(13),
    nextSheet: combatente(13, { level: 3 }),
    seriesRules: rules,
    grant,
  });
  assert.equal(up.kind, 'consume');
});

test('isNewMasterGrant: só liberação nova do mestre gera aviso', () => {
  const g = { remaining: 2, cap: 25, grantedAt: 'T1' };
  assert.equal(isNewMasterGrant(null, g), true);
  assert.equal(isNewMasterGrant(g, { ...g, remaining: 1 }), false); // jogador gastou
  assert.equal(isNewMasterGrant({ ...g, remaining: 1 }, g), false); // desfazer devolveu
  assert.equal(isNewMasterGrant(null, { ...g, source: 'refund' as const }), false); // desfazer recriou
  assert.equal(isNewMasterGrant(g, { ...g, grantedAt: 'T2' }), true); // mestre liberou de novo
  assert.equal(isNewMasterGrant(g, null), false);
});
