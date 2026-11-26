// Nova Classe: O Sobrevivente, suas 3 Trilhas (Durão, Esperto, Esotérico),
// progressão de Estágios 1–5 e Treinamento Especial / Recrutamento para a Ordem
// (Sobrevivendo ao Horror v1.3, Cap. 1, p. 30-33).
// Apenas metadados mecânicos: os textos integrais vêm do Content Pack local (.local.json).

import type {
  CharacterAbility,
  CompendiumEntryData,
  OrdemAttributes,
  OrdemElement,
  OrdemSheetData,
  OrdemSkill,
  RuleModifier,
} from './index';
import type { OrdemClassDefinition } from './wizardData';

const SAH = 'sobrevivendo-ao-horror';
const DESC = 'Consulte o suplemento Sobrevivendo ao Horror v1.3 para a descrição completa.';

export type SurvivorTrailId = 'durao' | 'esperto' | 'esoterico';
export type SurvivorStage = 1 | 2 | 3 | 4 | 5;

export interface SurvivorTrailPowerDef {
  stage: 2 | 4;
  id: string;
  name: string;
  cost: number;
  description: string;
  isActive: boolean;
  modifiers: RuleModifier[];
}

export interface SurvivorTrailDefinition {
  id: SurvivorTrailId;
  name: string;
  sourceId: string;
  description: string;
  powers: [SurvivorTrailPowerDef, SurvivorTrailPowerDef];
}

export interface SurvivorStageMilestone {
  stage: SurvivorStage;
  peLimit: 1;
  title: string;
  summary: string;
}

export const SAH_SURVIVOR_STAGES: SurvivorStageMilestone[] = [
  { stage: 1, peLimit: 1, title: 'Empenho', summary: 'Habilidade inicial Empenho (1 PE → +2 em perícia)' },
  { stage: 2, peLimit: 1, title: 'Trilha (1ª habilidade)', summary: 'Escolhe trilha (Durão, Esperto ou Esotérico) + 1º poder' },
  { stage: 3, peLimit: 1, title: 'Aumento de Atributo', summary: '+1 em um atributo à escolha (máx. 3)' },
  { stage: 4, peLimit: 1, title: 'Trilha (2ª habilidade)', summary: '2º poder da trilha (Pancada Forte, Entendido ou Iniciado)' },
  { stage: 5, peLimit: 1, title: 'Cicatrizado', summary: 'Trauma paranormal (-1d20 vs elemento) e sacrifício 1x/sessão' },
];

export const SAH_SURVIVOR_CLASS_DEF: OrdemClassDefinition = {
  id: 'sobrevivente',
  name: 'Sobrevivente',
  sourceId: SAH,
  subtitle: 'Pessoa comum enfrentando o horror por estágios (Est. 1–5)',
  description: DESC,
  initialNex: 0,
  attributePoints: 3,
  basePv: 8,
  pvPerNex: 2,  // +2 PV fixo por estágio (sem somar VIG novamente)
  basePe: 2,
  pePerNex: 1,  // +1 PE fixo por estágio (sem somar PRE novamente)
  baseSan: 8,
  sanPerNex: 2, // +2 SAN fixo por estágio
  fixedSkills: [],
  choiceSkillGroups: [],
  freeSkillsBase: 1,
  trainingUpgradeBase: 0,
  proficiencies: ['Armas simples'],
  initialAbilities: [
    {
      name: 'Empenho',
      category: 'classe',
      cost: 1,
      description: DESC,
      isActive: false,
      sourceId: SAH,
      // +2 vale para um único teste (botão na lista de perícias), não como bônus fixo na ficha
      modifiers: [],
    },
  ],
};

