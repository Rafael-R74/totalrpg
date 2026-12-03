import type { CharacterAbility, OrdemSkill, OrdemAttributes, OrdemElement, OrdemSheetData, RuleModifier } from './index';
import type { OrdemRitualCastForm } from './characterBuilder';
import type { OrdemSeriesRules } from './seriesRules';
import { adjustFearVisionMentalDamageForPd } from './sahSeriesRulesE2';

// ============================================================================
// 1. FLAGS & HELPERS DE ATIVAÇÃO (Fase E3)
// ============================================================================

export function isComplexCastingActive(
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): boolean {
  return Boolean(isInCampaign && seriesRules?.complexCasting);
}

export function isUnknownRitualsActive(
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): boolean {
  return Boolean(isInCampaign && seriesRules?.unknownRituals);
}

export function isComprehensionLimitsActive(
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): boolean {
  return Boolean(isInCampaign && seriesRules?.comprehensionLimits);
}

export function getComprehensionLimitsMode(
  seriesRules?: Partial<OrdemSeriesRules> | null
): 'slow' | 'field' {
  return seriesRules?.comprehensionLimitsMode === 'field' ? 'field' : 'slow';
}

export function isPlayingWithoutMapActive(
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): boolean {
  return Boolean(isInCampaign && seriesRules?.playingWithoutMap);
}

export function isNarrativeCombatActive(
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): boolean {
  return Boolean(isInCampaign && seriesRules?.narrativeCombat);
}

export function isNexZeroRuleActive(
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): boolean {
  return Boolean(isInCampaign && seriesRules?.nexZero);
}

export function isVariedAgeActive(
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): boolean {
  return Boolean(isInCampaign && seriesRules?.variedAge);
}

export function isResoluteInspirationActive(
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): boolean {
  return Boolean(isInCampaign && seriesRules?.resoluteInspiration);
}

export function isNonLethalMadnessActive(
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): boolean {
  return Boolean(isInCampaign && seriesRules?.nonLethalMadness);
}

// ============================================================================
// 2. OS LIMITES DA COMPREENSÃO HUMANA (SaH p. 113)
// ============================================================================

const ODD_NEX_PROGRESSION_STEPS = [15, 25, 35, 45, 55, 65, 75, 85, 95] as const;

/**
 * Indica se o Ocultista aprende +1 ritual automático neste grau de progressão (NEX ou NEX equivalente de Nível).
 * - Padrão: sim, em qualquer avanço >= 10% (nível 2+).
 * - Aprendizado Lento ('slow'): apenas nos marcos ímpares (15, 25, 35, 45, 55, 65, 75, 85, 95).
 * - Aprendizado em Campo ('field'): não ganha rituais automáticos após os 3 iniciais.
 */
export function doesOcultistaLearnRitualAtStep(
  progNex: number,
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): boolean {
  if (progNex < 10) return false;
  if (!isComprehensionLimitsActive(seriesRules, isInCampaign)) return true;
  const mode = getComprehensionLimitsMode(seriesRules);
  if (mode === 'field') return false;
  return (ODD_NEX_PROGRESSION_STEPS as readonly number[]).includes(progNex);
}

/**
 * Quantidade máxima de rituais que um Ocultista começa possuindo em `buildOrdemCharacter`
 * (excluindo o ritual de Medo da trilha em NEX 99% e o Grimório de Graduado).
 */
export function getOcultistaMaxLearnedRitualsAtBuild(
  progNex: number,
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): number {
  const totalSteps =
    progNex <= 5 ? 1 : progNex === 99 ? 20 : Math.max(1, Math.floor(progNex / 5));
  if (!isComprehensionLimitsActive(seriesRules, isInCampaign)) {
    return 3 + Math.max(0, totalSteps - 1);
  }
  const mode = getComprehensionLimitsMode(seriesRules);
  if (mode === 'field') return 3;
  const oddCount = ODD_NEX_PROGRESSION_STEPS.filter((m) => progNex >= m).length;
  return 3 + oddCount;
}

/** DT de Ocultismo para estudar um ritual no Interlúdio sob Aprendizado em Campo (SaH p. 113). */
export function getFieldRitualStudyDt(circle: number): number {
  const c = Math.max(1, Math.min(4, Math.trunc(circle || 1)));
  return 15 + 5 * c;
}

// ============================================================================
// 3. CONJURAÇÃO COMPLEXA (SaH p. 114–117) & RITUAIS DESCONHECIDOS (p. 117–118)
// ============================================================================

export type ComplexCastingStage1EffectId =
  | 'sangue_heal'
  | 'sangue_die'
  | 'sangue_bleed'
  | 'morte_dt'
  | 'morte_die'
  | 'morte_penalty'
  | 'conhecimento_limit'
  | 'conhecimento_die'
  | 'conhecimento_req'
  | 'energia_move'
  | 'energia_die'
  | 'energia_dazzle';

export interface ComplexCastingStage1Option {
  id: ComplexCastingStage1EffectId;
  element: Exclude<OrdemElement, 'Medo'>;
  label: string;
  summary: string;
}

