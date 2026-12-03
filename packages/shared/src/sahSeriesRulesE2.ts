import type { ComputedBonuses } from './ruleEngine';
import type { OrdemAttributes, OrdemSheetData } from './index';
import type { OrdemSeriesRules } from './seriesRules';
import { getEffectiveClassProgressionNex } from './sahSeriesRulesMechanics';
import {
  calculatePatentEvolutionBasePd,
  isPatentEvolutionActive,
} from './sahPatentEvolution';

export type OrdemPdMentalState = 'sao' | 'perturbado' | 'enlouquecendo';

export interface OrdemDebilitatingInjury {
  id: string;
  attribute: keyof OrdemAttributes;
  treatedInInterlude?: boolean;
  createdAt: number;
  note?: string;
}

export interface OrdemPermanentLesao {
  id: string;
  attribute: keyof OrdemAttributes;
  createdAt: number;
  note?: string;
}

export interface OrdemPdResolvedState {
  active: boolean;
  basePdMax: number;
  effectivePdMax: number;
  pdCurrent: number;
  tempPd: number;
  tempPdMax: number;
  mentalState: OrdemPdMentalState;
  isPerturbado: boolean;
  isEnlouquecendo: boolean;
  isMonstruoso75Plus: boolean;
  isMonstruoso99: boolean;
}

export const INJURY_ATTRIBUTE_LABELS: Record<keyof OrdemAttributes, string> = {
  agi: 'Agilidade',
  for: 'Força',
  int: 'Intelecto',
  pre: 'Presença',
  vig: 'Vigor',
};

export function isDeterminationPointsActive(
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false,
  sheetData?: Pick<Partial<OrdemSheetData>, 'usePatentEvolution' | 'characterClass'> | null
): boolean {
  if (isInCampaign) {
    return Boolean(seriesRules?.determinationPoints || seriesRules?.patentEvolution);
  }
  return Boolean(
    sheetData?.usePatentEvolution &&
      sheetData?.characterClass !== 'sobrevivente' &&
      sheetData?.characterClass !== 'mundano'
  );
}

export function isDebilitatingInjuriesActive(
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): boolean {
  return Boolean(isInCampaign && seriesRules?.debilitatingInjuries);
}

export function isPermanentLesoesActive(
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): boolean {
  return Boolean(isInCampaign && seriesRules?.injuries);
}

/**
 * Converte rolagem de 1d6 na tabela oficial de Ferimentos Debilitantes / Lesões:
 * 1 Agilidade, 2 Força, 3 Intelecto, 4 Presença, 5 Vigor, 6 sem perda/superficial.
 */
export function rollInjuryAttribute1d6(d6Roll: number): keyof OrdemAttributes | null {
  switch (Math.trunc(d6Roll)) {
    case 1:
      return 'agi';
    case 2:
      return 'for';
    case 3:
      return 'int';
    case 4:
      return 'pre';
    case 5:
      return 'vig';
    default:
      return null;
  }
}

const PD_CLASS_CONFIG: Record<
  'combatente' | 'especialista' | 'ocultista',
  { initialBase: number; perStep: number; recruitBonus: number }
> = {
  combatente: { initialBase: 6, perStep: 3, recruitBonus: 0 },
  especialista: { initialBase: 8, perStep: 4, recruitBonus: 3 },
  ocultista: { initialBase: 10, perStep: 5, recruitBonus: 6 },
};

const ODD_NEX_THRESHOLDS = [5, 15, 25, 35, 45, 55, 65, 75, 85, 95, 99];

/**
 * Calcula os Pontos de Determinação (PD) base segundo "Jogando sem Sanidade" (SaH p. 104–105):
 * - Combatente: 6 + PRE (+3 + PRE por grau após o 1º)
 * - Especialista: 8 + PRE (+4 + PRE por grau após o 1º)
 * - Ocultista: 10 + PRE (+5 + PRE por grau após o 1º)
 * - Sobrevivente: 4 + PRE (+2 por estágio após o 1º, sem somar PRE)
 * - Mundano: 4 + PRE
 */
