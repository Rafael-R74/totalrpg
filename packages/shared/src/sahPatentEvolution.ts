import type { OrdemSheetData } from './index';
import type { OrdemSeriesRules } from './seriesRules';
import {
  getComprehensionLimitsMode,
  isComprehensionLimitsActive,
} from './sahSeriesRulesE3';

export type OrdemPatentId =
  | 'recruta'
  | 'operador'
  | 'agente_especial'
  | 'oficial_operacoes'
  | 'agente_elite';

export interface PatentEvolutionTierDef {
  id: OrdemPatentId;
  rank: 1 | 2 | 3 | 4 | 5;
  name: string;
  minPrestige: number;
  pdLimit: number;
  recoveryBase: number;
  equivalentLevel: number;
  equivalentNex: number;
  maxCircle: 1 | 2 | 3 | 4;
  grantsAttrIncrease: boolean;
  grantsClassPower: boolean;
  grantsTrainingUpgrade: boolean;
  trailStage: 'first_10' | 'second_40' | 'third_65_or_fourth_99' | null;
  ocultistaBaseNewRituals: number;
  creditLimit: string;
  categoryLimits: { 1: number; 2: number; 3: number; 4: number };
}

/** Tabela 2.6: Benefícios por Patente (SaH p. 108–112) */
export const SAH_PATENT_EVOLUTION_TIERS: PatentEvolutionTierDef[] = [
  {
    id: 'recruta',
    rank: 1,
    name: 'Recruta',
    minPrestige: 0,
    pdLimit: 1,
    recoveryBase: 1,
    equivalentLevel: 1,
    equivalentNex: 5,
    maxCircle: 1,
    grantsAttrIncrease: false,
    grantsClassPower: false,
    grantsTrainingUpgrade: false,
    trailStage: null,
    ocultistaBaseNewRituals: 0,
    creditLimit: 'Baixo',
    categoryLimits: { 1: 2, 2: 0, 3: 0, 4: 0 },
  },
  {
    id: 'operador',
    rank: 2,
    name: 'Operador',
    minPrestige: 20,
    pdLimit: 3,
    recoveryBase: 2,
    equivalentLevel: 3,
    equivalentNex: 15,
    maxCircle: 1,
    grantsAttrIncrease: true,
    grantsClassPower: true,
    grantsTrainingUpgrade: false,
    trailStage: null,
    ocultistaBaseNewRituals: 2,
    creditLimit: 'Médio',
    categoryLimits: { 1: 3, 2: 1, 3: 0, 4: 0 },
  },
  {
    id: 'agente_especial',
    rank: 3,
    name: 'Agente Especial',
    minPrestige: 50,
    pdLimit: 6,
    recoveryBase: 3,
    equivalentLevel: 6,
    equivalentNex: 30,
    maxCircle: 2,
    grantsAttrIncrease: false,
    grantsClassPower: true,
    grantsTrainingUpgrade: true,
    trailStage: 'first_10',
    ocultistaBaseNewRituals: 2,
    creditLimit: 'Médio',
    categoryLimits: { 1: 3, 2: 2, 3: 1, 4: 0 },
  },
  {
    id: 'oficial_operacoes',
    rank: 4,
    name: 'Oficial de Operações',
    minPrestige: 100,
    pdLimit: 10,
    recoveryBase: 4,
    equivalentLevel: 10,
    equivalentNex: 50,
    maxCircle: 3,
    grantsAttrIncrease: true,
    grantsClassPower: true,
    grantsTrainingUpgrade: false,
    trailStage: 'second_40',
    ocultistaBaseNewRituals: 2,
    creditLimit: 'Alto',
    categoryLimits: { 1: 3, 2: 3, 3: 2, 4: 1 },
  },
  {
    id: 'agente_elite',
    rank: 5,
    name: 'Agente de Elite',
    minPrestige: 200,
    pdLimit: 15,
    recoveryBase: 5,
    equivalentLevel: 15,
    equivalentNex: 75,
    maxCircle: 4,
    grantsAttrIncrease: false,
    grantsClassPower: true,
    grantsTrainingUpgrade: true,
    trailStage: 'third_65_or_fourth_99',
    ocultistaBaseNewRituals: 2,
    creditLimit: 'Ilimitado',
    categoryLimits: { 1: 3, 2: 3, 3: 3, 4: 2 },
  },
];

export const PATENT_CLASS_VITALS_CONFIG: Record<
  'combatente' | 'especialista' | 'ocultista',
  {
    initialPv: number;
    pvPerRank: number;
    initialPd: number;
    pdPerRank: number;
    trainingUpgradeBase: number;
  }
> = {
  combatente: {
    initialPv: 20,
    pvPerRank: 10,
    initialPd: 8,
    pdPerRank: 4,
    trainingUpgradeBase: 2,
  },
  especialista: {
    initialPv: 16,
    pvPerRank: 8,
    initialPd: 12,
    pdPerRank: 6,
    trainingUpgradeBase: 5,
  },
  ocultista: {
    initialPv: 12,
    pvPerRank: 6,
    initialPd: 16,
    pdPerRank: 8,
    trainingUpgradeBase: 3,
  },
};