export const COMPLEX_CASTING_STAGE1_OPTIONS: ComplexCastingStage1Option[] = [
  {
    id: 'sangue_heal',
    element: 'Sangue',
    label: 'Sangue: Recuperar 2d6 PV',
    summary: 'Ao passar em Ocultismo na 3ª etapa, recupera 2d6 PV.',
  },
  {
    id: 'sangue_die',
    element: 'Sangue',
    label: 'Sangue: +1 dado de dano',
    summary: 'Se o ritual causar dano de Sangue, soma +1 dado de dano do mesmo tipo.',
  },
  {
    id: 'sangue_bleed',
    element: 'Sangue',
    label: 'Sangue: Alvos Sangrando',
    summary: 'Quem falhar na resistência fica Sangrando (só rituais com resistência).',
  },
  {
    id: 'morte_dt',
    element: 'Morte',
    label: 'Morte: +2 na DT',
    summary: 'Aumenta a DT de resistência do ritual em +2.',
  },
  {
    id: 'morte_die',
    element: 'Morte',
    label: 'Morte: +1 dado de dano',
    summary: 'Se o ritual causar dano de Morte, soma +1 dado de dano do mesmo tipo.',
  },
  {
    id: 'morte_penalty',
    element: 'Morte',
    label: 'Morte: −2 em testes na cena',
    summary: 'Quem falhar na resistência sofre −2 em testes na cena (só rituais com resistência).',
  },
  {
    id: 'conhecimento_limit',
    element: 'Conhecimento',
    label: 'Conhecimento: +2 Limite de PE',
    summary: 'Aumenta seu limite de gasto de PE para este ritual em +2.',
  },
  {
    id: 'conhecimento_die',
    element: 'Conhecimento',
    label: 'Conhecimento: +1 dado de dano',
    summary: 'Se o ritual causar dano de Conhecimento, soma +1 dado de dano do mesmo tipo.',
  },
  {
    id: 'conhecimento_req',
    element: 'Conhecimento',
    label: 'Conhecimento: Ignorar 1 requisito',
    summary: 'Ignora 1 requisito de aprimoramento (ex.: Afinidade ou Círculo superior).',
  },
  {
    id: 'energia_move',
    element: 'Energia',
    label: 'Energia: +1 ação de movimento',
    summary: 'Ao passar em Ocultismo, recebe +1 ação de movimento no próximo turno.',
  },
  {
    id: 'energia_die',
    element: 'Energia',
    label: 'Energia: +1 dado de dano',
    summary: 'Se o ritual causar dano de Energia, soma +1 dado de dano do mesmo tipo.',
  },
  {
    id: 'energia_dazzle',
    element: 'Energia',
    label: 'Energia: Alvos Ofuscados',
    summary: 'Quem falhar na resistência fica Ofuscado (só rituais com resistência).',
  },
];

export type ComplexCastingStage2Mode = 'normal' | 'consume_component' | 'consume_catalyst';

export interface OrdemPreparedRitualEntry {
  id: string;
  ritualId: string;
  ritualName: string;
  formLabel: string;
  peLocked: number;
  formMode?: 'normal' | 'discente' | 'verdadeiro';
  isUnknownRitual?: boolean;
  ritual?: CharacterAbility;
  form?: OrdemRitualCastForm;
  extraDamageDice?: number;
  ritualDtBonus?: number;
  notes?: string[];
  weaponItemId?: string;
  sahChoice?: string;
  catalystType?: string;
  mode: 'reaction' | 'martial_weapon';
  weaponName?: string;
}

export interface OrdemComplexCastProgress {
  ritualId: string;
  ritualName: string;
  element: OrdemElement;
  currentStage: 1 | 2 | 3;
  formMode?: 'normal' | 'discente' | 'verdadeiro';
  isUnknownRitual?: boolean;
  stage1EffectIds: ComplexCastingStage1EffectId[];
  stage2Mode: ComplexCastingStage2Mode;
  extraStandardActions: number;
  useAcelerarRitual?: boolean;
  skipStage1WithTattoo?: boolean;
}

export interface ComputeComplexCastingInput {
  basePeCost: number;
  preAttr: number;
  basePeLimit: number;
  maxUnlockedCircle: number;
  ritualElement: OrdemElement;
  isUnknownRitual?: boolean;
  stage1EffectIds: ComplexCastingStage1EffectId[];
  hasMesclarElemento?: boolean;
  stage2Mode: ComplexCastingStage2Mode;
  extraStandardActions: number;
  useAcelerarRitual?: boolean;
  isTattooedRitual?: boolean;
  skipStage1WithTattoo?: boolean;
}

export interface ComputedComplexCastingParams {
  effectivePeCost: number;
  effectivePeLimit: number;
  effectiveMaxCircle: number;
  totalRounds: number;
  ocultismoDt: number;
  ocultismoDiceDelta: number;
  ocultismoBonusDelta: number;
  ritualDtBonus: number;
  extraDamageDice: number;
  ignoresOneUpgradeReq: boolean;
  sanCostMin: number;
}

