import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attributesThatCanIncrease, creationWarnings, evolutionSteps, fitChoices, hiddenSelections, pageItems } from './assistantSteps';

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

test('escolhas que passam do limite saem da seleção, as primeiras ficam', () => {
  assert.deepEqual(fitChoices(['a', 'b', 'c', 'd', 'e'], 4), ['a', 'b', 'c', 'd']);
  assert.deepEqual(fitChoices(['a', 'b'], 4), ['a', 'b']);
  assert.deepEqual(fitChoices(['a', 'b'], -1), []);
});

test('escolha que deixou de valer não ocupa vaga', () => {
  assert.deepEqual(fitChoices(['fixa', 'b', 'c'], 2, (id) => id !== 'fixa'), ['b', 'c']);
});

test('todo escolhido fora da lista filtrada é citado, mesmo com outro à vista', () => {
  const picked = [{ id: 'a', name: 'Corda' }, { id: 'b', name: 'Pistola' }, { id: 'c', name: 'Kit' }];
  assert.deepEqual(hiddenSelections(picked, ['b', 'x']), ['Corda', 'Kit']);
  assert.deepEqual(hiddenSelections(picked, ['a', 'b', 'c']), []);
});

test('Versatilidade sem trilha escolhida entra no aviso', () => {
  assert.deepEqual(
    creationWarnings({ attributePoints: 0, skillsLeft: 0, powersLeft: 0, versatilityMissing: true }),
    ['Falta escolher a outra trilha da Versatilidade']
  );
});