export const SAH_SURVIVOR_TRAILS: SurvivorTrailDefinition[] = [
  {
    id: 'durao',
    name: 'Durão',
    sourceId: SAH,
    description: DESC,
    powers: [
      {
        stage: 2,
        id: 'surv-trail-durao-2',
        name: 'Sobrevivente Durão (Estágio 2): Durão',
        cost: 0,
        description: DESC,
        isActive: true,
        modifiers: [{ id: 'mod-surv-durao-pv', targetType: 'vital_max', targetKey: 'pv', value: 4 }],
      },
      {
        stage: 4,
        id: 'surv-trail-durao-4',
        name: 'Sobrevivente Durão (Estágio 4): Pancada Forte',
        cost: 1,
        description: DESC,
        isActive: false,
        modifiers: [],
      },
    ],
  },
  {
    id: 'esperto',
    name: 'Esperto',
    sourceId: SAH,
    description: DESC,
    powers: [
      {
        stage: 2,
        id: 'surv-trail-esperto-2',
        name: 'Sobrevivente Esperto (Estágio 2): Esperto',
        cost: 0,
        description: DESC,
        isActive: true,
        modifiers: [],
      },
      {
        stage: 4,
        id: 'surv-trail-esperto-4',
        name: 'Sobrevivente Esperto (Estágio 4): Entendido',
        cost: 1,
        description: DESC,
        isActive: true,
        modifiers: [],
      },
    ],
  },
  {
    id: 'esoterico',
    name: 'Esotérico',
    sourceId: SAH,
    description: DESC,
    powers: [
      {
        stage: 2,
        id: 'surv-trail-esoterico-2',
        name: 'Sobrevivente Esotérico (Estágio 2): Esotérico',
        cost: 1,
        description: DESC,
        isActive: true,
        modifiers: [],
      },
      {
        stage: 4,
        id: 'surv-trail-esoterico-4',
        name: 'Sobrevivente Esotérico (Estágio 4): Iniciado',
        cost: 0,
        description: DESC,
        isActive: true,
        modifiers: [],
      },
    ],
  },
];

export const SAH_CICATRIZADO_ABILITY_DEF = {
  id: 'surv-cicatrizado',
  name: 'Cicatrizado (Sobrevivente Estágio 5)',
  description: DESC,
};

/** Benefícios fixos de Treinamento Especial ao ingressar em NEX 5% (SaH p. 32). */
export const SURVIVOR_RECRUITMENT_BONUSES: Record<
  'combatente' | 'especialista' | 'ocultista',
  {
    pv: number;
    pe: number;
    san: number;
    freeSkills: number;
    proficiencies: string[];
    summary: string;
  }
> = {
  combatente: {
    pv: 8,
    pe: 0,
    san: 0,
    freeSkills: 0,
    proficiencies: ['Armas táticas', 'Proteções leves'],
    summary: '+8 PV • Fortitude ou Reflexos + Luta ou Pontaria • Armas Táticas & Proteções Leves • Ataque Especial',
  },
  especialista: {
    pv: 4,
    pe: 1,
    san: 4,
    freeSkills: 6,
    proficiencies: ['Proteções leves'],
    summary: '+4 PV, +1 PE, +4 SAN • 6 perícias à escolha • Proteções Leves • Eclético & Perito',
  },
  ocultista: {
    pv: 0,
    pe: 2,
    san: 8,
    freeSkills: 2,
    proficiencies: [],
    summary: '+2 PE, +8 SAN • Ocultismo e Vontade + 2 perícias à escolha • Escolhido pelo Outro Lado (3 rituais)',
  },
};

export function isSurvivorClass(cls?: string): boolean {
  return cls === 'sobrevivente';
}

export function isZeroNexCivilianClass(cls?: string): boolean {
  return cls === 'mundano' || cls === 'sobrevivente';
}

export function getSurvivorTrailDef(trailId?: string): SurvivorTrailDefinition | undefined {
  return SAH_SURVIVOR_TRAILS.find((t) => t.id === trailId);
}

/** Constrói a habilidade Durão (Estágio 2), que sobe de +4 PV para +6 PV a partir do Estágio 3 (SaH p. 31). */
export function buildSurvivorTrailAbility(
  trail: SurvivorTrailDefinition,
  stagePower: 2 | 4,
  currentStage: number
): CharacterAbility {
  const p = trail.powers.find((pw) => pw.stage === stagePower)!;
  const isDurao2 = trail.id === 'durao' && stagePower === 2;
  const duraoPv = currentStage >= 3 ? 6 : 4;
  return {
    id: p.id,
    name: p.name,
    category: 'classe',
    cost: p.cost,
    description: p.description,
    isActive: p.isActive,
    sourceId: SAH,
    modifiers: isDurao2
      ? [{ id: 'mod-surv-durao-pv', targetType: 'vital_max', targetKey: 'pv', value: duraoPv }]
      : p.modifiers,
  };
}