export function computeComplexCastingParameters(
  input: ComputeComplexCastingInput
): ComputedComplexCastingParams {
  const skipStage1 = Boolean(input.isTattooedRitual && input.skipStage1WithTattoo);
  const maxStage1Allowed = skipStage1 ? 0 : input.hasMesclarElemento ? 2 : 1;
  const activeStage1 = input.stage1EffectIds.slice(0, maxStage1Allowed);

  // Tatuagem Ritualística: -1 PE (mínimo 1 no custo base do ritual)
  const discountedBasePe = input.isTattooedRitual
    ? Math.max(1, Math.trunc(input.basePeCost) - 1)
    : Math.max(1, Math.trunc(input.basePeCost));
  const acelerarCost = input.useAcelerarRitual ? 4 : 0;
  const effectivePeCost = discountedBasePe + acelerarCost;

  // Extrapolando os Limites (SaH p. 115): +PRE no limite de PE do ritual e +1 círculo para aprimoramentos
  const knowledgeLimitBonus = activeStage1.includes('conhecimento_limit') ? 2 : 0;
  const effectivePeLimit =
    Math.max(1, Math.trunc(input.basePeLimit)) +
    Math.max(0, Math.trunc(input.preAttr)) +
    knowledgeLimitBonus;
  const effectiveMaxCircle = Math.min(4, Math.max(1, Math.trunc(input.maxUnlockedCircle)) + 1);

  // 3 rodadas; Acelerar Ritual tira 1 e pular a 1ª etapa (Tatuagem) tira outra.
  const totalRounds = 3 - (input.useAcelerarRitual ? 1 : 0) - (skipStage1 ? 1 : 0);

  // Modificadores no teste de Ocultismo (Etapa 3)
  const stage1DicePenalty = activeStage1.length > 0 ? -1 : 0;
  const stage2DiceBonus = input.stage2Mode === 'consume_component' ? 1 : 0;
  const ocultismoDiceDelta = stage1DicePenalty + stage2DiceBonus;
  const ocultismoBonusDelta = Math.max(0, Math.trunc(input.extraStandardActions || 0)) * 2;

  // DT 20 + custo do ritual (os 4 PE de Acelerar Ritual não são custo do ritual); +5 se desconhecido.
  const ocultismoDt = 20 + discountedBasePe + (input.isUnknownRitual ? 5 : 0);

  const ritualDtBonus = activeStage1.includes('morte_dt') ? 2 : 0;
  const elementLower = String(input.ritualElement || '').toLowerCase();
  const extraDamageDice = activeStage1.filter((effId) => {
    if (effId === 'sangue_die') return elementLower === 'sangue';
    if (effId === 'morte_die') return elementLower === 'morte';
    if (effId === 'conhecimento_die') return elementLower === 'conhecimento';
    if (effId === 'energia_die') return elementLower === 'energia';
    return false;
  }).length;

  return {
    effectivePeCost,
    effectivePeLimit,
    effectiveMaxCircle,
    totalRounds,
    ocultismoDt,
    ocultismoDiceDelta,
    ocultismoBonusDelta,
    ritualDtBonus,
    extraDamageDice,
    ignoresOneUpgradeReq: activeStage1.includes('conhecimento_req'),
    sanCostMin: discountedBasePe,
  };
}

export interface ParanormalDisasterDefinition {
  roll: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  title: string;
  summary: string;
}

export const SAH_PARANORMAL_DISASTERS_TABLE: ParanormalDisasterDefinition[] = [
  {
    roll: 1,
    title: 'Consumido pelo Outro Lado',
    summary: 'Morte instantânea; transforma-se em criatura do elemento (VD = 4 × NEX).',
  },
  {
    roll: 2,
    title: 'Surto Elemental',
    summary: 'Causa 3d12 × círculo de dano do elemento em 9m (Reflexos reduz à metade).',
  },
  {
    roll: 3,
    title: 'Assalto Psíquico',
    summary: 'Causa 2d10 × círculo de dano mental no conjurador (ajustado sob PD).',
  },
  {
    roll: 4,
    title: 'Decrepitude Motora',
    summary: 'Perde 1 ponto de Agilidade permanentemente e fica Desprevenido na cena.',
  },
  {
    roll: 5,
    title: 'Definhamento Muscular',
    summary: 'Perde 1 ponto de Força permanentemente e fica Debilitado na cena.',
  },
  {
    roll: 6,
    title: 'Oblívio Mental',
    summary: 'Perde 1 ponto de Intelecto permanentemente e fica Esmorecido na cena.',
  },
  {
    roll: 7,
    title: 'Eu Perdido',
    summary: 'Perde 1 ponto de Presença permanentemente e fica Alquebrado na cena.',
  },
  {
    roll: 8,
    title: 'Dor Profunda',
    summary: 'Perde 1 ponto de Vigor permanentemente e fica Enjoado na cena.',
  },
];

export interface ResolvedParanormalDisaster {
  roll: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  title: string;
  description: string;
  instantDeath?: boolean;
  creatureVd?: number;
  elementalDamageFormula?: string;
  elementalDamageType?: OrdemElement;
  reflexDt?: number;
  mentalDamageFormula?: string;
  attrLoss?: keyof OrdemAttributes;
  sceneConditionName?: string;
}

export function resolveParanormalDisaster(
  d8Roll: number,
  circle: number,
  element: OrdemElement,
  nex: number,
  ritualDt: number,
  pdActive = false
): ResolvedParanormalDisaster {
  const roll = Math.max(1, Math.min(8, Math.trunc(d8Roll))) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  const c = Math.max(1, Math.min(4, Math.trunc(circle || 1)));

  switch (roll) {
    case 1: {
      const vd = Math.max(20, 4 * Math.max(5, Math.trunc(nex || 5)));
      return {
        roll,
        title: 'Consumido pelo Outro Lado',
        instantDeath: true,
        creatureVd: vd,
        elementalDamageType: element,
        description: `Corpo e mente devorados por ${element}: o personagem morre imediatamente e surge como criatura de VD ${vd}.`,
      };
    }
    case 2: {
      const dmg = `${3 * c}d12`;
      const refDt = Math.trunc(ritualDt || 10) + 5;
      return {
        roll,
        title: 'Surto Elemental',
        elementalDamageFormula: dmg,
        elementalDamageType: element,
        reflexDt: refDt,
        description: `Explosão de ${element} em raio de 9m: sofre ${dmg} de dano de ${element} (outros seres em 9m fazem Reflexos DT ${refDt} para metade).`,
      };
    }
    case 3: {
      const rawFormula = `${2 * c}d10`;
      const finalFormula = pdActive
        ? adjustFearVisionMentalDamageForPd(rawFormula)
        : rawFormula;
      return {
        roll,
        title: 'Assalto Psíquico',
        mentalDamageFormula: finalFormula,
        description: `Estilhaços mentais do Outro Lado causam ${finalFormula} de dano mental ao conjurador.`,
      };
    }
    case 4:
      return {
        roll,
        title: 'Decrepitude Motora',
        attrLoss: 'agi',
        sceneConditionName: 'Desprevenido',
        description: 'Perde 1 ponto permanente em Agilidade e fica Desprevenido até o fim da cena.',
      };
    case 5:
      return {
        roll,
        title: 'Definhamento Muscular',
        attrLoss: 'for',
        sceneConditionName: 'Debilitado',
        description: 'Perde 1 ponto permanente em Força e fica Debilitado até o fim da cena.',
      };
    case 6:
      return {
        roll,
        title: 'Oblívio Mental',
        attrLoss: 'int',
        sceneConditionName: 'Esmorecido',
        description: 'Perde 1 ponto permanente em Intelecto e fica Esmorecido até o fim da cena.',
      };
    case 7:
      return {
        roll,
        title: 'Eu Perdido',
        attrLoss: 'pre',
        sceneConditionName: 'Alquebrado',
        description: 'Perde 1 ponto permanente em Presença e fica Alquebrado até o fim da cena.',
      };
    case 8:
    default:
      return {
        roll: 8,
        title: 'Dor Profunda',
        attrLoss: 'vig',
        sceneConditionName: 'Enjoado',
        description: 'Perde 1 ponto permanente em Vigor e fica Enjoado até o fim da cena.',
      };
  }
}