export function calculateOrdemBasePdMax(
  sheetData?: Partial<OrdemSheetData> | null,
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): number {
  const cls = sheetData?.characterClass || 'combatente';
  const pre = Number(sheetData?.attributes?.pre ?? 0);
  const normOrig = (sheetData?.origin || '').trim().toLowerCase();
  const isUniversitario =
    normOrig === 'universitario' ||
    normOrig === 'universitário' ||
    sheetData?.originMeta?.flashbackOriginId === 'universitario';
  const permanentSacrificed = Math.max(0, Number(sheetData?.permanentPeSacrificed || 0));

  if (cls === 'sobrevivente') {
    const stage = Math.max(1, Math.min(5, Number(sheetData?.survivorStage || 1)));
    const survPd = 4 + pre + (stage - 1) * 2 + (isUniversitario ? 1 : 0) - permanentSacrificed;
    return Math.max(1, survPd);
  }

  if (cls === 'mundano') {
    const mundanoPd = 4 + pre + (isUniversitario ? 1 : 0) - permanentSacrificed;
    return Math.max(1, mundanoPd);
  }

  if (isPatentEvolutionActive(sheetData, seriesRules, isInCampaign)) {
    return calculatePatentEvolutionBasePd(sheetData);
  }

  const progNex = getEffectiveClassProgressionNex(sheetData, seriesRules, isInCampaign);
  const totalSteps =
    progNex <= 5 ? 1 : progNex === 99 ? 20 : Math.max(1, Math.floor(progNex / 5));
  const stepsAfterFirst = Math.max(0, totalSteps - 1);
  const cfg = PD_CLASS_CONFIG[cls] || PD_CLASS_CONFIG.combatente;
  const univBonus = isUniversitario
    ? ODD_NEX_THRESHOLDS.filter((t) => progNex >= t).length
    : 0;

  if (sheetData?.recruitedFromSurvivorStage && sheetData.recruitedFromSurvivorStage >= 1) {
    const recStage = Math.max(1, Math.min(5, Number(sheetData.recruitedFromSurvivorStage)));
    const survBase = 4 + pre + (recStage - 1) * 2;
    const total =
      survBase +
      cfg.recruitBonus +
      stepsAfterFirst * (cfg.perStep + pre) +
      univBonus -
      permanentSacrificed;
    return Math.max(1, total);
  }

  const total =
    cfg.initialBase + pre + stepsAfterFirst * (cfg.perStep + pre) + univBonus - permanentSacrificed;
  return Math.max(1, total);
}

/**
 * Resolve o estado completo de PD para uma ficha de Ordem Paranormal.
 */
