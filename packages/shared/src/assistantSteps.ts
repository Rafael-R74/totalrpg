/** Regras puras dos assistentes de criação e de evolução. */

export type AttrKey = 'agi' | 'for' | 'int' | 'pre' | 'vig';

export const ATTR_KEYS: readonly AttrKey[] = ['agi', 'for', 'int', 'pre', 'vig'];

/** Atributos que ainda podem subir. Vazia quando todos estão no limite ou travados pela idade. */
export function attributesThatCanIncrease(
  attrs: Record<AttrKey, number>,
  cap: (k: AttrKey) => number,
  blocked: (k: AttrKey) => boolean
): AttrKey[] {
  return ATTR_KEYS.filter((k) => !blocked(k) && attrs[k] < cap(k));
}

/** O que ficou por gastar na criação. Só avisa: há mesas que deixam para depois. */
export function creationWarnings(i: {
  attributePoints: number;
  skillsLeft: number;
  powersLeft: number;
  /** Escolheu o poder de outra trilha no NEX 50%, mas não disse qual */
  versatilityMissing?: boolean;
}): string[] {
  const { attributePoints: pts, skillsLeft: skills, powersLeft: powers } = i;
  const out: string[] = [];
  if (pts > 0) out.push(pts === 1 ? 'Sobrou 1 ponto de atributo' : `Sobraram ${pts} pontos de atributo`);
  if (skills > 0) out.push(skills === 1 ? 'Falta 1 perícia livre' : `Faltam ${skills} perícias livres`);
  if (powers > 0) out.push(powers === 1 ? 'Falta 1 poder' : `Faltam ${powers} poderes`);
  if (i.versatilityMissing) out.push('Falta escolher a outra trilha da Versatilidade');
  return out;
}

export type EvoStepId =
  | 'trilha'
  | 'poder'
  | 'atributo'
  | 'treinamento'
  | 'afinidade'
  | 'ritual'
  | 'conferir';

/** Etapas da evolução: só as que este avanço exige, sempre terminando em "conferir". */
export function evolutionSteps(i: {
  trail: boolean;
  power: boolean;
  attribute: boolean;
  training: boolean;
  affinity: boolean;
  ritual: boolean;
}): EvoStepId[] {
  const steps: [boolean, EvoStepId][] = [
    [i.trail, 'trilha'],
    [i.power, 'poder'],
    [i.attribute, 'atributo'],
    [i.training, 'treinamento'],
    [i.affinity, 'afinidade'],
    [i.ritual, 'ritual'],
    [true, 'conferir'],
  ];
  return steps.filter(([on]) => on).map(([, id]) => id);
}

/** Primeiros `count` itens; um escolhido que ficaria de fora entra no fim. */
export function pageItems<T>(items: T[], count: number, isSelected?: (item: T) => boolean): T[] {
  const page = items.slice(0, count);
  return isSelected ? [...page, ...items.slice(count).filter(isSelected)] : page;
}

/** Escolhas que ainda cabem: tira as que deixaram de valer e as que passam do limite. */
export function fitChoices(chosen: string[], slots: number, isValid: (id: string) => boolean = () => true): string[] {
  return chosen.filter(isValid).slice(0, Math.max(0, slots));
}

/** Nomes dos escolhidos que a busca ou o filtro tirou da lista. */
export function hiddenSelections(selected: { id: string; name: string }[], listedIds: string[]): string[] {
  const listed = new Set(listedIds);
  return selected.filter((s) => !listed.has(s.id)).map((s) => s.name);
}