export function getLockedPreparedRitualsPe(
  sheetData?: Pick<OrdemSheetData, 'preparedRituals'> | null
): number {
  const list = Array.isArray(sheetData?.preparedRituals) ? sheetData.preparedRituals : [];
  return list.reduce((sum, entry) => sum + Math.max(0, Math.trunc(Number(entry?.peLocked || 0))), 0);
}

// ============================================================================
// 4. JOGANDO SEM MAPA (SaH p. 106–107) & ZONAS NARRATIVAS (p. 119–120)
// ============================================================================

export interface DistanceZoneDefinition {
  id: string;
  label: string;
  rangeMeters: string;
  maxMeters: number;
  displacementNote?: string;
}

export const SAH_DISTANCE_ZONES_7: DistanceZoneDefinition[] = [
  { id: 'toque', label: 'Toque', rangeMeters: '0m (adjacente)', maxMeters: 0 },
  { id: 'proxima', label: 'Próxima', rangeMeters: '1–6m', maxMeters: 6, displacementNote: 'Deslocamento Lento (6m)' },
  { id: 'curta', label: 'Curta', rangeMeters: '7–9m', maxMeters: 9, displacementNote: 'Deslocamento Padrão (9m)' },
  { id: 'media', label: 'Média', rangeMeters: '10–18m', maxMeters: 18, displacementNote: 'Deslocamento 12–18m' },
  { id: 'consideravel', label: 'Considerável', rangeMeters: '19–36m', maxMeters: 36 },
  { id: 'longa', label: 'Longa', rangeMeters: '37–90m', maxMeters: 90 },
  { id: 'longinqua', label: 'Longínqua', rangeMeters: '91–150m+', maxMeters: 999 },
];

export const SAH_NARRATIVE_ZONES_4: DistanceZoneDefinition[] = [
  { id: 'toque', label: 'Toque', rangeMeters: '0m', maxMeters: 1.5 },
  { id: 'curta', label: 'Curta', rangeMeters: 'até 9m', maxMeters: 9 },
  { id: 'media', label: 'Média', rangeMeters: '10–18m', maxMeters: 18 },
  { id: 'longa', label: 'Longa', rangeMeters: '19m+', maxMeters: 999 },
];

export function meterToZoneLabel(
  metersOrText: number | string | undefined | null,
  mode: '7zones' | '4zones' = '7zones'
): string {
  const zones = mode === '4zones' ? SAH_NARRATIVE_ZONES_4 : SAH_DISTANCE_ZONES_7;
  if (typeof metersOrText === 'number' && Number.isFinite(metersOrText)) {
    const m = Math.max(0, metersOrText);
    const hit = zones.find((z) => m <= z.maxMeters) || zones[zones.length - 1];
    return hit.label;
  }

  const raw = String(metersOrText || '').trim().toLowerCase();
  if (!raw) return 'Curta';
  if (/toque|pessoal|corpo|adjacente/.test(raw)) return 'Toque';
  const numMatch = raw.match(/(\d+(?:[.,]\d+)?)\s*m/);
  if (numMatch) return meterToZoneLabel(parseFloat(numMatch[1].replace(',', '.')), mode);
  // Rótulos de zona já convertidos
  if (/pr[óo]xim/.test(raw)) return mode === '4zones' ? 'Curta' : 'Próxima';
  if (raw.includes('consider')) return mode === '4zones' ? 'Longa' : 'Considerável';
  if (/long[íi]nq/.test(raw)) return mode === '4zones' ? 'Longa' : 'Longínqua';
  if (raw.includes('longa')) return 'Longa';
  // Alcances do livro: curto 9m, médio 18m, longo 36m, extremo 90m
  if (raw.includes('curt')) return 'Curta';
  if (/m[ée]di/.test(raw)) return 'Média';
  if (raw.includes('extremo')) return 'Longa';
  if (raw.includes('longo')) return mode === '4zones' ? 'Longa' : 'Considerável';
  return String(metersOrText);
}

// ============================================================================
// 5. COMBATE NARRATIVO (SaH p. 119–123)
// ============================================================================

export type NarrativeActionComplexity = 'simple' | 'complex' | 'extreme';

export const NARRATIVE_ACTION_COMPLEXITY_INFO: Record<
  NarrativeActionComplexity,
  { label: string; diceDelta: number; abilityPeExtra: number; summary: string }