/**
 * Calcula PV, PE e SAN base de:
 * 1) Um Sobrevivente ativo (`characterClass === 'sobrevivente'`, Estágios 1–5):
 *    PV = 8 + VIG + 2*(stage - 1), PE = 2 + PRE + 1*(stage - 1), SAN = 8 + 2*(stage - 1)
 * 2) Um ex-Sobrevivente recrutado pela Ordem (`recruitedFromSurvivorStage >= 1`, NEX >= 5%):
 *    Base em NEX 5% = vitais do último estágio de sobrevivente + bônus de recrutamento da classe;
 *    a cada NEX acima de 5%, soma a progressão normal da classe da Ordem!
 */
export function calculateSurvivorOrRecruitedBaseVitals(opts: {
  characterClass: OrdemSheetData['characterClass'];
  attributes: OrdemAttributes;
  nex: number;
  stage: number;
  recruitedFromSurvivorStage?: number;
  halvesInitialSanity?: boolean;
  extraPeOddNex?: boolean;
  transcendedCount?: number;
  permanentPvSacrificed?: number;
  permanentPeSacrificed?: number;
  classPerNex?: { pvPerNex: number; pePerNex: number; sanPerNex: number };
}): { pvMax: number; peMax: number; sanMax: number } {
  const effectiveSurvStage = Math.max(
    1,
    Math.min(
      5,
      opts.characterClass === 'sobrevivente'
        ? opts.stage || 1
        : opts.recruitedFromSurvivorStage || 1
    )
  );
  const stageSteps = effectiveSurvStage - 1;
  const initSan = opts.halvesInitialSanity ? 4 : 8;

  let pv = 8 + opts.attributes.vig + stageSteps * 2;
  let pe = 2 + opts.attributes.pre + stageSteps * 1;
  let san = initSan + stageSteps * 2;

  if (opts.characterClass !== 'sobrevivente' && opts.characterClass !== 'mundano') {
    const rec = SURVIVOR_RECRUITMENT_BONUSES[opts.characterClass];
    if (rec) {
      pv += rec.pv;
      pe += rec.pe;
      san += rec.san;
    }
    const totalSteps =
      opts.nex <= 5 ? 1 : opts.nex === 99 ? 20 : Math.max(1, Math.floor(opts.nex / 5));
    const nexStepsAfterFirst = Math.max(0, totalSteps - 1);
    const perNex = opts.classPerNex || { pvPerNex: 0, pePerNex: 0, sanPerNex: 0 };
    pv += nexStepsAfterFirst * (perNex.pvPerNex + opts.attributes.vig);
    const oddNexThresholds = [5, 15, 25, 35, 45, 55, 65, 75, 85, 95, 99];
    const univBonus = opts.extraPeOddNex
      ? oddNexThresholds.filter((t) => opts.nex >= t).length
      : 0;
    pe += nexStepsAfterFirst * (perNex.pePerNex + opts.attributes.pre) + univBonus;
    const effSanSteps = Math.max(0, nexStepsAfterFirst - (opts.transcendedCount || 0));
    san += effSanSteps * perNex.sanPerNex;
  } else if (opts.extraPeOddNex) {
    pe += 1;
  }

  pv -= Math.max(0, opts.permanentPvSacrificed || 0);
  pe -= Math.max(0, opts.permanentPeSacrificed || 0);

  return {
    pvMax: Math.max(1, pv),
    peMax: Math.max(1, pe),
    sanMax: Math.max(1, san),
  };
}

export function hasPancadaForteActive(abilities: CharacterAbility[]): boolean {
  return abilities.some((a) => a.id === 'surv-trail-durao-4');
}

export function hasPancadaForteAeDiscount(abilities: CharacterAbility[]): boolean {
  return abilities.some((a) => a.id === 'surv-recruit-pancada-forte' && a.isActive !== false);
}

export function hasEntendidoActive(abilities: CharacterAbility[]): boolean {
  return abilities.some((a) => a.id === 'surv-trail-esperto-4');
}

export function hasEntendidoPeritoDiscount(abilities: CharacterAbility[]): boolean {
  return abilities.some((a) => a.id === 'surv-recruit-entendido' && a.isActive !== false);
}