function normalizePatentKey(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Em campanha, `seriesRules.patentEvolution` governa a ficha.
 * Fora de campanha (Cofre Livre), usa `sheetData.usePatentEvolution`.
 * Classes civis de NEX 0% (mundano / sobrevivente) seguem as próprias regras até o recrutamento.
 */
export function isPatentEvolutionActive(
  sheetData?: Pick<Partial<OrdemSheetData>, 'usePatentEvolution' | 'characterClass'> | null,
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): boolean {
  if (
    sheetData?.characterClass === 'sobrevivente' ||
    sheetData?.characterClass === 'mundano'
  ) {
    return false;
  }
  return isInCampaign
    ? Boolean(seriesRules?.patentEvolution)
    : Boolean(sheetData?.usePatentEvolution);
}

export function getPatentEvolutionTier(patentName?: string | null): PatentEvolutionTierDef {
  const norm = normalizePatentKey(patentName);
  const found = SAH_PATENT_EVOLUTION_TIERS.find(
    (t) => normalizePatentKey(t.name) === norm || normalizePatentKey(t.id) === norm
  );
  return found || SAH_PATENT_EVOLUTION_TIERS[0];
}

export function getNextPatentEvolutionTier(
  patentName?: string | null
): PatentEvolutionTierDef | null {
  const cur = getPatentEvolutionTier(patentName);
  return SAH_PATENT_EVOLUTION_TIERS.find((t) => t.rank === cur.rank + 1) || null;
}

/**
 * Na Evolução por Patentes (SaH p. 109), perder Pontos de Prestígio NUNCA rebaixa a patente atual.
 * Ao ganhar pontos suficientes para subir, sobe ou mantém a patente maior.
 */
export function resolveNonDemotingPatent(
  currentPatent: string | undefined | null,
  nextPrestigePoints: number
): string {
  const curTier = getPatentEvolutionTier(currentPatent);
  const byPrestige =
    [...SAH_PATENT_EVOLUTION_TIERS]
      .reverse()
      .find((t) => nextPrestigePoints >= t.minPrestige) || SAH_PATENT_EVOLUTION_TIERS[0];
  return byPrestige.rank > curTier.rank ? byPrestige.name : curTier.name;
}

export function calculatePatentEvolutionBasePv(
  characterClass: OrdemSheetData['characterClass'],
  vigAttr: number,
  patentName?: string | null,
  permanentPvSacrificed = 0
): number {
  const clsKey: 'combatente' | 'especialista' | 'ocultista' =
    characterClass === 'especialista' || characterClass === 'ocultista'
      ? characterClass
      : 'combatente';
  const cfg = PATENT_CLASS_VITALS_CONFIG[clsKey];
  const tier = getPatentEvolutionTier(patentName);
  const stepsAfterRecruta = Math.max(0, tier.rank - 1);
  const vig = Math.trunc(Number(vigAttr || 0));
  const rawPv =
    cfg.initialPv + vig + stepsAfterRecruta * (cfg.pvPerRank + vig) - Math.max(0, permanentPvSacrificed);
  return Math.max(1, rawPv);
}

export function calculatePatentEvolutionBasePd(
  sheetData?: Partial<OrdemSheetData> | null
): number {
  const cls = sheetData?.characterClass;
  const clsKey: 'combatente' | 'especialista' | 'ocultista' =
    cls === 'especialista' || cls === 'ocultista' ? cls : 'combatente';
  const cfg = PATENT_CLASS_VITALS_CONFIG[clsKey];
  const tier = getPatentEvolutionTier(sheetData?.patent);
  const stepsAfterRecruta = Math.max(0, tier.rank - 1);
  const pre = Math.trunc(Number(sheetData?.attributes?.pre ?? 0));
  const permanentSacrificed = Math.max(0, Number(sheetData?.permanentPeSacrificed || 0));

  const normOrig = (sheetData?.origin || '').trim().toLowerCase();
  const isUniversitario =
    normOrig === 'universitario' ||
    normOrig === 'universitário' ||
    sheetData?.originMeta?.flashbackOriginId === 'universitario';
  // Dedicação: +1 PD e mais 1 a cada NEX ímpar, contado pelo NEX equivalente da patente
  const univBonus = isUniversitario
    ? [5, 15, 25, 35, 45, 55, 65, 75].filter((n) => tier.equivalentNex >= n).length
    : 0;

  const total =
    cfg.initialPd +
    pre +
    stepsAfterRecruta * (cfg.pdPerRank + pre) +
    univBonus -
    permanentSacrificed;

  return Math.max(1, total);
}

/** Tabela 2.7: Ataque Especial (1 PD/+5 em Recruta/Operador, 2 PD/+10 em Especial, 3 PD/+15 em Oficial, 4 PD/+20 em Elite). */
export function getPatentAtaqueEspecialTiers(patentName?: string | null): Array<{
  peCost: number;
  totalBonus: number;
  minNex: number;
}> {
  const tier = getPatentEvolutionTier(patentName);
  const all = [
    { peCost: 1, totalBonus: 5, minNex: 5, minRank: 1 },
    { peCost: 2, totalBonus: 10, minNex: 30, minRank: 3 },
    { peCost: 3, totalBonus: 15, minNex: 50, minRank: 4 },
    { peCost: 4, totalBonus: 20, minNex: 75, minRank: 5 },
  ];
  return all
    .filter((t) => tier.rank >= t.minRank)
    .map(({ peCost, totalBonus, minNex }) => ({ peCost, totalBonus, minNex }));
}

/** Tabela 2.8: Perito (1 PD/+1d6 em Recruta/Operador, 2 PD/+1d8 em Especial, 3 PD/+1d10 em Oficial, 4 PD/+1d12 em Elite). */
export function getPatentPeritoTiers(patentName?: string | null): Array<{
  dice: 6 | 8 | 10 | 12;
  cost: number;
  minRank: number;
}> {
  const tier = getPatentEvolutionTier(patentName);
  const all: Array<{ dice: 6 | 8 | 10 | 12; cost: number; minRank: number }> = [
    { dice: 6, cost: 1, minRank: 1 },
    { dice: 8, cost: 2, minRank: 3 },
    { dice: 10, cost: 3, minRank: 4 },
    { dice: 12, cost: 4, minRank: 5 },
  ];
  return all.filter((t) => tier.rank >= t.minRank);
}

export function getPatentMaxRitualCircle(patentName?: string | null): 1 | 2 | 3 | 4 {
  return getPatentEvolutionTier(patentName).maxCircle;
}

export function getPatentOcultistaRitualGainOnPromotion(
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): 0 | 1 | 2 {
  if (!isComprehensionLimitsActive(seriesRules, isInCampaign)) return 2;
  return getComprehensionLimitsMode(seriesRules) === 'field' ? 0 : 1;
}

export function getPatentOcultistaInitialRitualCount(
  patentName?: string | null,
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): number {
  const tier = getPatentEvolutionTier(patentName);
  const perPromo = getPatentOcultistaRitualGainOnPromotion(seriesRules, isInCampaign);
  return 3 + Math.max(0, tier.rank - 1) * perPromo;
}

/** Trilhas sob Evolução por Patentes: 1ª em Agente Especial (10%), 2ª em Oficial (40%), 3ª (65%) OU 4ª (99%) em Elite. */
export function getPatentUnlockedTrailPowers(
  patentName?: string | null,
  eliteChoice: 65 | 99 = 65
): number[] {
  const tier = getPatentEvolutionTier(patentName);
  if (tier.rank < 3) return [];
  if (tier.rank === 3) return [10];
  if (tier.rank === 4) return [10, 40];
  return [10, 40, eliteChoice === 99 ? 99 : 65];
}

/**
 * Agente de Elite que escolheu o poder de 99% não tem o de 65%, mesmo com NEX equivalente 75.
 * (Personagem comum com NEX 99% tem os dois.)
 */
export function skippedTrail65Power(
  trailId: string | undefined | null,
  abilities?: Array<{ id: string }> | null
): boolean {
  const ids = new Set((abilities || []).map((a) => a.id));
  return ids.has(`trail-${trailId}-99`) && !ids.has(`trail-${trailId}-65`);
}

/** Círculo do ritual extra do Graduado em cada promoção (1º ao entrar na trilha, depois o círculo novo). */
export function getPatentGraduadoExtraRitualCircle(rank: number): 1 | 3 | 4 | null {
  return rank === 3 ? 1 : rank === 4 ? 3 : rank === 5 ? 4 : null;
}

export interface MissionPrestigeDeltaInput {
  caseSolved?: boolean;
  extraClues?: number;
  innocentDeaths?: number;
  partyDeaths?: number;
  manualDelta?: number;
}

export const SAH_MISSION_PRESTIGE_EVENTS = [
  { id: 'case_solved', label: 'Solução do caso (1x por missão)', delta: 10 },
  { id: 'extra_clue', label: 'Pista adicional relevante (máx. 3x)', delta: 2 },
  { id: 'innocent_death', label: 'Morte de inocente relacionada ao caso', delta: -2 },
  { id: 'party_death', label: 'Morte de membro da equipe', delta: -5 },
] as const;

export function computeMissionPrestigeDelta(input: MissionPrestigeDeltaInput): number {
  const solved = input.caseSolved ? 10 : 0;
  const clues = Math.max(0, Math.min(3, Math.trunc(Number(input.extraClues || 0)))) * 2;
  const innocents = Math.max(0, Math.trunc(Number(input.innocentDeaths || 0))) * -2;
  const party = Math.max(0, Math.trunc(Number(input.partyDeaths || 0))) * -5;
  const manual = Math.trunc(Number(input.manualDelta || 0));
  return solved + clues + innocents + party + manual;
}