> = {
  simple: {
    label: 'Ação Simples',
    diceDelta: 0,
    abilityPeExtra: 0,
    summary: 'Teste padrão (0 penalidade nos dados).',
  },
  complex: {
    label: 'Ação Complexa',
    diceDelta: -1,
    abilityPeExtra: 1,
    summary: '−1d20 no teste; habilidades aplicadas ao teste custam +1 PE.',
  },
  extreme: {
    label: 'Ação Extrema',
    diceDelta: -2,
    abilityPeExtra: 2,
    summary: '−2d20 no teste; habilidades aplicadas ao teste custam +2 PE.',
  },
};

/**
 * Iniciativa Fixa (SaH p. 122): bônus de Iniciativa + 3 por d20 positivo na parada.
 * Para paradas com 0d20 ou dados de penalidade (<= 0), os dados contribuem 0.
 */
export function computeNarrativeInitiative(diceCount: number, initiativeBonus: number): number {
  const posDice = Math.max(0, Math.trunc(Number(diceCount || 0)));
  const bonus = Math.trunc(Number(initiativeBonus || 0));
  return bonus + posDice * 3;
}

/** Escolher 10 narrativo (SaH p. 122): 10 + modificador + 3 por dado além do 1º. */
export function computeNarrativeTake10(diceCount: number, skillModifier: number): number {
  const extraDice = Math.max(0, Math.trunc(Number(diceCount || 0)) - 1);
  return 10 + Math.trunc(Number(skillModifier || 0)) + extraDice * 3;
}

export interface NarrativeAverageDamageResult {
  avgNormal: number;
  avgCrit: number;
  choreo2x: number;
  choreo3x: number;
  effectiveCritMultiplier: number;
}

/**
 * Dano Médio e Coreografias de Luta (SaH p. 122–123):
 * - Média baixa de um dado = floor(lados / 2) (d4=2, d6=3, d8=4, d10=5, d12=6).
 * - Crítico x2 usa o máximo (lados); x3 usa floor(1.5 * lados); xN usa floor((N/2) * lados).
 * - Atirar para Matar (SaH) eleva o multiplicador de crítico em +1 no dano médio.
 * - Coreografia de luta (2x / 3x): multiplica o dano da arma (dados + fixo dela); bônus de habilidade e dados extras entram 1x.
 */
export function computeNarrativeAverageDamage(
  damageFormula: string,
  critMultiplier = 2,
  options?: {
    /** Fixo da própria arma/ataque (multiplicado nas coreografias) */
    weaponFlatBonus?: number;
    /** Fixo vindo de habilidades e efeitos (entra uma vez só) */
    flatDamageBonus?: number;
    extraDiceFormulas?: string[];
    hasAtirarParaMatar?: boolean;
  }
): NarrativeAverageDamageResult {
  const clean = String(damageFormula || '').replace(/\s+/g, '');
  const diceTokens: Array<{ count: number; sides: number; sign: 1 | -1 }> = [];
  let flatFromFormula = 0;

  const tokenRegex = /([+-]?)(\d+d\d+|\d+)/gi;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(clean)) !== null) {
    const sign: 1 | -1 = match[1] === '-' ? -1 : 1;
    const body = match[2].toLowerCase();
    if (body.includes('d')) {
      const [cStr, sStr] = body.split('d');
      const count = Math.max(0, parseInt(cStr, 10) || 0);
      const sides = Math.max(1, parseInt(sStr, 10) || 1);
      if (count > 0) diceTokens.push({ count, sides, sign });
    } else {
      flatFromFormula += sign * (parseInt(body, 10) || 0);
    }
  }

  let baseDiceAvg = 0;
  let baseDiceCritAvg = 0;
  const effMult = Math.max(
    2,
    Math.trunc(critMultiplier || 2) + (options?.hasAtirarParaMatar ? 1 : 0)
  );

  for (let i = 0; i < diceTokens.length; i++) {
    const tok = diceTokens[i];
    const lowPerDie = Math.floor(tok.sides / 2);
    const critPerDie = Math.floor((effMult * tok.sides) / 2);
    if (i === 0 && tok.sign === 1) {
      baseDiceAvg += tok.count * lowPerDie;
      baseDiceCritAvg += tok.count * critPerDie;
    } else {
      baseDiceAvg += tok.sign * tok.count * lowPerDie;
      baseDiceCritAvg += tok.sign * tok.count * lowPerDie;
    }
  }

  // Dados extras (ex.: Golpe Pesado extra fora da fórmula base ou Maldição elemental que não multiplica)
  let unmultipliedExtraAvg = 0;
  for (const extraF of options?.extraDiceFormulas || []) {
    const extraRes = computeNarrativeAverageDamage(extraF, 2);
    unmultipliedExtraAvg += extraRes.avgNormal;
  }

  const weaponFlat = flatFromFormula + Math.trunc(Number(options?.weaponFlatBonus || 0));
  const onceFlat = unmultipliedExtraAvg + Math.trunc(Number(options?.flatDamageBonus || 0));
  const avgNormal = Math.max(0, baseDiceAvg + weaponFlat + onceFlat);
  const avgCrit = Math.max(0, baseDiceCritAvg + weaponFlat + onceFlat);
  const choreo2x = Math.max(0, (baseDiceAvg + weaponFlat) * 2 + onceFlat);
  const choreo3x = Math.max(0, (baseDiceAvg + weaponFlat) * 3 + onceFlat);

  return {
    avgNormal,
    avgCrit,
    choreo2x,
    choreo3x,
    effectiveCritMultiplier: effMult,
  };
}

export function parseCritMultiplierFromRange(critRange?: string | null): number {
  const m = String(critRange || '').match(/x(\d+)/i);
  return m ? Math.max(2, parseInt(m[1], 10) || 2) : 2;
}

// ============================================================================
// 6. PERSONAGENS DE IDADE VARIADA & O PESO DA IDADE (OPRPG p. 172–174)
// ============================================================================