export function resolveOrdemPdState(
  sheetData?: Partial<OrdemSheetData> | null,
  bonuses?: Pick<ComputedBonuses, 'vitalMax'> | null,
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): OrdemPdResolvedState {
  const active = isDeterminationPointsActive(seriesRules, isInCampaign, sheetData);
  const basePdMax =
    typeof sheetData?.pdMaxOverride === 'number' && sheetData.pdMaxOverride >= 1
      ? Math.trunc(sheetData.pdMaxOverride)
      : calculateOrdemBasePdMax(sheetData, seriesRules, isInCampaign);
  const vitalBonus = (bonuses?.vitalMax?.['pe'] || 0) + (bonuses?.vitalMax?.['pd'] || 0);
  const effectivePdMax = Math.max(1, basePdMax + vitalBonus);
  const pdCurrent =
    clampPdCurrent(sheetData?.pdCurrent, effectivePdMax);
  const tempPd = Math.max(0, Math.trunc(Number(sheetData?.tempPd || 0)));
  const tempPdMax = Math.max(tempPd, Math.trunc(Number(sheetData?.tempPdMax || 0)));

  const abilities = Array.isArray(sheetData?.abilities) ? sheetData.abilities : [];
  const isMonstruoso99 = abilities.some((ab) => ab.id === 'trail-monstruoso-99');
  const isMonstruoso75Plus =
    isMonstruoso99 || abilities.some((ab) => ab.id === 'trail-monstruoso-75');

  const storedState: OrdemPdMentalState =
    sheetData?.pdMentalState === 'enlouquecendo' || sheetData?.pdMentalState === 'perturbado'
      ? sheetData.pdMentalState
      : 'sao';
  const mentalState: OrdemPdMentalState =
    storedState === 'enlouquecendo'
      ? 'enlouquecendo'
      : isMonstruoso75Plus || storedState === 'perturbado'
      ? 'perturbado'
      : 'sao';

  return {
    active,
    basePdMax,
    effectivePdMax,
    pdCurrent,
    tempPd,
    tempPdMax,
    mentalState,
    isPerturbado: mentalState === 'perturbado',
    isEnlouquecendo: mentalState === 'enlouquecendo',
    isMonstruoso75Plus,
    isMonstruoso99,
  };
}

/**
 * Gastar PD voluntariamente (habilidades, rituais, etc.): consome PD temporários primeiro
 * e NUNCA desencadeia Perturbado ou Enlouquecendo.
 */
export function applyPdSpend(
  state: { pdCurrent: number; tempPd: number; tempPdMax?: number; mentalState: OrdemPdMentalState },
  amount: number
): { pdCurrent: number; tempPd: number; tempPdMax: number; mentalState: OrdemPdMentalState } {
  const spend = Math.max(0, Math.trunc(amount));
  const absorbed = Math.min(Math.max(0, state.tempPd), spend);
  const nextTemp = Math.max(0, state.tempPd - absorbed);
  const rem = spend - absorbed;
  const nextPd = Math.max(0, state.pdCurrent - rem);
  const prevTempMax = Math.max(state.tempPd, state.tempPdMax || 0);
  return {
    pdCurrent: nextPd,
    tempPd: nextTemp,
    tempPdMax: nextTemp <= 0 ? 0 : prevTempMax,
    mentalState: state.mentalState,
  };
}

/** Troca "3 PE", "1d4 SAN" e "4 de Sanidade" por PD nos avisos da ficha. */
export function toPdText(text: string): string {
  return text
    .replace(/(\d)\s+(?:PE|SAN)\b/g, '$1 PD')
    .replace(/(\d)\s+(?:pontos? )?de Sanidade\b/g, '$1 PD')
    .replace(/SAN (\d)/g, '$1 PD');
}

/** PD gravados na ficha, limitados ao máximo atual (que pode ter caído depois da gravação). */
export function clampPdCurrent(pdCurrent: unknown, effectivePdMax: number): number {
  return typeof pdCurrent === 'number' && Number.isFinite(pdCurrent)
    ? Math.max(0, Math.min(effectivePdMax, Math.trunc(pdCurrent)))
    : effectivePdMax;
}

/**
 * Perda de PD que não é dano mental (Custo do Paranormal, Preço da Maldição, Apego Angustiado...):
 * não causa Perturbado/Enlouquecendo, exceto no Monstruoso 99%, que enlouquece ao perder qualquer PD.
 */
export function applyPdLoss(
  state: { pdCurrent: number; tempPd: number; tempPdMax?: number; mentalState: OrdemPdMentalState },
  amount: number,
  opts?: { isMonstruoso99?: boolean }
): ReturnType<typeof applyPdMentalDamage> {
  const spent = applyPdSpend(state, amount);
  const madness = Boolean(opts?.isMonstruoso99 && Math.trunc(amount) >= 1);
  return {
    ...spent,
    mentalState: madness ? 'enlouquecendo' : spent.mentalState,
    triggeredEnlouquecendo: madness && state.mentalState !== 'enlouquecendo',
    triggeredPerturbado: false,
  };
}