/** Empenho (Sobrevivente Estágio 1): 1 PE para +2 em um teste de perícia. */
export function isEmpenhoAbility(ab: CharacterAbility): boolean {
  return (ab.name || '').trim().toLowerCase() === 'empenho';
}

export function hasEmpenho(abilities: CharacterAbility[]): boolean {
  return abilities.some(isEmpenhoAbility);
}

export function isSahSurvivorControlled(ab: CharacterAbility): boolean {
  return (
    ab.id === 'surv-trail-esoterico-2' ||
    ab.id === 'surv-cicatrizado' ||
    isEmpenhoAbility(ab)
  );
}

/** Constrói um ritual aprendido (Iniciado Estágio 4 ou Recrutamento Ocultista), suportando "id:Elemento" para Amaldiçoar Arma. */
export function buildLearnedRitualAbility(
  rawRitualChoice: string,
  compendiumEntries: CompendiumEntryData[],
  idPrefix: string
): CharacterAbility | null {
  const [rId, chosenEl] = rawRitualChoice.split(':');
  const rEntry = compendiumEntries.find((e) => e.id === rId && e.category === 'spell');
  if (!rEntry) return null;
  const isAmaldicoar =
    rEntry.id === 'ord-rit-amaldicoar-arma' ||
    rEntry.name.toLowerCase().includes('amaldiçoar arma');
  return {
    id: chosenEl
      ? `${idPrefix}-${rEntry.id}-${chosenEl.toLowerCase()}`
      : `${idPrefix}-${rEntry.id}`,
    name: chosenEl ? `Amaldiçoar Arma — ${chosenEl} (1º Círculo)` : rEntry.name,
    sourceId: rEntry.metadata?.sourceId || 'ordem-base',
    category: 'ritual',
    cost: rEntry.cost,
    element: chosenEl || rEntry.metadata?.element,
    description: chosenEl ? `[Elemento: ${chosenEl}] ${rEntry.description}` : rEntry.description,
    damageFormula: isAmaldicoar ? undefined : rEntry.metadata?.damageFormula,
    isActive: false,
    modifiers: rEntry.modifiers || [],
  };
}

export interface AdvanceSurvivorStageChoices {
  /** Estágio 2: trilha de sobrevivente */
  trailId?: SurvivorTrailId;
  /** Estágio 2 (Esperto) ou Estágio 3 (se subiu INT): perícia extra treinada */
  extraTrainedSkillId?: string;
  /** Estágio 3: atributo aumentado (+1, máx 3) */
  attrKey?: keyof OrdemAttributes;
  /** Estágio 4 (Esperto — Entendido): 2 perícias treinadas (exceto Luta e Pontaria) */
  entendidoSkillIds?: string[];
  /** Estágio 4 (Esotérico — Iniciado): 1 ritual de 1º círculo ("id" ou "id:Elemento") */
  iniciadoRitualId?: string;
  /** Estágio 5 (Cicatrizado): elemento do trauma paranormal */
  cicatrizadoElement?: OrdemElement;
}

