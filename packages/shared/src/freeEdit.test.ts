import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFreeEditRestore,
  freeEditTransferRule,
  readFreeEditIds,
  takeFreeEditSnapshot,
} from './freeEdit';

const character = {
  name: 'Arthur',
  portraitUrl: '/a.png',
  vitals: [{ id: 'pv', current: 10, max: 20 }],
  sheetData: { nex: 25, abilities: [{ id: 'a1' }], progressionRev: 2 },
  inventory: [{ id: 'i1', name: 'Faca', quantity: 1 }],
  attacks: [{ id: 'k1' }],
};

test('a cópia não muda quando a ficha muda depois', () => {
  const snap = takeFreeEditSnapshot(character, '2026-12-04T10:00:00.000Z');
  (character.sheetData as any).nex = 99;
  character.inventory.push({ id: 'i2', name: 'Fuzil', quantity: 1 });
  assert.equal(snap.sheetData.nex, 25);
  assert.equal(snap.inventory.length, 1);
  assert.equal(snap.takenAt, '2026-12-04T10:00:00.000Z');
  (character.sheetData as any).nex = 25;
  character.inventory.pop();
});

test('restaurar devolve os seis campos e sobe o progressionRev acima dos dois', () => {
  const snap = takeFreeEditSnapshot(character, 'x');
  const restored = buildFreeEditRestore(snap, { nex: 60, progressionRev: 5 });
  assert.equal(restored.name, 'Arthur');
  assert.equal(restored.portraitUrl, '/a.png');
  assert.deepEqual(restored.vitals, character.vitals);
  assert.deepEqual(restored.inventory, character.inventory);
  assert.deepEqual(restored.attacks, character.attacks);
  assert.equal(restored.sheetData.nex, 25);
  assert.equal(restored.sheetData.progressionRev, 6);
  assert.equal(buildFreeEditRestore(snap, {}).sheetData.progressionRev, 3);
  assert.equal(buildFreeEditRestore(snap, null).sheetData.progressionRev, 3);
});

test('lê só ids válidos e sem repetição', () => {
  assert.deepEqual(readFreeEditIds(['a', 'b', 'a', 3, null, '']), ['a', 'b']);
  assert.deepEqual(readFreeEditIds(null), []);
  assert.deepEqual(readFreeEditIds({ a: 1 }), []);
});

test('troca: normal fora do modo, livre entre dois no modo, bloqueada entre os dois lados', () => {
  assert.equal(freeEditTransferRule([], 'a', 'b'), 'normal');
  assert.equal(freeEditTransferRule(['a', 'b'], 'a', 'b'), 'free');
  assert.equal(freeEditTransferRule(['a'], 'a', 'b'), 'blocked');
  assert.equal(freeEditTransferRule(['b'], 'a', 'b'), 'blocked');
});