/** Perturbado: PD estritamente menores que a metade do máximo (sem arredondar a metade). */
export function isPdBelowHalf(pdCurrent: number, effectivePdMax: number): boolean {
  return pdCurrent < effectivePdMax / 2;
}

/**
 * Quando o máximo de PD aumenta (evolução, recrutamento, Transcender, atributos), os PD atuais
 * recebem a diferença, como PV/PE/SAN. Retorna {} se a regra está desligada ou se os PD ainda
 * não foram gravados na ficha (nesse caso já contam como cheios).
 */
export function getPdGrowthPatch(
  prevSheet: Partial<OrdemSheetData>,
  prevBonuses: Pick<ComputedBonuses, 'vitalMax'> | null,
  nextSheet: Partial<OrdemSheetData>,
  nextBonuses: Pick<ComputedBonuses, 'vitalMax'> | null,
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): { pdCurrent?: number; pdMentalState?: OrdemPdMentalState } {
  if (!isDeterminationPointsActive(seriesRules, isInCampaign, nextSheet)) return {};
  if (typeof prevSheet.pdCurrent !== 'number') return {};
  const prev = resolveOrdemPdState(prevSheet, prevBonuses, seriesRules, isInCampaign);
  const next = resolveOrdemPdState(nextSheet, nextBonuses, seriesRules, isInCampaign);
  const delta = Math.max(0, next.effectivePdMax - prev.effectivePdMax);
  if (delta === 0 || prev.mentalState !== 'perturbado') {
    return { pdCurrent: Math.min(next.effectivePdMax, prev.pdCurrent + delta) };
  }
  const rec = applyPdRecovery(prev, delta, next.effectivePdMax, {
    isMonstruoso75Plus: next.isMonstruoso75Plus,
  });
  return { pdCurrent: rec.pdCurrent, pdMentalState: rec.mentalState };
}

/**
 * Sofrer dano mental em PD:
 * - Se dano > PD disponíveis (atuais + temp), entra em Enlouquecendo (Monstruoso 99% entra com >= 1).
 * - Se PD resultar abaixo da metade do máximo, entra em Perturbado (ou fica Enlouquecendo se já estava).
 */
export function applyPdMentalDamage(
  state: { pdCurrent: number; tempPd: number; tempPdMax?: number; mentalState: OrdemPdMentalState },
  damage: number,
  effectivePdMax: number,
  opts?: { isMonstruoso75Plus?: boolean; isMonstruoso99?: boolean }
): {
  pdCurrent: number;
  tempPd: number;
  tempPdMax: number;
  mentalState: OrdemPdMentalState;
  triggeredEnlouquecendo: boolean;
  triggeredPerturbado: boolean;
} {
  const dmg = Math.max(0, Math.trunc(damage));
  const availableBefore = Math.max(0, state.pdCurrent) + Math.max(0, state.tempPd);
  const absorbed = Math.min(Math.max(0, state.tempPd), dmg);
  const nextTemp = Math.max(0, state.tempPd - absorbed);
  const rem = dmg - absorbed;
  const nextPd = Math.max(0, state.pdCurrent - rem);
  const prevTempMax = Math.max(state.tempPd, state.tempPdMax || 0);

  let nextState: OrdemPdMentalState = state.mentalState;
  let triggeredEnlouquecendo = false;
  let triggeredPerturbado = false;

  const hitsMadness = dmg > availableBefore || Boolean(opts?.isMonstruoso99 && dmg >= 1);
  if (hitsMadness) {
    triggeredEnlouquecendo = state.mentalState !== 'enlouquecendo';
    nextState = 'enlouquecendo';
  } else if (dmg > 0 && isPdBelowHalf(nextPd, effectivePdMax)) {
    if (nextState === 'sao') {
      nextState = 'perturbado';
      triggeredPerturbado = true;
    }
  } else if (opts?.isMonstruoso75Plus && nextState === 'sao') {
    nextState = 'perturbado';
  }

  return {
    pdCurrent: nextPd,
    tempPd: nextTemp,
    tempPdMax: nextTemp <= 0 ? 0 : prevTempMax,
    mentalState: nextState,
    triggeredEnlouquecendo,
    triggeredPerturbado,
  };
}