export type OrdemAgeBracketId =
  | 'crianca'
  | 'adolescente'
  | 'jovem'
  | 'adulto'
  | 'maduro'
  | 'idoso';

export interface OrdemAgeBracketDef {
  id: OrdemAgeBracketId;
  label: string;
  ageRange: string;
  forStart: number;
  vigStart: number;
  attrCaps: Partial<Record<keyof OrdemAttributes, number>>;
  originBenefitsAllowed: 1 | 2 | 3;
  bonusNex: number;
  bonusLevel: number;
  extraClassPowers: number;
  requiredDisadvantages: number;
  blocksPhysicalAttrIncrease?: boolean;
  summary: string;
}

export const ORDEM_AGE_BRACKETS: OrdemAgeBracketDef[] = [
  {
    id: 'crianca',
    label: 'Criança',
    ageRange: '9–12 anos',
    forStart: 0,
    vigStart: 0,
    attrCaps: { for: 1, vig: 1 },
    originBenefitsAllowed: 1,
    bonusNex: 0,
    bonusLevel: 0,
    extraClassPowers: 0,
    requiredDisadvantages: 0,
    summary:
      'FOR/VIG iniciais 0 (máx. 1). Tampinha (6m, +2 Furtividade, -2 manobras, armas pequenas), Página em Branco (1 benefício de origem) e Sorte de Principiante (+2 Defesa, +5 Fortitude/Reflexos/Vontade).',
  },
  {
    id: 'adolescente',
    label: 'Adolescente',
    ageRange: '13–16 anos',
    forStart: 0,
    vigStart: 1,
    attrCaps: { for: 2 },
    originBenefitsAllowed: 2,
    bonusNex: 0,
    bonusLevel: 0,
    extraClassPowers: 0,
    requiredDisadvantages: 0,
    summary:
      'FOR inicial 0 (máx. 2). Anos de Formação (2 benefícios de origem) e Ímpeto Juvenil (+5 PE / +5 PD máximos).',
  },
  {
    id: 'jovem',
    label: 'Jovem',
    ageRange: '17–24 anos',
    forStart: 1,
    vigStart: 1,
    attrCaps: {},
    originBenefitsAllowed: 3,
    bonusNex: 0,
    bonusLevel: 0,
    extraClassPowers: 0,
    requiredDisadvantages: 0,
    summary: 'Faixa etária padrão (sem modificadores nem desvantagens de idade).',
  },
  {
    id: 'adulto',
    label: 'Adulto',
    ageRange: '25–44 anos',
    forStart: 1,
    vigStart: 1,
    attrCaps: {},
    originBenefitsAllowed: 3,
    bonusNex: 0,
    bonusLevel: 0,
    extraClassPowers: 1,
    requiredDisadvantages: 1,
    summary: 'Vivência (+1 poder de classe extra na criação) e 1 Desvantagem de Idade.',
  },
  {
    id: 'maduro',
    label: 'Maduro',
    ageRange: '45–64 anos',
    forStart: 1,
    vigStart: 1,
    attrCaps: {},
    originBenefitsAllowed: 3,
    bonusNex: 5,
    bonusLevel: 1,
    extraClassPowers: 0,
    requiredDisadvantages: 2,
    summary: 'Experiência (+5% NEX ou +1 Nível inicial) e 2 Desvantagens de Idade.',
  },
  {
    id: 'idoso',
    label: 'Idoso',
    ageRange: '65+ anos',
    forStart: 1,
    vigStart: 1,
    attrCaps: {},
    originBenefitsAllowed: 3,
    bonusNex: 10,
    bonusLevel: 2,
    extraClassPowers: 0,
    requiredDisadvantages: 3,
    blocksPhysicalAttrIncrease: true,
    summary:
      'Decrepitude (Aumento de Atributo não pode subir AGI/FOR/VIG), +10% NEX (+2 Níveis) iniciais e 3 Desvantagens de Idade.',
  },
];

export interface OrdemAgeDisadvantageDef {
  id: string;
  name: string;
  effectSummary: string;
  modifiers: RuleModifier[];
}

