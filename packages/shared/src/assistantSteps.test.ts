import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attributesThatCanIncrease, creationWarnings, evolutionSteps, pageItems } from './assistantSteps';

const at = (n: number) => ({ agi: n, for: n, int: n, pre: n, vig: n });

test('atributos no máximo não podem subir', () => {
  assert.deepEqual(attributesThatCanIncrease(at(5), () => 5, () => false), []);
  assert.deepEqual(attributesThatCanIncrease({ ...at(5), vig: 4 }, () => 5, () => false), ['vig']);
});

test('idoso com INT e PRE no máximo não tem o que subir', () => {
  assert.deepEqual(
    attributesThatCanIncrease({ ...at(1), int: 5, pre: 5 }, () => 5, (k) => ['agi', 'for', 'vig'].includes(k)),
    []
  );
});

test('avisos da criação contam o que sobrou, no singular e no plural', () => {
  assert.deepEqual(creationWarnings({ attributePoints: 4, skillsLeft: 2, powersLeft: 0 }), [
    'Sobraram 4 pontos de atributo',
    'Faltam 2 perícias livres',
  ]);
  assert.deepEqual(creationWarnings({ attributePoints: 1, skillsLeft: 1, powersLeft: 1 }), [
    'Sobrou 1 ponto de atributo',
    'Falta 1 perícia livre',
    'Falta 1 poder',
  ]);
  assert.deepEqual(creationWarnings({ attributePoints: 0, skillsLeft: 0, powersLeft: 3 }), ['Faltam 3 poderes']);
});

test('sem sobras, ou com valor negativo, não há aviso', () => {
  assert.deepEqual(creationWarnings({ attributePoints: 0, skillsLeft: 0, powersLeft: 0 }), []);
  assert.deepEqual(creationWarnings({ attributePoints: -1, skillsLeft: -2, powersLeft: -3 }), []);
});

const none = { trail: false, power: false, attribute: false, training: false, affinity: false, ritual: false };

test('etapas da evolução seguem a ordem fixa e terminam em conferir', () => {
  assert.deepEqual(evolutionSteps(none), ['conferir']);
  assert.deepEqual(evolutionSteps({ ...none, power: true, attribute: true, affinity: true, ritual: true }), [
    'poder', 'atributo', 'afinidade', 'ritual', 'conferir',
  ]);
  assert.deepEqual(evolutionSteps({ trail: true, power: true, attribute: true, training: true, affinity: true, ritual: true }), [
    'trilha', 'poder', 'atributo', 'treinamento', 'afinidade', 'ritual', 'conferir',
  ]);
});

const list = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

test('a página mantém o escolhido visível mesmo fora dela', () => {
  assert.deepEqual(pageItems(list(30), 12, (i) => i === 20), [...list(12), 20]);
  assert.deepEqual(pageItems(list(30), 12, (i) => i === 3), list(12));
  assert.deepEqual(pageItems(list(30), 12), list(12));
});

test('lista menor que a página vem inteira', () => {
  assert.deepEqual(pageItems(list(5), 12), list(5));
});