/**
 * Recuperar PD: recuperar ao menos 1 PD retira Enlouquecendo; subir acima da metade retira Perturbado.
 */
export function applyPdRecovery(
  state: { pdCurrent: number; mentalState: OrdemPdMentalState },
  amount: number,
  effectivePdMax: number,
  opts?: { isMonstruoso75Plus?: boolean }
): { pdCurrent: number; mentalState: OrdemPdMentalState; clearedEnlouquecendo: boolean } {
  const gain = Math.max(0, Math.trunc(amount));
  const nextPd = Math.min(Math.max(1, effectivePdMax), Math.max(0, state.pdCurrent + gain));
  let nextState = state.mentalState;
  let clearedEnlouquecendo = false;

  if (gain >= 1 && state.mentalState === 'enlouquecendo') {
    clearedEnlouquecendo = true;
    nextState =
      opts?.isMonstruoso75Plus || isPdBelowHalf(nextPd, effectivePdMax) ? 'perturbado' : 'sao';
  } else if (
    nextState === 'perturbado' &&
    !opts?.isMonstruoso75Plus &&
    !isPdBelowHalf(nextPd, effectivePdMax)
  ) {
    nextState = 'sao';
  }

  return {
    pdCurrent: nextPd,
    mentalState: nextState,
    clearedEnlouquecendo,
  };
}

function stepDownDieSides(sides: number): number {
  if (sides >= 20) return 12;
  if (sides >= 12) return 10;
  if (sides >= 10) return 8;
  if (sides >= 8) return 6;
  if (sides >= 6) return 4;
  if (sides >= 4) return 3;
  return 1;
}

function transformMentalDamageDice(formula: string, halveCount: boolean): string {
  const clean = (formula || '').trim();
  if (!clean) return clean;
  return clean.replace(/(\d+)\s*d\s*(\d+)/gi, (_match, rawCount, rawSides) => {
    const count = Math.max(1, Number(rawCount));
    const sides = Math.max(1, Number(rawSides));
    const nextCount = halveCount ? Math.max(1, Math.ceil(count / 2)) : count;
    const nextSides = stepDownDieSides(sides);
    if (nextSides <= 1) return String(nextCount);
    return `${nextCount}d${nextSides}`;
  });
}

/**
 * Ameaças e criaturas sob PD (SaH p. 104): reduz o dado em 1 passo e divide a quantidade por 2 (arred. p/ cima).
 * Ex.: 9d8 → 5d6, 8d6 → 4d4.
 */
export function adjustCreatureMentalDamageForPd(formula: string): string {
  return transformMentalDamageDice(formula, true);
}

/**
 * Visões / eventos de Medo sob PD (SaH p. 104): reduz o dado em 1 passo sem dividir a quantidade.
 * Ex.: 2d6 → 2d4, 1d4 → 1d3.
 */
export function adjustFearVisionMentalDamageForPd(formula: string): string {
  return transformMentalDamageDice(formula, false);
}

/**
 * Ajusta o texto de uma descrição que mencione dano mental por medo (ex.: Tabela 2.2) sob a regra de PD.
 */
export function adjustFearTextMentalDamageForPd(text: string): string {
  if (!text) return text;
  return text.replace(/(\d+\s*d\s*\d+)([^.\n]*dano mental)/gi, (_m, diceExpr, tail) => {
    return `${adjustFearVisionMentalDamageForPd(diceExpr)}${tail}`;
  });
}