export function advanceSurvivorStage(
  sheet: OrdemSheetData,
  choices: AdvanceSurvivorStageChoices,
  compendiumEntries: CompendiumEntryData[]
): OrdemSheetData {
  const currentStage = Math.max(1, Math.min(4, Number(sheet.survivorStage || 1))) as 1 | 2 | 3 | 4;
  const nextStage = (currentStage + 1) as SurvivorStage;
  const nextAttrs: OrdemAttributes = { ...sheet.attributes };
  let nextSkills: OrdemSkill[] = sheet.skills.map((s) => ({ ...s }));
  let nextAbilities: CharacterAbility[] = [...(sheet.abilities || [])];
  let nextTrail = sheet.survivorTrail || (sheet.trail as SurvivorTrailId | undefined);
  let nextEntendido = sheet.entendidoSkills ? [...sheet.entendidoSkills] : undefined;
  let nextCicatrizadoEl = sheet.cicatrizadoElement;

  const trainSkill = (skillId?: string) => {
    if (!skillId) return;
    nextSkills = nextSkills.map((s) =>
      s.id === skillId && s.trainingDegree < 5 ? { ...s, trainingDegree: 5 } : s
    );
  };

  if (nextStage === 2 && choices.trailId) {
    nextTrail = choices.trailId;
    const tDef = getSurvivorTrailDef(choices.trailId);
    if (tDef) {
      nextAbilities = nextAbilities.filter((a) => !a.id.startsWith('surv-trail-'));
      nextAbilities.push(buildSurvivorTrailAbility(tDef, 2, 2));
      if (choices.trailId === 'esperto') {
        trainSkill(choices.extraTrainedSkillId);
      }
    }
  }

  if (nextStage === 3 && choices.attrKey) {
    nextAttrs[choices.attrKey] = Math.min(3, (nextAttrs[choices.attrKey] || 0) + 1);
    if (choices.attrKey === 'int') {
      trainSkill(choices.extraTrainedSkillId);
    }
    // Durão (Estágio 2) ganha +2 PV adicionais ao subir para o 3º estágio (+4 -> +6 PV)
    if (nextTrail === 'durao') {
      const tDef = getSurvivorTrailDef('durao')!;
      nextAbilities = nextAbilities.map((a) =>
        a.id === 'surv-trail-durao-2' ? buildSurvivorTrailAbility(tDef, 2, 3) : a
      );
    }
  }

  if (nextStage === 4 && nextTrail) {
    const tDef = getSurvivorTrailDef(nextTrail);
    if (tDef && !nextAbilities.some((a) => a.id === tDef.powers[1].id)) {
      nextAbilities.push(buildSurvivorTrailAbility(tDef, 4, 4));
    }
    if (nextTrail === 'esperto' && choices.entendidoSkillIds) {
      nextEntendido = choices.entendidoSkillIds.slice(0, 2);
    }
    if (nextTrail === 'esoterico' && choices.iniciadoRitualId) {
      const rit = buildLearnedRitualAbility(
        choices.iniciadoRitualId,
        compendiumEntries,
        'rit-surv-iniciado'
      );
      if (rit) nextAbilities.push(rit);
    }
  }

  if (nextStage === 5 && choices.cicatrizadoElement) {
    nextCicatrizadoEl = choices.cicatrizadoElement;
    if (!nextAbilities.some((a) => a.id === SAH_CICATRIZADO_ABILITY_DEF.id)) {
      nextAbilities.push({
        id: SAH_CICATRIZADO_ABILITY_DEF.id,
        name: `${SAH_CICATRIZADO_ABILITY_DEF.name} — ${choices.cicatrizadoElement}`,
        category: 'classe',
        cost: 0,
        element: choices.cicatrizadoElement,
        chosenElement: choices.cicatrizadoElement,
        description: SAH_CICATRIZADO_ABILITY_DEF.description,
        isActive: true,
        sourceId: SAH,
        modifiers: [],
      });
    }
  }

  return {
    ...sheet,
    characterClass: 'sobrevivente',
    nex: 0,
    survivorStage: nextStage,
    survivorTrail: nextTrail,
    trail: nextTrail,
    attributes: nextAttrs,
    skills: nextSkills,
    abilities: nextAbilities,
    entendidoSkills: nextEntendido,
    cicatrizadoElement: nextCicatrizadoEl,
  };
}

export interface SurvivorRecruitmentChoices {
  targetClass: 'combatente' | 'especialista' | 'ocultista';
  combatAttackSkill?: 'luta' | 'pontaria';
  combatDefenseSkill?: 'fortitude' | 'reflexos';
  freeSkillIds: string[];
  peritoSkillIds?: string[];
  chosenRitualIds?: string[];
}