export const ORDEM_AGE_DISADVANTAGES: OrdemAgeDisadvantageDef[] = [
  {
    id: 'catarata',
    name: 'Catarata',
    effectSummary: '−5 em Percepção e Pontaria.',
    modifiers: [
      { id: 'age-dis-catarata-percepcao', targetType: 'skill_bonus', targetKey: 'percepcao', value: -5 },
      { id: 'age-dis-catarata-pontaria', targetType: 'skill_bonus', targetKey: 'pontaria', value: -5 },
    ],
  },
  {
    id: 'definhamento',
    name: 'Definhamento',
    effectSummary: '−5 em Fortitude e em manobras de combate.',
    modifiers: [
      { id: 'age-dis-definh-fortitude', targetType: 'skill_bonus', targetKey: 'fortitude', value: -5 },
    ],
  },
  {
    id: 'devagar_jovem',
    name: 'Devagar, Jovem',
    effectSummary: 'Deslocamento −3m e sem investidas.',
    modifiers: [
      { id: 'age-dis-devagar', targetType: 'displacement', targetKey: 'deslocamento', value: -3 },
    ],
  },
  {
    id: 'distraido',
    name: 'Distraído',
    effectSummary: 'Surpreendido na 1ª rodada de cenas de ação; perde o 1º turno em cenas de investigação.',
    modifiers: [],
  },
  {
    id: 'fragil',
    name: 'Frágil',
    effectSummary: '−2 PV máximos por grau de NEX.',
    modifiers: [
      { id: 'age-dis-fragil', targetType: 'vital_max', targetKey: 'pv', value: -2, scaleWithLevel: true },
    ],
  },
  {
    id: 'gota',
    name: 'Gota',
    effectSummary: 'Sofre 1d6 de dano ao testar Agilidade (ou perícia de Agilidade) e ao usar esquiva.',
    modifiers: [],
  },
  {
    id: 'juntas_duras',
    name: 'Juntas Duras',
    effectSummary: '−5 em Acrobacia e Reflexos.',
    modifiers: [
      { id: 'age-dis-juntas-acrobacia', targetType: 'skill_bonus', targetKey: 'acrobacia', value: -5 },
      { id: 'age-dis-juntas-reflexos', targetType: 'skill_bonus', targetKey: 'reflexos', value: -5 },
    ],
  },
  {
    id: 'melancolico',
    name: 'Melancólico',
    effectSummary: '−1 PE (ou PD) máximo por grau de NEX.',
    modifiers: [
      { id: 'age-dis-melanc', targetType: 'vital_max', targetKey: 'pe', value: -1, scaleWithLevel: true },
    ],
  },
  {
    id: 'no_meu_tempo',
    name: 'No Meu Tempo',
    effectSummary: '−5 em Intuição e Vontade.',
    modifiers: [
      { id: 'age-dis-nmt-intuicao', targetType: 'skill_bonus', targetKey: 'intuicao', value: -5 },
      { id: 'age-dis-nmt-vontade', targetType: 'skill_bonus', targetKey: 'vontade', value: -5 },
    ],
  },
  {
    id: 'pulmao_ruim',
    name: 'Pulmão Ruim',
    effectSummary: 'Sofre 1d6 de dano ao testar Força (ou perícia de Força), não prende a respiração e fica fatigado na cena após investida.',
    modifiers: [],
  },
  {
    id: 'rabugento',
    name: 'Rabugento',
    effectSummary: '−5 em testes de Presença e perícias de Presença, menos Intimidação.',
    modifiers: [
      { id: 'age-dis-rab-adestramento', targetType: 'skill_bonus', targetKey: 'adestramento', value: -5 },
      { id: 'age-dis-rab-artes', targetType: 'skill_bonus', targetKey: 'artes', value: -5 },
      { id: 'age-dis-rab-diplomacia', targetType: 'skill_bonus', targetKey: 'diplomacia', value: -5 },
      { id: 'age-dis-rab-enganacao', targetType: 'skill_bonus', targetKey: 'enganacao', value: -5 },
      { id: 'age-dis-rab-intuicao', targetType: 'skill_bonus', targetKey: 'intuicao', value: -5 },
      { id: 'age-dis-rab-percepcao', targetType: 'skill_bonus', targetKey: 'percepcao', value: -5 },
      { id: 'age-dis-rab-religiao', targetType: 'skill_bonus', targetKey: 'religiao', value: -5 },
      { id: 'age-dis-rab-vontade', targetType: 'skill_bonus', targetKey: 'vontade', value: -5 },
    ],
  },
  {
    id: 'recurvado',
    name: 'Recurvado',
    effectSummary: 'Conta como Pequeno (−2 em manobras, armas menores), sem o bônus de Furtividade.',
    modifiers: [],
  },
  {
    id: 'sono_ruim',
    name: 'Sono Ruim',
    effectSummary: 'O descanso vale uma categoria pior; no pior caso, não recupera nada.',
    modifiers: [],
  },
  {
    id: 'teimoso',
    name: 'Teimoso',
    effectSummary: 'Não recebe nem dá bônus de ajuda.',
    modifiers: [],
  },
  {
    id: 'tosse',
    name: 'Tosse',
    effectSummary: 'Ação e investigação: 1d6 por rodada, 1 perde o turno. Interpretação: 1d6 a cada teste de Presença, 1 dá −5.',
    modifiers: [],
  },
];

export function getAgeBracketDef(id?: OrdemAgeBracketId | null): OrdemAgeBracketDef {
  return ORDEM_AGE_BRACKETS.find((b) => b.id === id) || ORDEM_AGE_BRACKETS[2];
}

export function adjustSleepMultiplierForSonoRuim(
  comfortMultiplier: 0.5 | 1 | 2 | 3,
  hasSonoRuim: boolean
): 0 | 0.5 | 1 | 2 | 3 {
  if (!hasSonoRuim) return comfortMultiplier;
  if (comfortMultiplier === 3) return 2;
  if (comfortMultiplier === 2) return 1;
  if (comfortMultiplier === 1) return 0.5;
  return 0;
}

export function buildAgeDynamicModifiers(
  sheetData?: Partial<OrdemSheetData> | null,
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): RuleModifier[] {
  if (!isVariedAgeActive(seriesRules, isInCampaign)) return [];

  const mods: RuleModifier[] = [];
  const bracket = sheetData?.ageBracket;

  if (bracket === 'crianca') {
    // Tampinha (deslocamento 6m = -3 sobre padrão 9m, +2 Furtividade) + Sorte de Principiante (+2 Def, +5 Fort/Ref/Von)
    mods.push(
      { id: 'age-crianca-desloc', targetType: 'displacement', targetKey: 'deslocamento', value: -3 },
      { id: 'age-crianca-furt', targetType: 'skill_bonus', targetKey: 'furtividade', value: 2 },
      { id: 'age-crianca-def', targetType: 'defense', targetKey: 'defense', value: 2 },
      { id: 'age-crianca-fort', targetType: 'skill_bonus', targetKey: 'fortitude', value: 5 },
      { id: 'age-crianca-ref', targetType: 'skill_bonus', targetKey: 'reflexos', value: 5 },
      { id: 'age-crianca-von', targetType: 'skill_bonus', targetKey: 'vontade', value: 5 }
    );
  } else if (bracket === 'adolescente') {
    mods.push({ id: 'age-adol-impeto', targetType: 'vital_max', targetKey: 'pe', value: 5 });
  }

  for (const disId of sheetData?.ageDisadvantages || []) {
    const def = ORDEM_AGE_DISADVANTAGES.find((d) => d.id === disId);
    if (def && def.modifiers.length > 0) {
      mods.push(...def.modifiers);
    }
  }

  return mods;
}

// ============================================================================
// 7. INSPIRAÇÃO RESOLUTA (OPRPG p. 174–175)
// ============================================================================

export interface ResoluteInspirationEntry {
  minRoll: number;
  maxRoll: number;
  name: string;
  summary: string;
  effectKind: 'attack_bonus' | 'for_plus_action' | 'rd_mental' | 'heal_vitals' | 'unparalyze_action';
}

export const ORDEM_RESOLUTE_INSPIRATION_TABLE: ResoluteInspirationEntry[] = [
  {
    minRoll: 1,
    maxRoll: 2,
    name: 'Chamas da Vingança',
    summary: '+5 em ataques contra quem causou a morte, até o fim da cena.',
    effectKind: 'attack_bonus',
  },
  {
    minRoll: 3,
    maxRoll: 4,
    name: 'Força do Ódio',
    summary: '+2 em Força até o fim da cena e +1 ação padrão no próximo turno.',
    effectKind: 'for_plus_action',
  },
  {
    minRoll: 5,
    maxRoll: 6,
    name: 'Mente em Luto',
    summary: 'RD Mental 10 até o fim da cena.',
    effectKind: 'rd_mental',
  },
  {
    minRoll: 7,
    maxRoll: 8,
    name: 'Resoluto',
    summary: 'Recupera 4d8 + 4 PV e 2d6 PE (ou PD).',
    effectKind: 'heal_vitals',
  },
  {
    minRoll: 9,
    maxRoll: 10,
    name: 'Loucura Selvagem',
    summary: 'Encerra paralisia e dá +1 ação padrão no próximo turno.',
    effectKind: 'unparalyze_action',
  },
];

export function resolveResoluteInspiration1d10(roll: number): ResoluteInspirationEntry {
  const r = Math.max(1, Math.min(10, Math.trunc(roll || 1)));
  return (
    ORDEM_RESOLUTE_INSPIRATION_TABLE.find((e) => r >= e.minRoll && r <= e.maxRoll) ||
    ORDEM_RESOLUTE_INSPIRATION_TABLE[0]
  );
}

// ============================================================================
// 8. LOUCURA NÃO LETAL (OPRPG p. 175)
// ============================================================================

export type NonLethalMadnessKey =
  | 'culpa_sua'
  | 'euforia_catatonica'
  | 'alucinacoes'
  | 'furia_homicida'
  | 'amnesia_paranormal'
  | 'descontrole_mortal';

export interface OrdemNonLethalMadnessDef {
  roll: 1 | 2 | 3 | 4 | 5 | 6;
  key: NonLethalMadnessKey;
  name: string;
  summary: string;
}

export interface OrdemNonLethalMadnessState {
  roll: 1 | 2 | 3 | 4 | 5 | 6;
  key: NonLethalMadnessKey;
  name: string;
  targetAllyName?: string;
  checksCount: number;
  catatonic?: boolean;
  forgottenSkillIds?: string[];
  forgottenProficiencies?: string[];
  /** Amnésia: o que foi perdido, guardado para devolver se o mestre curar a loucura */
  savedAbilities?: CharacterAbility[];
  savedSkills?: OrdemSkill[];
  savedProficiencies?: string[];
}

export const ORDEM_NON_LETHAL_MADNESS_TABLE: OrdemNonLethalMadnessDef[] = [
  {
    roll: 1,
    key: 'culpa_sua',
    name: 'A Culpa É Toda Sua',
    summary: 'Odeia um aliado escolhido pelo mestre. No início de cada cena, dado ímpar = precisa atacá-lo.',
  },
  {
    roll: 2,
    key: 'euforia_catatonica',
    name: 'Euforia Catatônica',
    summary:
      'Limite de PE por turno dobrado, mas não recupera PE/PD e perde 1d10 no início de cada cena. Ao zerar, fica Atordoado para sempre.',
  },
  {
    roll: 3,
    key: 'alucinacoes',
    name: 'Alucinações',
    summary: 'Vontade a cada cena (DT 20, +5 por teste já feito). Falha: perde o 1º turno. Falha por 5 ou mais: Atordoado para sempre.',
  },
  {
    roll: 4,
    key: 'furia_homicida',
    name: 'Fúria Homicida',
    summary: '+2 em ataque e dano corpo a corpo. Vontade a cada cena (DT 20, +5 por teste já feito): se falhar, ataca todos à vista.',
  },
  {
    roll: 5,
    key: 'amnesia_paranormal',
    name: 'Amnésia Paranormal',
    summary: 'Perde os poderes de classe. Cada perícia e proficiência: dado ímpar = esquecida.',
  },
  {
    roll: 6,
    key: 'descontrole_mortal',
    name: 'Descontrole Mortal',
    summary: 'No início da cena (ou da rodada, em ação e investigação), dado ímpar = gasta o turno atacando a si mesmo.',
  },
];

export function resolveNonLethalMadness1d6(d6Roll: number): OrdemNonLethalMadnessDef {
  const r = Math.max(1, Math.min(6, Math.trunc(d6Roll || 1))) as 1 | 2 | 3 | 4 | 5 | 6;
  return (
    ORDEM_NON_LETHAL_MADNESS_TABLE.find((e) => e.roll === r) || ORDEM_NON_LETHAL_MADNESS_TABLE[0]
  );
}