export function recruitSurvivorToOrdem(
  sheet: OrdemSheetData,
  choices: SurvivorRecruitmentChoices,
  targetClassDef: OrdemClassDefinition,
  compendiumEntries: CompendiumEntryData[]
): OrdemSheetData {
  const stageReached = Math.max(1, Math.min(5, Number(sheet.survivorStage || 1))) as SurvivorStage;
  const survTrail = (sheet.survivorTrail || sheet.trail) as SurvivorTrailId | undefined;
  const recBonus = SURVIVOR_RECRUITMENT_BONUSES[choices.targetClass];

  // 1. Treinar perícias do recrutamento
  const toTrain = new Set<string>(choices.freeSkillIds);
  if (choices.targetClass === 'combatente') {
    if (choices.combatAttackSkill) toTrain.add(choices.combatAttackSkill);
    if (choices.combatDefenseSkill) toTrain.add(choices.combatDefenseSkill);
  } else if (choices.targetClass === 'ocultista') {
    toTrain.add('ocultismo');
    toTrain.add('vontade');
  }

  const nextSkills: OrdemSkill[] = sheet.skills.map((s) =>
    toTrain.has(s.id) && s.trainingDegree < 5 ? { ...s, trainingDegree: 5 } : s
  );

  // 2. Proficiências acumuladas
  const nextProficiencies = [...(sheet.proficiencies || ['Armas simples'])];
  for (const p of recBonus.proficiencies) {
    if (!nextProficiencies.some((ex) => ex.toLowerCase() === p.toLowerCase())) {
      nextProficiencies.push(p);
    }
  }

  // 3. Habilidades: preserva as de sobrevivente (convertendo Pancada Forte / Entendido conforme p. 31-32) e adiciona as iniciais da nova classe
  let nextAbilities: CharacterAbility[] = [...(sheet.abilities || [])];
  let nextEntendido = sheet.entendidoSkills;

  if (choices.targetClass === 'combatente' && nextAbilities.some((a) => a.id === 'surv-trail-durao-4')) {
    nextAbilities = nextAbilities.filter((a) => a.id !== 'surv-trail-durao-4');
    nextAbilities.push({
      id: 'surv-recruit-pancada-forte',
      name: 'Treinamento Especial: Pancada Forte (-1 PE em Ataque Especial)',
      category: 'classe',
      cost: 0,
      description: 'Ao tornar-se Combatente, substitui Pancada Forte por -1 PE no custo de ativação de Ataque Especial (SaH p. 31).',
      isActive: true,
      sourceId: SAH,
      modifiers: [],
    });
  }

  if (choices.targetClass === 'especialista' && nextAbilities.some((a) => a.id === 'surv-trail-esperto-4')) {
    nextAbilities = nextAbilities.filter((a) => a.id !== 'surv-trail-esperto-4');
    nextEntendido = undefined;
    nextAbilities.push({
      id: 'surv-recruit-entendido',
      name: 'Treinamento Especial: Entendido (-1 PE em Perito)',
      category: 'classe',
      cost: 0,
      description: 'Ao tornar-se Especialista, substitui Entendido por -1 PE no custo de ativação de Perito (SaH p. 32).',
      isActive: true,
      sourceId: SAH,
      modifiers: [],
    });
  }

  for (let idx = 0; idx < targetClassDef.initialAbilities.length; idx++) {
    const ab = targetClassDef.initialAbilities[idx];
    if (!nextAbilities.some((ex) => ex.name.toLowerCase() === ab.name.toLowerCase())) {
      nextAbilities.push({
        id: `cls-${targetClassDef.id}-${idx}`,
        name: ab.name,
        category: 'classe',
        cost: ab.cost,
        description: ab.description,
        isActive: ab.cost === 0,
        sourceId: targetClassDef.sourceId || 'ordem-base',
        modifiers: ab.modifiers || [],
      });
    }
  }

  if (choices.targetClass === 'ocultista' && choices.chosenRitualIds) {
    for (const rawRit of choices.chosenRitualIds) {
      const builtRit = buildLearnedRitualAbility(rawRit, compendiumEntries, 'rit-recruit');
      if (builtRit && !nextAbilities.some((ex) => ex.id === builtRit.id)) {
        nextAbilities.push(builtRit);
      }
    }
  }

  const nextPatent =
    !sheet.patent || sheet.patent === 'Mundano' || sheet.patent === 'Sobrevivente'
      ? 'Recruta'
      : sheet.patent;

  return {
    ...sheet,
    characterClass: choices.targetClass,
    nex: 5,
    patent: nextPatent,
    trail: undefined, // Liberado para escolher Trilha de Combatente/Especialista/Ocultista em NEX 10%
    survivorStage: stageReached,
    survivorTrail: survTrail,
    recruitedFromSurvivorStage: stageReached,
    entendidoSkills: nextEntendido,
    peritoSkills:
      choices.targetClass === 'especialista'
        ? (choices.peritoSkillIds || []).slice(0, 2)
        : sheet.peritoSkills,
    proficiencies: nextProficiencies,
    skills: nextSkills,
    abilities: nextAbilities,
  };
}
