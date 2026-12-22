import { useState } from 'react';
import {
  skippedTrail65Power,
  OrdemSheetData,
  OrdemAttributes,
  OrdemSkill,
  CharacterAbility,
  ActiveCondition,
  SceneEffect,
  CursePricePrompt,
  DiceRollResult,
  createDefaultOrdemSheet,
  hasDyingCondition,
  ComputedBonuses,
  SystemSkillDefinition,
  ORDEM_ORIGINS,
  getOrdemSkillAttrOverride,
  type OrdemOriginDefinition,
  ORDEM_TRAILS,
  getOrdemTrailDisplayName,
  ORDEM_PATENTS,
  ORDEM_SKILLS_METADATA,
  ORDEM_PROFICIENCY_OPTIONS,
  getOrdemPeLimit,
  getOrdemRitualPeLimit,
  getOrdemRitualDT,
  getOrdemEffectiveCredit,
  formatOrdemDiceLabel,
  getLerDieSides,
  hasAbsorverConhecimento,
  getSurvivorTrailDef,
  hasEntendidoActive,
  hasEntendidoPeritoDiscount,
  hasEmpenho,
  CompendiumEntryData,
  OrdemSeriesRules,
  getEffectiveClassProgressionNex,
  getEffectiveExperienceLevel,
  isSeparateNexAndLevelActive,
  nexToExperienceLevel,
  isDeterminationPointsActive,
  isDebilitatingInjuriesActive,
  isPermanentLesoesActive,
  ORDEM_AGE_BRACKETS,
  ORDEM_AGE_DISADVANTAGES,
  computeNarrativeTake10,
  isNarrativeCombatActive,
  isNonLethalMadnessActive,
  isVariedAgeActive,
  isPlayingWithoutMapActive,
  meterToZoneLabel,
  NarrativeActionComplexity,
  SAH_PATENT_EVOLUTION_TIERS,
  isPatentEvolutionActive,
  getPatentEvolutionTier,
  getNextPatentEvolutionTier,
  getPatentPeritoTiers,
} from '@totalrpg/shared';

import { Icon } from '../ui/Icon';
import { ElementBadge, elementChoiceClasses } from '../ui/ElementBadge';
import { SourceTagBadge } from '../ui/ContentSourceFilterBar';
import { SahNexExperiencePanel } from './SahNexExperiencePanel';
import { SahSheetInjuriesBanner } from './SahInjuriesAndPdControls';
import { NarrativeAndZonelessBar } from './SahOptionalRulesPanels';
interface OrdemSheetProps {
  data: OrdemSheetData;
  bonuses: ComputedBonuses;
  customSkills: SystemSkillDefinition[];
  abilities?: CharacterAbility[];
  compendiumEntries?: CompendiumEntryData[];
  allowedSources?: string[] | null;
  seriesRules?: Partial<OrdemSeriesRules> | null;
  isInCampaign?: boolean;
  isOverloaded?: boolean;
  isMachucado?: boolean;
  hasActiveInitiativeOrder?: boolean;
  isMyTurnInCombat?: boolean;
  currentRoundNumber?: number;
  peSpentThisTurn?: number;
  isEditMode: boolean;
  canEditVitals?: boolean;
  canEditAttributes: boolean;
  canEditAbilities: boolean;
  onLogActivity?: (entry: {
    category: 'condition' | 'vital' | 'system';
    summary: string;
    details?: string;
    tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'purple';
  }) => void;
  onChange: (updated: OrdemSheetData) => void;
  onSyncTrailAbilities?: (trailId: string, nex: number) => void;
  onUpdateAbilities?: (nextAbilities: CharacterAbility[]) => void;
  onUpdateSceneEffects?: (nextEffects: SceneEffect[]) => void;
  onTranscendAtMilestone?: (
    milestone: number,
    power: CharacterAbility,
    affinityElement?: string
  ) => void;
  onFeedback?: (msg: string) => void;
  onOpenNexEvolution?: () => void;
  /** Liberação de evolução do mestre (jogador sem edição livre de atributos) */
  progressionGrantInfo?: { remaining: number; capLabel: string } | null;
  onOpenPatentPromotion?: () => void;
  onOpenSurvivorStage?: () => void;
  onOpenSurvivorRecruit?: () => void;
  onConvertMundanoToSurvivor?: () => void;
  onCheckResource?: (amount: number, powerLabel?: string) => boolean;
  /** Combate Narrativo: PE a mais quando há habilidade aplicada ao teste */
  narrativePeExtra?: number;
  onAgeBodyDamage?: (label: string) => void;
  onSpendResource?: (amount: number, extraSceneEffect?: SceneEffect) => boolean;
  onLoseSanity?: (amount: number, reason: string, kind?: 'loss' | 'damage' | 'cost') => void;
  onHealPv?: (amount: number, label?: string) => void;
  onRoll: (
    label: string,
    count: number,
    sides: number,
    modifier: number,
    cursePricePrompt?: CursePricePrompt,
    extraOpts?: {
      extraDice?: Array<{ count: number; sides: number; label: string }>;
      mapaCelestePayload?: DiceRollResult['mapaCelestePayload'];
      fixedRolls?: number[];
    }
  ) => void;
  onTriggerOriginSpecial?: (originId: string) => void;
}

const ATTRIBUTE_LABELS: Record<keyof OrdemAttributes, string> = {
  agi: 'Agilidade',
  for: 'Força',
  int: 'Intelecto',
  pre: 'Presença',
  vig: 'Vigor',
};

export function OrdemSheet({
  data,
  bonuses,
  customSkills,
  abilities = [],
  compendiumEntries = [],
  allowedSources,
  seriesRules,
  isInCampaign = false,
  isOverloaded = false,
  isMachucado = false,
  hasActiveInitiativeOrder = false,
  isMyTurnInCombat = false,
  currentRoundNumber = 1,
  peSpentThisTurn = 0,
  isEditMode,
  canEditVitals = false,
  canEditAttributes,
  canEditAbilities,
  onLogActivity,
  onChange,
  onSyncTrailAbilities,
  onUpdateAbilities,
  onUpdateSceneEffects,
  onTranscendAtMilestone,
  onFeedback,
  onOpenNexEvolution,
  progressionGrantInfo,
  onOpenPatentPromotion,
  onOpenSurvivorStage,
  onOpenSurvivorRecruit,
  onConvertMundanoToSurvivor,
  onCheckResource,
  narrativePeExtra = 0,
  onAgeBodyDamage,
  onSpendResource,
  onLoseSanity,
  onHealPv,
  onRoll,
  onTriggerOriginSpecial,
}: OrdemSheetProps) {
  // Poder de origem armado (+5 no próximo teste). Guarda qual origem, pois o Flashback pode dar uma segunda.
  const [armedOriginId, setArmedOriginId] = useState<string | null>(null);
  const armedOriginObj = armedOriginId ? ORDEM_ORIGINS.find((o) => o.id === armedOriginId) : undefined;
  // Controle por perícia para ignorar a penalidade -5 de Kit (caso o uso específico não exija kit)
  const [ignoreMissingKitBySkill, setIgnoreMissingKitBySkill] = useState<Record<string, boolean>>({});
  const [customProfInput, setCustomProfInput] = useState('');

  const fallback = createDefaultOrdemSheet().sheetData;
  const baseSkills = data?.skills && data.skills.length > 0 ? data.skills : fallback.skills;

  // Mescla as perícias da ficha com novas perícias criadas pelo Admin
  const mergedSkills: OrdemSkill[] = [...baseSkills];
  for (const cs of customSkills) {
    if (!mergedSkills.some((s) => s.id === cs.skillKey)) {
      mergedSkills.push({
        id: cs.skillKey,
        name: cs.name,
        attribute: (cs.defaultAttribute as keyof OrdemAttributes) || 'int',
        trainingDegree: 0,
        otherModifier: 0,
      });
    }
  }

  const safeData: OrdemSheetData = {
    ...fallback,
    ...data,
    attributes: { ...fallback.attributes, ...(data?.attributes || {}) },
    skills: mergedSkills,
  };

  const allowAttrEdit = isEditMode && canEditAttributes;
  const allowSkillEdit = isEditMode && canEditAbilities;
  const patentEvoActive = isPatentEvolutionActive(safeData, seriesRules, Boolean(isInCampaign));
  const curPatentTier = getPatentEvolutionTier(safeData.patent);
  const nextPatentTier = getNextPatentEvolutionTier(safeData.patent);
  const separateNexActive = isSeparateNexAndLevelActive(safeData, seriesRules, isInCampaign);
  const effectiveLevel = getEffectiveExperienceLevel(safeData, seriesRules, isInCampaign);
  const classProgNex = getEffectiveClassProgressionNex(safeData, seriesRules, isInCampaign);
  const pdActive = isDeterminationPointsActive(seriesRules, Boolean(isInCampaign), safeData);
  const debInjuriesActive = isDebilitatingInjuriesActive(seriesRules, Boolean(isInCampaign));
  const permLesoesActive = isPermanentLesoesActive(seriesRules, Boolean(isInCampaign));

  const effectiveFor = safeData.attributes.for + (bonuses.attributes['for'] || 0);
  const effectiveAgi = safeData.attributes.agi + (bonuses.attributes['agi'] || 0);
  const effectiveInt = safeData.attributes.int + (bonuses.attributes['int'] || 0);
  const effectivePre = safeData.attributes.pre + (bonuses.attributes['pre'] || 0);
  const effectiveVig = safeData.attributes.vig + (bonuses.attributes['vig'] || 0);

  const normOrigin = (safeData.origin || '').trim().toLowerCase();
  const originObj = ORDEM_ORIGINS.find(
    (o) => o.id === normOrigin || o.name.toLowerCase() === normOrigin
  );
  const originId = originObj?.id || '';
  // Flashback (Especialista, SaH): poder de uma segunda origem
  const flashbackOriginObj = (() => {
    const fbId = safeData.originMeta?.flashbackOriginId;
    return fbId && fbId !== originId ? ORDEM_ORIGINS.find((o) => o.id === fbId) : undefined;
  })();
  const hasOriginPower = (id: string) => originId === id || flashbackOriginObj?.id === id;

  const effectiveCredit = getOrdemEffectiveCredit(safeData.patent, safeData.origin);
  const isTeoricoConspiracao = hasOriginPower('teorico_conspiracao');
  const mentalResistance = isTeoricoConspiracao ? Math.max(0, effectiveInt) : 0;
  const isTrabalhadorRural = hasOriginPower('trabalhador_rural');

  const sceneEffects = safeData.sceneEffects || [];
  const faroPistasUsedInScene = Boolean(
    isInCampaign && sceneEffects.some((e) => e.id === 'orig-scene-faro-pistas')
  );
  const impostorUsedInScene = Boolean(
    isInCampaign && sceneEffects.some((e) => e.id === 'orig-scene-impostor')
  );

  // Poderes de Tropa de Choque para indicadores e automação
  const hasCascaGrossa = abilities.some(
    (a) =>
      a.id === 'trail-tropa_choque-10' ||
      a.name.toLowerCase().includes('casca grossa')
  );
  const hasCaiDentro = abilities.some(
    (a) =>
      a.id === 'trail-tropa_choque-40' ||
      a.name.toLowerCase().includes('cai dentro')
  );
  const hasInquebravel = abilities.some(
    (a) =>
      a.id === 'trail-tropa_choque-99' ||
      a.name.toLowerCase().includes('inquebrável') ||
      a.name.toLowerCase().includes('inquebravel')
  );

  // Habilidades e Poderes de Especialista
  const isEspecialista = safeData.characterClass === 'especialista';
  const hasEcletico =
    isEspecialista ||
    abilities.some(
      (a) =>
        a.name.toLowerCase().includes('eclético') ||
        a.name.toLowerCase().includes('ecletico')
    );
  const hasPerito =
    isEspecialista ||
    abilities.some((a) => a.name.toLowerCase().includes('perito'));
  const hasConhecimentoAplicadoPower = abilities.some(
    (a) =>
      a.id === 'ord-pwr-esp-conhecimento-aplicado' ||
      a.name.toLowerCase().includes('conhecimento aplicado')
  );
  // Bibliotecário 10% (Conhecimento Prático, SaH): mesmo efeito; com Conhecimento Aplicado o custo cai 1 PE
  const hasConhecimentoPratico = abilities.some((a) => a.id === 'trail-bibliotecario-10');
  const hasConhecimentoAplicado = hasConhecimentoAplicadoPower || hasConhecimentoPratico;
  const intSwapCost = hasConhecimentoAplicadoPower && hasConhecimentoPratico ? 1 : 2;
  const intSwapLabel = hasConhecimentoPratico && !hasConhecimentoAplicadoPower ? 'Conhecimento Prático' : 'Conhecimento Aplicado';
  // Bibliotecário 40% (Leitor Contumaz): dado de Ler vira d8 e vale para qualquer perícia; Absorver Conhecimento sobe +1 passo
  const hasLeitorContumaz = abilities.some((a) => a.id === 'trail-bibliotecario-40');
  const lerDieSides = getLerDieSides(abilities);
  const hasAbsorver = hasAbsorverConhecimento(abilities);
  const hasPeritoExplosivos = abilities.some(
    (a) =>
      a.id === 'ord-pwr-esp-perito-explosivos' ||
      a.name.toLowerCase().includes('perito em explosivos')
  );
  const hasPrimeiraImpressao = abilities.some(
    (a) =>
      a.id === 'ord-pwr-esp-primeira-impressao' ||
      a.name.toLowerCase().includes('primeira impressão') ||
      a.name.toLowerCase().includes('primeira impressao')
  );
  const hasAssassinar = abilities.some(
    (a) =>
      a.id === 'trail-infiltrador-65' ||
      a.name.toLowerCase().includes('assassinar')
  );
  const hasMochileiro = abilities.some(
    (a) =>
      a.isActive !== false &&
      (a.id.toLowerCase().includes('mochileiro') ||
        a.name.toLowerCase().includes('mochileiro'))
  );
  const hasApegoAngustiadoSheet = abilities.some(
    (a) =>
      a.isActive !== false &&
      (a.id.toLowerCase().includes('apego-angustiado') ||
        a.name.toLowerCase().includes('apego angustiado'))
  );
  const isDyingNow = hasDyingCondition(
    (safeData as { conditions?: ActiveCondition[] }).conditions ||
      safeData.activeConditions
  );
  const hasValentao = abilities.some(
    (a) =>
      a.isActive !== false &&
      (a.id.toLowerCase().includes('valentao') ||
        a.name.toLowerCase().includes('valentão') ||
        a.name.toLowerCase().includes('valentao'))
  );
  const primeiraImpressaoUsedInScene = Boolean(
    isInCampaign && sceneEffects.some((e) => e.id === 'pwr-scene-primeira-impressao')
  );

  // Habilidades e Poderes de Ocultista & Poderes Paranormais
  const hasIntuicaoParanormal = abilities.some(
    (a) =>
      a.isActive !== false &&
      (a.id.includes('intuicao-paranormal') ||
        a.name.toLowerCase().includes('intuição paranormal') ||
        a.name.toLowerCase().includes('intuicao paranormal'))
  );
  const hasIdentificacaoParanormal = abilities.some(
    (a) =>
      a.isActive !== false &&
      (a.id.includes('identificacao-paranormal') ||
        a.name.toLowerCase().includes('identificação paranormal') ||
        a.name.toLowerCase().includes('identificacao paranormal'))
  );
  const hasInabalavel =
    (safeData.trail === 'intuitivo' &&
      classProgNex >= 65 &&
      !skippedTrail65Power('intuitivo', abilities)) ||
    abilities.some(
      (a) =>
        a.id === 'trail-intuitivo-65' ||
        a.name.toLowerCase().includes('inabalável') ||
        a.name.toLowerCase().includes('inabalavel')
    );
  const resistirPowers = abilities.filter(
    (a) =>
      a.isActive !== false &&
      a.name.toLowerCase().includes('resistir a ')
  );
  const sangueFerventeAb = abilities.find(
    (a) =>
      a.isActive !== false &&
      (a.id.includes('sangue-fervente') ||
        a.name.toLowerCase().includes('sangue fervente'))
  );
  const sangueVivoAb = abilities.find(
    (a) =>
      a.isActive !== false &&
      (a.id.includes('sangue-vivo') ||
        a.name.toLowerCase().includes('sangue vivo'))
  );
  const campoProtetorAb = abilities.find(
    (a) =>
      a.isActive !== false &&
      (a.id.includes('campo-protetor') ||
        a.name.toLowerCase().includes('campo protetor'))
  );
  const hasCampoProtetor = Boolean(campoProtetorAb);
  const hasCampoProtetorAffinity = Boolean(
    campoProtetorAb &&
      (campoProtetorAb.hasAffinityUpgrade ||
        campoProtetorAb.name.toLowerCase().includes('afinidade'))
  );

  const interludePhysical = Math.max(0, Number(safeData.interludeBonusDice?.physical || 0));
  const interludeMental = Math.max(0, Number(safeData.interludeBonusDice?.mental || 0));
  const [armInterludePhysical, setArmInterludePhysical] = useState(false);
  const [armInterludeMental, setArmInterludeMental] = useState(false);
  // Leitor Contumaz (Bibliotecário 40%, SaH): +1 dado no bônus de Ler por 2 PE
  const [armLeitorExtra, setArmLeitorExtra] = useState(false);

  function adjustInterludeDice(kind: 'physical' | 'mental', delta: number) {
    const nextPhys =
      kind === 'physical' ? Math.max(0, interludePhysical + delta) : interludePhysical;
    const nextMent =
      kind === 'mental' ? Math.max(0, interludeMental + delta) : interludeMental;
    onChange({
      ...safeData,
      interludeBonusDice: { physical: nextPhys, mental: nextMent },
    });
  }
  const [armIntuicaoParanormal, setArmIntuicaoParanormal] = useState(false);

  const [armedEcleticoDegree, setArmedEcleticoDegree] = useState<0 | 5 | 10 | 15>(0);
  const peritoTierList: Array<{ dice: 6 | 8 | 10 | 12; cost: number; minNex: number }> =
    patentEvoActive
      ? getPatentPeritoTiers(safeData.patent).map((t) => ({
          dice: t.dice,
          cost: t.cost,
          minNex: 0,
        }))
      : [
          { dice: 6, cost: 2, minNex: 5 },
          { dice: 8, cost: 3, minNex: 25 },
          { dice: 10, cost: 4, minNex: 55 },
          { dice: 12, cost: 5, minNex: 85 },
        ];
  const maxPeritoTierDice: 6 | 8 | 10 | 12 = patentEvoActive
    ? peritoTierList[peritoTierList.length - 1]?.dice ?? 6
    : classProgNex >= 85
    ? 12
    : classProgNex >= 55
    ? 10
    : classProgNex >= 25
    ? 8
    : 6;
  const [selectedPeritoTierDice, setSelectedPeritoTierDice] = useState<6 | 8 | 10 | 12>(
    maxPeritoTierDice
  );
  const [armPerito, setArmPerito] = useState(false);
  const [armConhecimentoAplicado, setArmConhecimentoAplicado] = useState(false);
  const activePeritoDice: 6 | 8 | 10 | 12 =
    selectedPeritoTierDice <= maxPeritoTierDice ? selectedPeritoTierDice : maxPeritoTierDice;
  const peritoBaseCost =
    peritoTierList.find((t) => t.dice === activePeritoDice)?.cost ?? 2;
  const peritoCost = Math.max(
    1,
    peritoBaseCost - (hasEntendidoPeritoDiscount(abilities) ? 1 : 0)
  );
  const hasEntendido = hasEntendidoActive(abilities);
  const hasEmpenhoPower = hasEmpenho(abilities);
  const ecleticoCost =
    armedEcleticoDegree === 15
      ? 6
      : armedEcleticoDegree === 10
      ? 4
      : armedEcleticoDegree === 5
      ? 2
      : 0;

  // Defesa em Ordem Paranormal: 10 + AGI + Bônus (+5 Inquebrável se Machucado) - 5 se sobrecarregado
  const overloadPenalty = isOverloaded ? -5 : 0;
  const inquebravelDefenseBonus = hasInquebravel && isMachucado ? 5 : 0;
  const totalDefense = 10 + effectiveAgi + bonuses.defense + inquebravelDefenseBonus + overloadPenalty;

  // Cálculos de Ações Especiais de Defesa (Reação • 1x/Rodada, Cap. 4 p. 88)
  function getDefenseSkillInfo(skillId: string): { trained: boolean; total: number } {
    const sk = mergedSkills.find((s) => s.id === skillId);
    const meta = ORDEM_SKILLS_METADATA.find((m) => m.id === skillId);
    const ignoresLoad = bonuses.ignoresLoadPenaltySkills.includes(skillId);
    const loadPen = meta?.armorPenalty && isOverloaded && !ignoresLoad ? -5 : 0;
    const affinityExtra = skillId === 'reflexos' && hasCampoProtetorAffinity ? 5 : 0;
    const total =
      (sk?.trainingDegree || 0) +
      (sk?.otherModifier || 0) +
      bonuses.skillBonusAll +
      (bonuses.skillBonus[skillId] || 0) +
      loadPen +
      affinityExtra;
    return {
      trained: (sk?.trainingDegree || 0) >= 5,
      total,
    };
  }
  const reflexosInfo = getDefenseSkillInfo('reflexos');
  const fortitudeInfo = getDefenseSkillInfo('fortitude');
  const dodgeBonus = bonuses.dodgeBonus || 0;
  const esquivaTotal = totalDefense + reflexosInfo.total + dodgeBonus;
  const esquivaCampoProtetor = esquivaTotal + 5;
  const cascaGrossaRd = hasCascaGrossa ? Math.max(0, effectiveVig) : 0;
  const blockRdBonus = bonuses.blockRdBonus || 0;
  const blockBaseRd = fortitudeInfo.total + cascaGrossaRd + blockRdBonus;
  const passivePhysicalRd =
    bonuses.damageResistances
      .filter((rd) => {
        const t = rd.type.toLowerCase();
        return (
          t.includes('físic') ||
          t.includes('fisic') ||
          t.includes('geral') ||
          t.includes('todo') ||
          t.includes('dano')
        );
      })
      .reduce((acc, rd) => acc + rd.value, 0) +
    (hasInquebravel && isMachucado ? 5 : 0);
  const blockTotalRd = blockBaseRd + passivePhysicalRd;
  const otherSpecificRds = bonuses.damageResistances.filter((rd) => {
    const t = rd.type.toLowerCase();
    return !(
      t.includes('físic') ||
      t.includes('fisic') ||
      t.includes('geral') ||
      t.includes('todo') ||
      t.includes('dano')
    );
  });

  // Limite de PE/turno e DT de Rituais automáticos (v1.3)
  const basePeLimitPerTurn = getOrdemPeLimit(classProgNex, safeData.origin, abilities);
  const isEuforiaCatatonica =
    isNonLethalMadnessActive(seriesRules, Boolean(isInCampaign)) &&
    safeData.nonLethalMadnessEffect?.key === 'euforia_catatonica';
  const ageRuleActive = isVariedAgeActive(seriesRules, Boolean(isInCampaign));
  const peLimitPerTurn = isEuforiaCatatonica ? basePeLimitPerTurn * 2 : basePeLimitPerTurn;
  const ritualPeLimit =
    (isEuforiaCatatonica ? 2 : 1) *
    getOrdemRitualPeLimit(
      classProgNex,
      safeData.origin,
      abilities,
      effectivePre,
      safeData.trail
    );
  const narrativeCombatActive = isNarrativeCombatActive(seriesRules, Boolean(isInCampaign));
  const playingWithoutMapActive = isPlayingWithoutMapActive(seriesRules, Boolean(isInCampaign));
  const ritualDT =
    getOrdemRitualDT(
      classProgNex,
      effectivePre,
      safeData.trail,
      abilities,
      safeData.origin,
      undefined,
      safeData.sceneEffects
    ) + (bonuses.ritualDtBonus || 0);
  const effectiveDisplacement = Math.max(
    0,
    (safeData.displacement || 9) + (bonuses.displacementBonus || 0) - (isOverloaded ? 3 : 0)
  );

  const buildCursePricePromptForAttr = (
    attrKey: keyof OrdemAttributes
  ): CursePricePrompt | undefined => {
    const info = bonuses.cursePriceByAttr?.[attrKey];
    if (!info || info.curseCount <= 0) return undefined;
    return {
      element: info.element,
      attributeLabel: info.attrLabel,
      curseCount: info.curseCount,
      sanLossOnFail: info.sanLoss,
    };
  };

  const classTrails = ORDEM_TRAILS.filter(
    (t) => t.classId === safeData.characterClass
  );
  const activeTrailObj = ORDEM_TRAILS.find((t) => t.id === safeData.trail);

  function handleAttributeChange(key: keyof OrdemAttributes, value: number) {
    onChange({
      ...safeData,
      attributes: {
        ...safeData.attributes,
        [key]: Math.max(0, Math.min(10, value)),
      },
    });
  }

  function handleSkillChange(skillId: string, changes: Partial<OrdemSkill>) {
    const updatedSkills = safeData.skills.map((sk) =>
      sk.id === skillId ? { ...sk, ...changes } : sk
    );
    onChange({ ...safeData, skills: updatedSkills });
  }

  /** Barra de automação do poder de origem na seção de perícias (origem principal ou do Flashback). */
  function renderOriginPowerBar(originId: string, originObj: OrdemOriginDefinition | undefined) {
    const armOriginBoost = armedOriginId === originId;
    const setArmOriginBoost = (next: (prev: boolean) => boolean) =>
      setArmedOriginId(next(armOriginBoost) ? originId : null);
    return (
      <>
        {[
          'academico',
          'atleta',
          'executivo',
          'investigador',
          'trabalhador_rural',
          'ti',
          'trambiqueiro',
          'diplomata',
          'explorador',
          'fotografo',
          'legista_noturno',
          'motorista',
          'reporter_investigativo',
          'psicologo',
          'jovem_mistico',
          'cosplayer',
          ...(pdActive ? ['vitima'] : []),
        ].includes(originId) && (
          <div className="mb-3 p-3 rounded-xl bg-amber-950/20 border border-amber-700/40 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-amber-200 min-w-0 flex-1 basis-64">
              <strong className="text-amber-400">
                <Icon name="sparkles" /> {originObj?.powerName} (Poder de {originObj?.name}):
              </strong>{' '}
              <span className="text-zinc-300">{originObj?.powerDescription}</span>
            </div>

            {originId === 'ti' ? (
              <button
                type="button"
                onClick={() => {
                  if (onSpendResource && !onSpendResource(2)) return;
                  const tecSk = safeData.skills.find((s) => s.id === 'tecnologia');
                  const tecDice =
                    effectiveInt + bonuses.skillDiceAll + (bonuses.skillDice['tecnologia'] || 0);
                  const tecMod =
                    (tecSk?.trainingDegree || 0) +
                    (tecSk?.otherModifier || 0) +
                    bonuses.skillBonusAll +
                    (bonuses.skillBonus['tecnologia'] || 0);
                  onRoll('Motor de Busca (Substituído por Tecnologia)', tecDice, 20, tecMod);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer sm:shrink-0 shadow"
              >
                Usar Motor de Busca (-2 PE → Rolar Tecnologia)
              </button>
            ) : originId === 'diplomata' ? (
              <button
                type="button"
                onClick={() => {
                  if (onSpendResource && !onSpendResource(2)) return;
                  const dipSk = safeData.skills.find((s) => s.id === 'diplomacia');
                  const dipDice =
                    effectivePre + bonuses.skillDiceAll + (bonuses.skillDice['diplomacia'] || 0);
                  const dipMod =
                    (dipSk?.trainingDegree || 0) +
                    (dipSk?.otherModifier || 0) +
                    bonuses.skillBonusAll +
                    (bonuses.skillBonus['diplomacia'] || 0);
                  onRoll('Conexões (Substituído por Diplomacia • -2 PE)', dipDice, 20, dipMod);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer sm:shrink-0 shadow"
              >
                Usar Conexões (-2 PE → Rolar Diplomacia)
              </button>
            ) : originId === 'psicologo' ? (
              <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const profSk = safeData.skills.find((s) => s.id === 'profissao');
                    const profDice =
                      effectiveInt + bonuses.skillDiceAll + (bonuses.skillDice['profissao'] || 0);
                    const profMod =
                      (profSk?.trainingDegree || 0) +
                      (profSk?.otherModifier || 0) +
                      bonuses.skillBonusAll +
                      (bonuses.skillBonus['profissao'] || 0);
                    onRoll('Terapia (Profissão como Diplomacia)', profDice, 20, profMod);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-amber-300 border border-amber-600/60 text-xs font-bold cursor-pointer"
                >
                  Profissão como Diplomacia (0 PE)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onSpendResource && !onSpendResource(2)) return;
                    const profSk = safeData.skills.find((s) => s.id === 'profissao');
                    const profDice =
                      effectiveInt + bonuses.skillDiceAll + (bonuses.skillDice['profissao'] || 0);
                    const profMod =
                      (profSk?.trainingDegree || 0) +
                      (profSk?.otherModifier || 0) +
                      bonuses.skillBonusAll +
                      (bonuses.skillBonus['profissao'] || 0);
                    onRoll('Terapia — Resistência Mental (-2 PE • 1x/Rodada)', profDice, 20, profMod);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer shadow"
                >
                  Terapia: Resistência Mental (-2 PE)
                </button>
              </div>
            ) : originId === 'vitima' && pdActive ? (
              <button
                type="button"
                onClick={() => {
                  const vonSk = safeData.skills.find((s) => s.id === 'vontade');
                  const vonDice =
                    effectivePre +
                    bonuses.skillDiceAll +
                    (bonuses.skillDice['vontade'] || 0) +
                    1;
                  const vonMod =
                    (vonSk?.trainingDegree || 0) +
                    (vonSk?.otherModifier || 0) +
                    bonuses.skillBonusAll +
                    (bonuses.skillBonus['vontade'] || 0);
                  onRoll(
                    'Vontade vs Medo (Cicatrizes Psicológicas • +1d20)',
                    vonDice,
                    20,
                    vonMod
                  );
                }}
                className="px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-600 text-white text-xs font-bold cursor-pointer sm:shrink-0 shadow"
              >
                Rolar Vontade vs Medo (+1d20)
              </button>
            ) : originId === 'cosplayer' ? (
              <button
                type="button"
                onClick={() => {
                  const artSk = safeData.skills.find((s) => s.id === 'artes');
                  const artDice =
                    effectivePre + bonuses.skillDiceAll + (bonuses.skillDice['artes'] || 0);
                  const artMod =
                    (artSk?.trainingDegree || 0) +
                    (artSk?.otherModifier || 0) +
                    bonuses.skillBonusAll +
                    (bonuses.skillBonus['artes'] || 0);
                  onRoll('Não É Fantasia, É Cosplay! (Disfarce com Artes)', artDice, 20, artMod);
                }}
                className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-amber-950 text-amber-300 border border-amber-600/60 text-xs font-bold cursor-pointer sm:shrink-0"
              >
                Rolar Disfarce c/ Artes
              </button>
            ) : originId === 'jovem_mistico' ? (
              (() => {
                const usedEstrelas = Boolean(
                  isInCampaign && sceneEffects.some((e) => e.id === 'orig-scene-culpa-estrelas-used')
                );
                const fixedLucky = safeData.originMeta?.luckyNumber || 6;
                const extraLucky = safeData.originMeta?.extraLuckyNumbers || [];
                const allLucky = Array.from(new Set([fixedLucky, ...extraLucky])).sort();
                return (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="px-2 py-1 rounded bg-indigo-950/70 border border-indigo-700/60 text-[11px] font-mono font-bold text-indigo-200">
                      Sorte: {allLucky.join(', ')}
                    </span>
                    <button
                      type="button"
                      disabled={usedEstrelas}
                      onClick={() => onTriggerOriginSpecial?.('jovem_mistico')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold sm:shrink-0 ${
                        usedEstrelas
                          ? 'bg-zinc-900 border border-zinc-700 text-zinc-500 cursor-not-allowed'
                          : 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer shadow'
                      }`}
                    >
                      {usedEstrelas
                        ? '✓ Estrelas já consultadas na cena'
                        : 'A Culpa é das Estrelas (-1 PE → Rolar 1d6)'}
                    </button>
                  </div>
                );
              })()
            ) : originId === 'trambiqueiro' ? (
              <button
                type="button"
                disabled={impostorUsedInScene}
                onClick={() => {
                  if (impostorUsedInScene) return;
                  if (
                    onSpendResource &&
                    !onSpendResource(
                      2,
                      isInCampaign
                        ? {
                            id: 'orig-scene-impostor',
                            name: 'Impostor (Poder de Trambiqueiro)',
                            source: '1x/Cena',
                            description: 'Teste de perícia substituído por Enganação nesta cena',
                          }
                        : undefined
                    )
                  ) {
                    return;
                  }
                  const engSk = safeData.skills.find((s) => s.id === 'enganacao');
                  const engDice =
                    effectivePre + bonuses.skillDiceAll + (bonuses.skillDice['enganacao'] || 0);
                  const engMod =
                    (engSk?.trainingDegree || 0) +
                    (engSk?.otherModifier || 0) +
                    bonuses.skillBonusAll +
                    (bonuses.skillBonus['enganacao'] || 0);
                  onRoll('Impostor (Substituído por Enganação — 1x/Cena)', engDice, 20, engMod);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold sm:shrink-0 ${
                  impostorUsedInScene
                    ? 'bg-zinc-900 border border-zinc-700 text-zinc-500 cursor-not-allowed'
                    : 'bg-amber-600 hover:bg-amber-500 text-white cursor-pointer shadow'
                }`}
              >
                {impostorUsedInScene
                  ? '✓ Impostor já usado nesta cena'
                  : 'Usar Impostor (-2 PE → Rolar Enganação, 1x/Cena)'}
              </button>
            ) : originId === 'investigador' && faroPistasUsedInScene ? (
              <span className="px-3 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-500 text-xs font-bold sm:shrink-0">
                ✓ Faro para Pistas já usado nesta cena
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                {originId === 'reporter_investigativo' && (
                  <button
                    type="button"
                    onClick={() => {
                      const invSk = safeData.skills.find((s) => s.id === 'investigacao');
                      const invDice =
                        effectiveInt + bonuses.skillDiceAll + (bonuses.skillDice['investigacao'] || 0);
                      const invMod =
                        (invSk?.trainingDegree || 0) +
                        (invSk?.otherModifier || 0) +
                        bonuses.skillBonusAll +
                        (bonuses.skillBonus['investigacao'] || 0);
                      onRoll('Encontrar a Verdade (Investigação como Diplomacia)', invDice, 20, invMod);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 text-xs font-bold cursor-pointer"
                  >
                    Persuadir c/ Investigação (0 PE)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!armOriginBoost) {
                      if (
                        onCheckResource &&
                        !onCheckResource(originObj?.powerCost || 0, originObj?.powerName)
                      ) {
                        return;
                      }
                    }
                    setArmOriginBoost((prev) => !prev);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer sm:shrink-0 ${
                    armOriginBoost
                      ? 'bg-amber-500 text-zinc-950 border-amber-300 shadow-lg'
                      : 'bg-zinc-900 hover:bg-amber-950 text-amber-300 border-amber-600/60'
                  }`}
                >
                  {armOriginBoost
                    ? `${originObj?.powerName} ARMADO (+5 no próx. teste, -${originObj?.powerCost} PE)`
                    : `Armar ${originObj?.powerName} (+5 no próx. teste, -${originObj?.powerCost} PE)`}
                </button>
              </div>
            )}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <SahSheetInjuriesBanner
        sheetData={safeData}
        injuriesActive={permLesoesActive}
        debilitatingInjuriesActive={debInjuriesActive}
        allowEdit={allowAttrEdit}
        canEditVitals={canEditVitals}
        effectiveVig={effectiveVig}
        vigExtraDice={bonuses.skillDiceAll + (bonuses.skillDice['vig'] || 0)}
        effectiveExpLevel={effectiveLevel}
        onUpdateSheet={(patch) => onChange({ ...safeData, ...patch })}
        onRoll={(label, count, sides, mod, cursePrompt, extraOpts) =>
          onRoll(label, count, sides, mod, cursePrompt, extraOpts)
        }
        onLogActivity={onLogActivity}
      />
      {/* Cabeçalho Biográfico & Progressão de Ordem Paranormal v1.3 */}
      <div className="bg-zinc-900 p-4 rounded-xl border border-zinc-800 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 [&>*]:min-w-0">
          {/* Origem (Fixa após a criação do personagem) */}
          <div>
            <label className="block text-[11px] uppercase tracking-wider text-zinc-500 font-bold mb-1">
              Origem
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-sm font-semibold text-white">{safeData.origin}</p>
              <SourceTagBadge sourceId={originObj?.sourceId} system="ordem-paranormal" />
            </div>
          </div>

          {/* Classe (Fixa após a criação do personagem) */}
          <div>
            <label className="block text-[11px] uppercase tracking-wider text-zinc-500 font-bold mb-1">
              Classe
            </label>
            <p className="text-sm font-semibold text-amber-400 uppercase">
              {safeData.characterClass === 'sobrevivente'
                ? `Sobrevivente (Est. ${safeData.survivorStage || 1}/5)`
                : safeData.characterClass}
              {safeData.recruitedFromSurvivorStage && safeData.characterClass !== 'sobrevivente' && (
                <span className="ml-1.5 text-[10px] font-bold text-zinc-400 normal-case">
                  (Ex-Sobrev. Est. {safeData.recruitedFromSurvivorStage})
                </span>
              )}
            </p>
          </div>

          {/* Trilha (10%+ ou Estágio 2+ no Sobrevivente) */}
          <div>
            <label className="block text-[11px] uppercase tracking-wider text-zinc-500 font-bold mb-1">
              {safeData.characterClass === 'sobrevivente' ? 'Trilha (Estágio 2+)' : 'Trilha (NEX 10%+)'}
            </label>
            <p className="text-sm font-semibold text-amber-300">
              {safeData.characterClass === 'sobrevivente'
                ? getSurvivorTrailDef(safeData.survivorTrail || safeData.trail)?.name ||
                  ((safeData.survivorStage || 1) >= 2 ? 'Não escolhida' : 'Bloqueada (Est. 1)')
                : activeTrailObj
                ? getOrdemTrailDisplayName(activeTrailObj.id, abilities)
                : classProgNex >= 10
                ? 'Não escolhida'
                : separateNexActive
                ? 'Bloqueada (Nível 1)'
                : 'Bloqueada (<10%)'}
            </p>
          </div>

          {/* NEX (%) / Nível de Experiência / Estágio + Botões de Evolução & Recrutamento */}
          <div>
            <label className="block text-[11px] uppercase tracking-wider text-zinc-500 font-bold mb-1">
              {safeData.characterClass === 'sobrevivente'
                ? 'Estágio & Exposição'
                : separateNexActive
                ? 'Nível & Exposição (NEX)'
                : 'Exposição (NEX)'}
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {safeData.characterClass === 'sobrevivente' ? (
                <span className="text-sm font-mono font-black text-white">
                  Est. {safeData.survivorStage || 1} (0%)
                </span>
              ) : patentEvoActive ? (
                <>
                  <span className="px-2 py-1 rounded bg-violet-950/60 border border-violet-500/40 text-xs font-bold text-violet-200">
                    Nív. eq. {curPatentTier.equivalentLevel} • Lim. {curPatentTier.pdLimit} PD
                  </span>
                  {allowAttrEdit ? (
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={safeData.nex}
                      onChange={(e) =>
                        onChange({
                          ...safeData,
                          nex: Math.max(0, Math.min(99, Math.trunc(Number(e.target.value) || 0))),
                        })
                      }
                      aria-label="Exposição Paranormal (NEX %)"
                      className="w-16 bg-zinc-950 border border-purple-700/70 rounded px-2 py-1.5 text-xs text-purple-200 font-mono text-center"
                    />
                  ) : (
                    <span className="text-sm font-mono font-bold text-purple-300">
                      • {safeData.nex}% NEX
                    </span>
                  )}
                  {canEditAttributes && nextPatentTier && onOpenPatentPromotion && (
                    <button
                      type="button"
                      onClick={onOpenPatentPromotion}
                      title="Abrir promoção guiada de patente"
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer shadow whitespace-nowrap ${
                        (safeData.prestigePoints ?? 0) >= nextPatentTier.minPrestige
                          ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950 animate-pulse'
                          : 'bg-zinc-800 hover:bg-zinc-700 text-amber-200 border border-amber-600/40'
                      }`}
                    >
                      <Icon name="trending" size={13} />{' '}
                      {(safeData.prestigePoints ?? 0) >= nextPatentTier.minPrestige
                        ? `Promover → ${nextPatentTier.name}`
                        : 'Promover Patente'}
                    </button>
                  )}
                </>
              ) : separateNexActive ? (
                <>
                  {allowAttrEdit ? (
                    <select
                      value={effectiveLevel}
                      onChange={(e) => onChange({ ...safeData, level: Number(e.target.value) })}
                      aria-label="Nível de Experiência"
                      className="bg-zinc-950 border border-amber-600/70 rounded px-2 py-1.5 text-xs text-amber-200 font-mono font-bold"
                    >
                      {Array.from({ length: 20 }, (_, i) => i + 1).map((lv) => (
                        <option key={lv} value={lv}>
                          Nív. {lv}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-base font-mono font-black text-amber-300">
                      Nív. {effectiveLevel}
                    </span>
                  )}
                  {allowAttrEdit ? (
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={safeData.nex}
                      onChange={(e) =>
                        onChange({
                          ...safeData,
                          nex: Math.max(0, Math.min(99, Math.trunc(Number(e.target.value) || 0))),
                        })
                      }
                      aria-label="Exposição Paranormal (NEX %)"
                      className="w-16 bg-zinc-950 border border-purple-700/70 rounded px-2 py-1.5 text-xs text-purple-200 font-mono text-center"
                    />
                  ) : (
                    <span className="text-sm font-mono font-bold text-purple-300">
                      • {safeData.nex}% NEX
                    </span>
                  )}
                </>
              ) : allowAttrEdit ? (
                <select
                  value={safeData.nex}
                  onChange={(e) => onChange({ ...safeData, nex: Number(e.target.value) })}
                  className="bg-zinc-950 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white font-mono"
                >
                  {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 99].map(
                    (n) => (
                      <option key={n} value={n}>
                        NEX {n}%
                      </option>
                    )
                  )}
                </select>
              ) : (
                <span className="text-base font-mono font-black text-white">
                  {safeData.nex}%
                </span>
              )}

              {progressionGrantInfo && !patentEvoActive && (
                <span
                  title="O Mestre liberou sua evolução: use o assistente para subir"
                  className="px-2 py-1 rounded bg-amber-950/60 border border-amber-500/40 text-[11px] font-bold text-amber-200 whitespace-nowrap"
                >
                  {progressionGrantInfo.remaining}× · até {progressionGrantInfo.capLabel}
                </span>
              )}

              {safeData.characterClass === 'sobrevivente' ? (
                <>
                  {(canEditAttributes || progressionGrantInfo) &&
                    (safeData.survivorStage || 1) < 5 &&
                    onOpenSurvivorStage && (
                      <button
                        type="button"
                        onClick={onOpenSurvivorStage}
                        title="Subir para o próximo estágio de Sobrevivente"
                        className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-[11px] font-black transition cursor-pointer shadow whitespace-nowrap"
                      >
                        <Icon name="trending" size={14} /> +Estágio
                      </button>
                    )}
                  {canEditAttributes && onOpenSurvivorRecruit && (
                    <button
                      type="button"
                      onClick={onOpenSurvivorRecruit}
                      title="Treinamento Especial: ingressar na Ordo Realitas em NEX 5% (SaH p. 32)"
                      className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg text-[11px] font-black transition cursor-pointer shadow whitespace-nowrap"
                    >
                      <Icon name="award" size={14} /> Recrutar
                    </button>
                  )}
                </>
              ) : (
                <>
                  {(canEditAttributes || progressionGrantInfo) &&
                    !patentEvoActive &&
                    (separateNexActive ? effectiveLevel < 20 : safeData.nex < 99) &&
                    onOpenNexEvolution && (
                      <button
                        type="button"
                        onClick={onOpenNexEvolution}
                        title={
                          separateNexActive
                            ? 'Abrir Assistente Guiado de Evolução de Nível de Experiência'
                            : 'Abrir Assistente Guiado de Evolução de NEX'
                        }
                        className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-[11px] font-black transition cursor-pointer shadow whitespace-nowrap"
                      >
                        <Icon name="trending" size={15} /> {separateNexActive ? 'Evoluir Nível' : 'Evoluir NEX'}
                      </button>
                    )}
                  {canEditAttributes &&
                    safeData.characterClass === 'mundano' &&
                    (!allowedSources ||
                      allowedSources.length === 0 ||
                      allowedSources.includes('sobrevivendo-ao-horror')) &&
                    onConvertMundanoToSurvivor && (
                      <button
                        type="button"
                        onClick={onConvertMundanoToSurvivor}
                        title="Converter ficha Mundano para Sobrevivente (Estágio 1, Sobrevivendo ao Horror)"
                        className="px-2 py-1 bg-zinc-800 hover:bg-amber-700 text-amber-200 hover:text-white border border-amber-700/60 rounded-lg text-[10px] font-bold transition cursor-pointer whitespace-nowrap"
                      >
                        → Sobrevivente
                      </button>
                    )}
                </>
              )}
            </div>
            {!isInCampaign && allowAttrEdit && safeData.characterClass !== 'sobrevivente' && (
              <label className="mt-1.5 flex items-center gap-1.5 text-[10px] text-zinc-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(safeData.useSeparateNexAndLevel)}
                  onChange={(e) =>
                    onChange({
                      ...safeData,
                      useSeparateNexAndLevel: e.target.checked,
                      level: e.target.checked
                        ? safeData.level ?? nexToExperienceLevel(safeData.nex)
                        : safeData.level,
                    })
                  }
                  className="accent-amber-500"
                />
                NEX & Nível separados (SaH)
              </label>
            )}
            {separateNexActive && safeData.characterClass !== 'mundano' && (
              <SahNexExperiencePanel
                sheet={safeData}
                abilities={abilities}
                compendiumEntries={compendiumEntries}
                allowedSources={allowedSources}
                canEditAttributes={canEditAttributes}
                canEditAbilities={canEditAbilities}
                onUpdateSheet={onChange}
                onUpdateAbilities={onUpdateAbilities}
                onUpdateSceneEffects={onUpdateSceneEffects}
                onTranscendAtMilestone={onTranscendAtMilestone}
                onFeedback={onFeedback}
              />
            )}
          </div>

          {/* Patente, Prestígio & Limite de Crédito — no modo edição ocupa a linha inteira no celular */}
          <div className={allowAttrEdit ? 'col-span-2 md:col-span-1' : ''}>
            <label className="block text-[11px] uppercase tracking-wider text-zinc-500 font-bold mb-1">
              Patente & Crédito
            </label>
            {allowAttrEdit ? (
              <div className="flex gap-1">
                <select
                  value={safeData.patent}
                  onChange={(e) => onChange({ ...safeData, patent: e.target.value })}
                  className="flex-1 min-w-0 bg-zinc-950 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white"
                >
                  {(patentEvoActive ? SAH_PATENT_EVOLUTION_TIERS : ORDEM_PATENTS).map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                  {!patentEvoActive && <option value="Mundano">Mundano</option>}
                </select>
                <input
                  type="number"
                  value={safeData.prestigePoints ?? 0}
                  onChange={(e) => {
                    const pp = Math.max(0, Number(e.target.value));
                    if (patentEvoActive) {
                      onChange({ ...safeData, prestigePoints: pp });
                      return;
                    }
                    const autoPatent =
                      [...ORDEM_PATENTS].reverse().find((p) => pp >= p.minPrestige)?.name ||
                      safeData.patent;
                    onChange({ ...safeData, prestigePoints: pp, patent: autoPatent });
                  }}
                  title="Pontos de Prestígio (PP)"
                  aria-label="Pontos de prestígio"
                  className="w-16 shrink-0 bg-zinc-950 border border-zinc-700 rounded px-1.5 py-1 text-xs font-mono text-center text-amber-300"
                />
              </div>
            ) : (
              <div>
                <p className="text-sm font-semibold text-white">
                  {safeData.patent}{' '}
                  <span className="text-xs font-mono text-zinc-400">
                    ({safeData.prestigePoints ?? 0} PP)
                  </span>
                </p>
                <span className="inline-block text-[10px] font-mono text-emerald-400">
                  <Icon name="coins" /> Crédito: <strong>{effectiveCredit}</strong>
                  {patentEvoActive && ` • Recup. Interlúdio: ${curPatentTier.recoveryBase}`}
                </span>
                {!isInCampaign &&
                  allowAttrEdit &&
                  safeData.characterClass !== 'sobrevivente' &&
                  safeData.characterClass !== 'mundano' && (
                    <label className="mt-1 flex items-center gap-1.5 text-[10px] text-violet-300 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(safeData.usePatentEvolution)}
                        onChange={(e) => {
                          const on = e.target.checked;
                          onChange({
                            ...safeData,
                            usePatentEvolution: on,
                            patent:
                              on && (!safeData.patent || safeData.patent === 'Mundano')
                                ? 'Recruta'
                                : safeData.patent,
                          });
                        }}
                        className="accent-violet-500"
                      />
                      Evolução por Patentes (SaH)
                    </label>
                  )}
              </div>
            )}
          </div>

          {/* Afinidade Elemental (50%+) */}
          <div>
            <label className="block text-[11px] uppercase tracking-wider text-zinc-500 font-bold mb-1">
              Afinidade (50%+)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {safeData.affinity ? (
                <ElementBadge element={safeData.affinity} size="md" />
              ) : (
                <span className="text-xs text-zinc-500 font-semibold">
                  {safeData.nex >= 50 ? 'Não escolhida' : 'Bloqueada (<50%)'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Barra de Indicadores Automáticos de Mesa (Defesa, Limite de PE, DT de Rituais, Deslocamento) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-zinc-800/80">
          <div className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 flex items-center justify-between">
            <div>
              <span className="block text-[10px] uppercase font-bold text-zinc-400">
                <Icon name="shield" /> Defesa Total
              </span>
              <span className="text-[10px] text-zinc-500">
                10 + AGI ({effectiveAgi}) {bonuses.defense ? `+ ${bonuses.defense}` : ''}
                {inquebravelDefenseBonus ? ' + 5 (Inquebrável)' : ''}
                {isOverloaded ? ' - 5 (Carga)' : ''}
              </span>
            </div>
            <span
              className={`text-xl font-black font-mono ${
                isOverloaded ? 'text-red-400' : 'text-amber-400'
              }`}
            >
              {totalDefense}
            </span>
          </div>

          <div
            className={`bg-zinc-950 border rounded-lg px-3 py-2 flex items-center justify-between ${
              hasActiveInitiativeOrder && isMyTurnInCombat
                ? 'border-amber-500 ring-1 ring-amber-500/40'
                : 'border-zinc-800'
            }`}
          >
            <div>
              <span className="block text-[10px] uppercase font-bold text-amber-400">
                <Icon name="zap" /> {pdActive ? 'Limite de PD / Turno' : 'Limite de PE / Turno'}
                {hasActiveInitiativeOrder && isMyTurnInCombat ? ` • SEU TURNO (Rod. ${currentRoundNumber})` : ''}
              </span>
              <span className="text-[10px] text-zinc-500">
                {hasActiveInitiativeOrder
                  ? `Gasto neste turno: ${peSpentThisTurn} / ${peLimitPerTurn} ${pdActive ? 'PD' : 'PE'}`
                  : ritualPeLimit > peLimitPerTurn
                  ? `Rituais: ${ritualPeLimit} ${pdActive ? 'PD' : 'PE'} (Presença Poderosa)`
                  : `Máx. de ${pdActive ? 'PD' : 'PE'} gasto por rodada`}
              </span>
            </div>
            <span className="text-xl font-black font-mono text-amber-300">
              {ritualPeLimit > peLimitPerTurn
                ? `${peLimitPerTurn}/${ritualPeLimit} ${pdActive ? 'PD' : 'PE'}`
                : `${peLimitPerTurn} ${pdActive ? 'PD' : 'PE'}`}
            </span>
          </div>

          <div className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 flex items-center justify-between">
            <div>
              <span className="block text-[10px] uppercase font-bold text-purple-400">
                <Icon name="sigil" /> DT de Rituais / Poderes
              </span>
              <span className="text-[10px] text-zinc-500">
                10 + Limite Base + PRE ({effectivePre})
                {bonuses.ritualDtBonus > 0 ? ` + ${bonuses.ritualDtBonus} (Potência)` : ''}
              </span>
            </div>
            <span className="text-xl font-black font-mono text-purple-300">
              DT {ritualDT}
            </span>
          </div>

          <div className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 flex items-center justify-between">
            <div>
              <span className="block text-[10px] uppercase font-bold text-emerald-400">
                <Icon name="footprints" /> Deslocamento
              </span>
              <span className="text-[10px] text-zinc-500">
                {isOverloaded
                  ? 'Reduzido (-3m sobrecarga)'
                  : isTrabalhadorRural
                  ? 'Ignora Terreno Difícil'
                  : 'Padrão da cena'}
              </span>
            </div>
            <span
              className={`text-xl font-black font-mono ${
                isOverloaded ? 'text-red-400' : 'text-emerald-300'
              }`}
            >
              {effectiveDisplacement}m
              {playingWithoutMapActive && (
                <span className="block text-[10px] font-bold text-cyan-300 text-right">
                  ({meterToZoneLabel(effectiveDisplacement, '7zones')})
                </span>
              )}
            </span>
          </div>
        </div>

        {(narrativeCombatActive || playingWithoutMapActive) && (
          <NarrativeAndZonelessBar
            narrativeCombatActive={narrativeCombatActive}
            playingWithoutMapActive={playingWithoutMapActive}
            complexity={
              (safeData.narrativeActionComplexity as NarrativeActionComplexity) || 'simple'
            }
            onChangeComplexity={(next) =>
              onChange({ ...safeData, narrativeActionComplexity: next })
            }
          />
        )}

        {ageRuleActive && ((safeData.ageBracket && safeData.ageBracket !== 'jovem') ||
          (safeData.ageDisadvantages && safeData.ageDisadvantages.length > 0)) && (
          <div className="rounded-xl border border-amber-800/50 bg-amber-950/15 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-amber-300">
                Idade Variada:{' '}
                {ORDEM_AGE_BRACKETS.find((b) => b.id === safeData.ageBracket)?.label ||
                  safeData.ageBracket}
              </span>
              {(safeData.ageDisadvantages || []).map((disId) => {
                const disDef = ORDEM_AGE_DISADVANTAGES.find((d) => d.id === disId);
                return (
                  <span
                    key={disId}
                    title={disDef?.effectSummary}
                    className="px-2 py-0.5 rounded bg-rose-950/60 border border-rose-700/50 text-rose-200 text-[10px] font-semibold"
                  >
                    {disDef?.name || disId}
                  </span>
                );
              })}
            </div>
            {(safeData.ageDisadvantages || []).includes('tosse') && (
              <button
                type="button"
                onClick={() => onRoll('Tosse (Peso da Idade — 1 gera acesso)', 1, 6, 0)}
                className="px-2.5 py-1 rounded bg-rose-800/70 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
              >
                Tosse: Rolar 1d6
              </button>
            )}
            {onAgeBodyDamage &&
              ['gota', 'pulmao_ruim']
                .filter((id) => (safeData.ageDisadvantages || []).includes(id))
                .map((id) => {
                  const nm = ORDEM_AGE_DISADVANTAGES.find((d) => d.id === id)?.name || id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onAgeBodyDamage(nm)}
                      title="Rola 1d6 e desconta dos PV"
                      className="px-2.5 py-1 rounded bg-rose-800/70 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      {nm}: sofrer 1d6 PV
                    </button>
                  );
                })}
          </div>
        )}

        {/* Painel Visual de Ações Especiais de Defesa (Reação • 1x/Rodada, Cap. 4 p. 88) */}
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] uppercase font-black tracking-wider text-sky-400">
              <Icon name="shield" /> Ações Especiais de Defesa (Reação • 1x/Rodada)
            </span>
            <span className="text-[10px] text-zinc-500">
              Valores calculados automaticamente
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Esquivar */}
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 flex flex-col gap-1.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold text-white block"><Icon name="footprints" /> Se Esquivar</span>
                  <span className="text-[10px] text-zinc-400">
                    Defesa ({totalDefense}) + Reflexos ({reflexosInfo.total >= 0 ? `+${reflexosInfo.total}` : reflexosInfo.total})
                    {dodgeBonus > 0 ? ` + ${dodgeBonus} (Bastão Policial)` : ''}
                  </span>
                </div>
                <span className="text-lg font-black font-mono text-sky-300">
                  Def {esquivaTotal}
                </span>
              </div>

              {hasCampoProtetor && (
                <span className="text-[11px] font-bold text-cyan-200 bg-cyan-950/50 border border-cyan-800/60 rounded px-2 py-0.5">
                  <Icon name="zap" /> Com Campo Protetor (-1 PE): Def {esquivaCampoProtetor}
                </span>
              )}

              {hasCampoProtetorAffinity && (
                <span className="text-[10px] font-bold text-cyan-300 bg-cyan-950/50 border border-cyan-800/60 rounded px-2 py-0.5">
                  <Icon name="zap" /> Afinidade: +5 Reflexos & Evasão
                </span>
              )}

              {!reflexosInfo.trained && (
                <span className="text-[10px] text-amber-300/90 font-semibold">
                  <Icon name="warning" /> Requer treinamento em Reflexos (p. 88)
                </span>
              )}
            </div>

            {/* Bloquear */}
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 flex flex-col gap-1.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold text-white block"><Icon name="shield" /> Se Bloquear</span>
                  <span className="text-[10px] text-zinc-400">
                    Fortitude ({fortitudeInfo.total})
                    {cascaGrossaRd > 0 ? ` + ${cascaGrossaRd} VIG (Casca Grossa)` : ''}
                    {blockRdBonus > 0
                      ? ` + ${blockRdBonus} (${
                          blockRdBonus === 2
                            ? 'Braçadeira'
                            : blockRdBonus === 20
                            ? 'Faca Tática'
                            : 'Braçadeira + Faca Tática'
                        })`
                      : ''}
                    {passivePhysicalRd > 0 ? ` + ${passivePhysicalRd} RD passiva` : ''}
                  </span>
                </div>
                <span className="text-lg font-black font-mono text-amber-300">
                  RD {passivePhysicalRd > 0 ? blockTotalRd : blockBaseRd}
                </span>
              </div>

              {otherSpecificRds.length > 0 && (
                <span className="text-[10px] text-cyan-300">
                  + Outras RDs:{' '}
                  {otherSpecificRds.map((rd) => `${rd.type} ${rd.value}`).join(', ')}
                </span>
              )}

              {!fortitudeInfo.trained && (
                <span className="text-[10px] text-amber-300/90 font-semibold">
                  <Icon name="warning" /> Requer treinamento em Fortitude (p. 88)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Resistências a Dano (RD), Proficiências & Alerta de O Preço da Maldição */}
        <div className="flex flex-col gap-2 pt-1">
          {/* Painel de Proficiências (Armas e Proteções, p. 54 e p. 62) */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] uppercase font-black tracking-wider text-amber-400 mr-1">
                  <Icon name="award" /> Proficiências:
                </span>
                {bonuses.effectiveProficiencies.map((prof) => {
                  const isManualEditable = allowAttrEdit || allowSkillEdit;
                  return (
                    <span
                      key={prof}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-zinc-900 text-zinc-200 border border-zinc-700"
                    >
                      <span>{prof}</span>
                      {isManualEditable &&
                        Array.isArray(safeData.proficiencies) &&
                        safeData.proficiencies.some(
                          (p) => p.trim().toLowerCase() === prof.trim().toLowerCase()
                        ) && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextList = bonuses.effectiveProficiencies.filter(
                                (p) => p.trim().toLowerCase() !== prof.trim().toLowerCase()
                              );
                              onChange({ ...safeData, proficiencies: nextList });
                            }}
                            className="text-zinc-500 hover:text-red-400 text-[10px] font-bold cursor-pointer ml-0.5"
                            title="Remover proficiência"
                          >
                            ✕
                          </button>
                        )}
                    </span>
                  );
                })}
              </div>
              {!(allowAttrEdit || allowSkillEdit) && (
                <span className="text-[10px] text-zinc-500">
                  Armas/proteções sem proficiência sofrem -2d20
                </span>
              )}
            </div>

            {(allowAttrEdit || allowSkillEdit) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-zinc-800/80">
                <span className="text-[10px] font-bold text-zinc-400 mr-1">
                  Alternar:
                </span>
                {ORDEM_PROFICIENCY_OPTIONS.map((opt) => {
                  const hasProf = bonuses.effectiveProficiencies.some(
                    (p) =>
                      p.trim().toLowerCase() === opt.label.toLowerCase() ||
                      (opt.id === 'protecoes_pesadas' &&
                        (p.toLowerCase().includes('proteções pesadas') ||
                          p.toLowerCase().includes('protecoes pesadas')))
                  );
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        const baseList =
                          Array.isArray(safeData.proficiencies) && safeData.proficiencies.length > 0
                            ? [...safeData.proficiencies]
                            : [...bonuses.effectiveProficiencies];
                        const matchFn = (p: string) =>
                          p.trim().toLowerCase() === opt.label.toLowerCase() ||
                          (opt.id === 'protecoes_pesadas' &&
                            (p.toLowerCase().includes('proteções pesadas') ||
                              p.toLowerCase().includes('protecoes pesadas')));
                        const nextList = hasProf
                          ? baseList.filter((p) => !matchFn(p))
                          : [...baseList, opt.label];
                        onChange({ ...safeData, proficiencies: nextList });
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border transition cursor-pointer ${
                        hasProf
                          ? 'bg-emerald-950/70 text-emerald-300 border-emerald-700'
                          : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:border-zinc-600'
                      }`}
                    >
                      {hasProf ? '✓ ' : '+ '}
                      {opt.label}
                    </button>
                  );
                })}
                <div className="flex items-center gap-1 ml-auto">
                  <input
                    type="text"
                    value={customProfInput}
                    onChange={(e) => setCustomProfInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && customProfInput.trim()) {
                        e.preventDefault();
                        const baseList =
                          Array.isArray(safeData.proficiencies) && safeData.proficiencies.length > 0
                            ? [...safeData.proficiencies]
                            : [...bonuses.effectiveProficiencies];
                        onChange({
                          ...safeData,
                          proficiencies: [...baseList, customProfInput.trim()],
                        });
                        setCustomProfInput('');
                      }
                    }}
                    placeholder="Proficiência extra (ex.: Katana)..."
                    className="bg-zinc-900 border border-zinc-700 rounded px-2 py-0.5 text-[10px] text-white w-40"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!customProfInput.trim()) return;
                      const baseList =
                        Array.isArray(safeData.proficiencies) && safeData.proficiencies.length > 0
                          ? [...safeData.proficiencies]
                          : [...bonuses.effectiveProficiencies];
                      onChange({
                        ...safeData,
                        proficiencies: [...baseList, customProfInput.trim()],
                      });
                      setCustomProfInput('');
                    }}
                    className="px-2 py-0.5 bg-amber-700 hover:bg-amber-600 text-white rounded text-[10px] font-bold cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
              </div>
            )}
          </div>

          {bonuses.hasProtectionProficiencyPenalty && (
            <div className="bg-red-950/55 border border-red-600/80 rounded-lg px-3 py-2 text-[11px] text-red-200 font-semibold">
              <Icon name="warning" /> <strong>Penalidade por Não Proficiência em Proteção (p. 62):</strong> Você está equipando{' '}
              <strong>
                {bonuses.nonProficientProtections.map((np) => np.itemName).join(', ')}
              </strong>{' '}
              sem proficiência — sofrendo automaticamente <strong>-2d20</strong> em todos os testes baseados em <strong>Força e Agilidade</strong>!
            </div>
          )}

          {bonuses.damageResistances.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2">
              <span className="text-[10px] uppercase font-black tracking-wider text-cyan-400 mr-1">
                <Icon name="shield" /> Resistências a Dano (RD):
              </span>
              {bonuses.damageResistances.map((rd) => (
                <span
                  key={rd.type}
                  title={rd.source}
                  className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-cyan-950/70 text-cyan-200 border border-cyan-700/60"
                >
                  {rd.type} {rd.value}
                </span>
              ))}
            </div>
          )}

          {bonuses.vestimentaLimitExceeded && (
            <div className="bg-amber-950/50 border border-amber-600/70 rounded-lg px-3 py-1.5 text-[11px] text-amber-200 font-semibold">
              <strong>Limite de Vestimentas (p. 63):</strong> Você tem mais de {bonuses.maxVestimentas} vestimentas equipadas. Apenas as {bonuses.maxVestimentas} primeiras concedem bônus simultaneamente.
            </div>
          )}

          {bonuses.wornLimitExceeded && bonuses.maxWornItems !== null && (
            <div className="bg-red-950/50 border border-red-600/70 rounded-lg px-3 py-1.5 text-[11px] text-red-200 font-semibold">
              <strong>Limite de {bonuses.maxWornItems} Itens Vestidos (SaH, p. 43):</strong> Você tem {bonuses.equippedWornCount} itens vestidos com benefício equipados. Do 5º em diante, os bônus mecânicos ficam bloqueados até que remova outro.
            </div>
          )}

          {bonuses.totalCursesCarried > 0 && (
            <div className="bg-purple-950/40 border border-purple-700/70 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-purple-200">
                <span className="font-black uppercase tracking-wider text-purple-300">
                  <Icon name="conhecimento" /> O Preço da Maldição ({bonuses.totalCursesCarried}):
                </span>
                {(['int', 'agi', 'pre', 'for'] as const).map((ak) => {
                  const info = bonuses.cursePriceByAttr[ak];
                  if (!info) return null;
                  const attrLabel = ak === 'for' ? 'FOR/VIG' : ak.toUpperCase();
                  return (
                    <span
                      key={ak}
                      className="inline-flex items-center gap-1 bg-zinc-950 border border-purple-700/60 rounded px-2 py-0.5 text-[10px] font-mono font-bold"
                    >
                      <span className="text-purple-300">
                        {info.element} ({info.curseCount}): falha em {attrLabel} → -{info.sanLoss} SAN
                      </span>
                      {onLoseSanity && (
                        <button
                          type="button"
                          onClick={() =>
                            onLoseSanity(
                              info.sanLoss,
                              `O Preço da Maldição (${info.element} • falha em ${attrLabel})`
                            )
                          }
                          className="ml-1 px-1.5 py-0.5 rounded bg-red-950 hover:bg-red-700 text-red-200 border border-red-700 text-[9px] font-extrabold cursor-pointer"
                          title={`Descontar -${info.sanLoss} SAN agora`}
                        >
                          -{info.sanLoss} SAN
                        </button>
                      )}
                    </span>
                  );
                })}
                {bonuses.hasFearCurse && (
                  <span className="bg-zinc-950 border border-zinc-700 rounded px-2 py-0.5 text-[10px] font-mono text-zinc-300">
                    Medo: preço definido pelo Mestre
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Indicadores Passivos Especiais (Origem / Tropa de Choque / Especialista / Ocultista / Paranormal) */}
        {(isTeoricoConspiracao ||
          hasCascaGrossa ||
          hasCaiDentro ||
          hasInquebravel ||
          hasPeritoExplosivos ||
          hasAssassinar ||
          hasInabalavel ||
          hasMochileiro ||
          (hasApegoAngustiadoSheet && isDyingNow) ||
          resistirPowers.length > 0 ||
          Boolean(sangueFerventeAb) ||
          Boolean(sangueVivoAb)) && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {isTeoricoConspiracao && (
              <span className="px-2.5 py-1 rounded-lg bg-cyan-950/70 border border-cyan-700/70 text-cyan-200 text-xs font-bold">
                <Icon name="brain" /> Eu Já Sabia (Teórico da Conspiração): Resistência a Dano Mental = {mentalResistance} (Intelecto)
              </span>
            )}
            {hasInabalavel && (
              <span className="px-2.5 py-1 rounded-lg bg-purple-950/70 border border-purple-700/70 text-purple-200 text-xs font-bold">
                <Icon name="shield" /> Inabalável: RD Mental 10 & Paranormal 10 (Vontade metade = 0 dano)
              </span>
            )}
            {resistirPowers.map((rp) => {
              const isAff =
                Boolean(rp.hasAffinityUpgrade) ||
                rp.name.toLowerCase().includes('afinidade');
              const elLabel =
                rp.name.replace(/^Resistir a\s+/i, '').replace(/\s*\(.*\)$/g, '').trim() ||
                rp.element ||
                'Elemento';
              return (
                <ElementBadge key={rp.id} element={elLabel} size="md" showIcon={false}>
                  <Icon name="shield" size={13} /> RD {elLabel}: {isAff ? '20 (Afinidade)' : '10'}
                </ElementBadge>
              );
            })}
            {sangueFerventeAb && (() => {
              const isAff =
                Boolean(sangueFerventeAb.hasAffinityUpgrade) ||
                sangueFerventeAb.name.toLowerCase().includes('afinidade');
              const bonusVal = isAff ? 2 : 1;
              const currentAttr = safeData.sangueFerventeAttr === 'agi' ? 'agi' : 'for';
              return (
                <div
                  className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 ${
                    isMachucado
                      ? 'bg-red-950/80 border-red-500 text-red-200 animate-pulse'
                      : 'bg-zinc-950 border-red-900/60 text-zinc-400'
                  }`}
                >
                  <span>
                    <Icon name="sangue" /> Sangue Fervente ({isMachucado ? `ATIVO: +${bonusVal}` : `quando Machucado: +${bonusVal}`}):
                  </span>
                  <button
                    type="button"
                    onClick={() => onChange({ ...safeData, sangueFerventeAttr: 'for' })}
                    className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer border ${
                      currentAttr === 'for'
                        ? 'bg-red-700 text-white border-red-400'
                        : 'bg-zinc-900 text-zinc-400 border-zinc-700'
                    }`}
                  >
                    FOR
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ ...safeData, sangueFerventeAttr: 'agi' })}
                    className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer border ${
                      currentAttr === 'agi'
                        ? 'bg-red-700 text-white border-red-400'
                        : 'bg-zinc-900 text-zinc-400 border-zinc-700'
                    }`}
                  >
                    AGI
                  </button>
                </div>
              );
            })()}
            {sangueVivoAb && isMachucado && onHealPv && (() => {
              const isAff =
                Boolean(sangueVivoAb.hasAffinityUpgrade) ||
                sangueVivoAb.name.toLowerCase().includes('afinidade');
              const healVal = isAff ? 5 : 2;
              return (
                <button
                  type="button"
                  onClick={() => onHealPv(healVal, 'Sangue Vivo (Cura Acelerada)')}
                  className="px-2.5 py-1 rounded-lg bg-red-950/80 hover:bg-red-700 border border-red-500 text-red-100 text-xs font-extrabold transition cursor-pointer shadow"
                  title="Cura Acelerada até a metade dos PV máximos enquanto Machucado"
                >
                  <Icon name="sangue" /> Cura Acelerada Sangue Vivo (+{healVal} PV)
                </button>
              );
            })()}
            {hasCascaGrossa && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-950/70 border border-amber-700/70 text-amber-200 text-xs font-bold">
                <Icon name="shield" /> Casca Grossa: Soma +{effectiveVig} (VIG) na RD ao Bloquear
              </span>
            )}
            {hasCaiDentro && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-950/70 border border-amber-700/70 text-amber-200 text-xs font-bold">
                <Icon name="shield" /> DT Cai Dentro (Vontade): {10 + peLimitPerTurn + effectiveVig}
              </span>
            )}
            {hasPeritoExplosivos && (
              <span className="px-2.5 py-1 rounded-lg bg-orange-950/70 border border-orange-700/70 text-orange-200 text-xs font-bold">
                <Icon name="bomb" /> DT Explosivos (Perito em Explosivos): {10 + peLimitPerTurn + effectiveAgi + effectiveInt} (Exclui até {Math.max(0, effectiveInt)} alvo(s))
              </span>
            )}
            {hasAssassinar && (
              <span className="px-2.5 py-1 rounded-lg bg-red-950/70 border border-red-700/70 text-red-200 text-xs font-bold">
                <Icon name="sword" /> DT Assassinar (Fortitude): {10 + peLimitPerTurn + effectiveAgi}
              </span>
            )}
            {hasInquebravel && isMachucado && (
              <span className="px-2.5 py-1 rounded-lg bg-red-950/80 border border-red-600/80 text-red-200 text-xs font-bold animate-pulse">
                <Icon name="sangue" /> Inquebrável Ativo (Machucado): +5 na Defesa e RD 5 (Não fica indefeso se Morrendo)
              </span>
            )}
            {hasApegoAngustiadoSheet && isDyingNow && (
              <span className="px-2.5 py-1 rounded-lg bg-red-950/80 border border-red-600/80 text-red-200 text-xs font-bold animate-pulse">
                <Icon name="heart-pulse" /> Apego Angustiado: Consciente morrendo (-2 SAN/turno)
              </span>
            )}
            {hasMochileiro && (
              <span className="px-2.5 py-1 rounded-lg bg-emerald-950/70 border border-emerald-700/70 text-emerald-200 text-xs font-bold">
                <Icon name="backpack" /> Mochileiro: +5 carga • até 3 vestimentas
              </span>
            )}
          </div>
        )}
      </div>

      {/* Pentágono de Atributos com Bônus Ativos e Regra de 0 Dados (2d20 menor) */}
      <div className="bg-zinc-900 p-5 rounded-xl border border-zinc-800">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-base font-semibold text-zinc-100">
            Pentágono de Atributos
          </h3>
          <span className="text-xs text-zinc-500">
            {allowAttrEdit
              ? 'Modo Edição: altere os valores base'
              : 'Modo Jogo: clique para rolar d20 (0 ou menos rola 2 + |total| dados e pega o menor)'}
          </span>
        </div>

        {(interludePhysical > 0 || interludeMental > 0 || allowAttrEdit) && (
          <div className="mb-4 p-3 rounded-xl bg-indigo-950/30 border border-indigo-700/50 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-300">
              <Icon name="moon" /> Dados Bônus de Interlúdio (Em Estoque)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={interludePhysical <= 0}
                  onClick={() => setArmInterludePhysical((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                    interludePhysical <= 0
                      ? 'bg-zinc-900 text-zinc-500 border-zinc-800 cursor-not-allowed'
                      : armInterludePhysical
                      ? 'bg-emerald-600 text-white border-emerald-400 cursor-pointer shadow'
                      : 'bg-zinc-950 hover:bg-zinc-800 text-emerald-300 border-emerald-700/70 cursor-pointer'
                  }`}
                >
                  <Icon name="dumbbell" /> Exercitar-se ({interludePhysical}): +1d20 FOR/AGI/VIG
                  {armInterludePhysical ? ' ✓ ARMADO' : ''}
                </button>
                {allowAttrEdit && (
                  <>
                    <button
                      type="button"
                      onClick={() => adjustInterludeDice('physical', -1)}
                      className="px-1.5 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-zinc-300 cursor-pointer"
                    >
                      -
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustInterludeDice('physical', 1)}
                      className="px-1.5 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-zinc-300 cursor-pointer"
                    >
                      +
                    </button>
                  </>
                )}
              </div>

              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={interludeMental <= 0}
                  onClick={() => setArmInterludeMental((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                    interludeMental <= 0
                      ? 'bg-zinc-900 text-zinc-500 border-zinc-800 cursor-not-allowed'
                      : armInterludeMental
                      ? 'bg-purple-600 text-white border-purple-400 cursor-pointer shadow'
                      : 'bg-zinc-950 hover:bg-zinc-800 text-purple-300 border-purple-700/70 cursor-pointer'
                  }`}
                >
                  <Icon name="library" /> Ler ({interludeMental}):{' '}
                  {`+${hasOriginPower('nerd_entusiasta') ? 2 : 1}d${lerDieSides} ${hasLeitorContumaz ? 'qualquer perícia (Leitor Contumaz)' : 'INT/PRE'}${hasOriginPower('nerd_entusiasta') ? ' (O Inteligentão)' : ''}${hasAbsorver ? ' (Absorver Conhecimento)' : ''}`}
                  {armInterludeMental ? ' ✓ ARMADO' : ''}
                </button>
                {hasLeitorContumaz && armInterludeMental && (
                  <button
                    type="button"
                    onClick={() => setArmLeitorExtra((v) => !v)}
                    title="Leitor Contumaz: aumenta o bônus de Ler em +1 dado"
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      armLeitorExtra
                        ? 'bg-purple-600 text-white border-purple-400 shadow'
                        : 'bg-zinc-950 hover:bg-zinc-800 text-purple-300 border-purple-700/70'
                    }`}
                  >
                    +1d{lerDieSides} (-2 PE){armLeitorExtra ? ' ✓' : ''}
                  </button>
                )}
                {allowAttrEdit && (
                  <>
                    <button
                      type="button"
                      onClick={() => adjustInterludeDice('mental', -1)}
                      className="px-1.5 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-zinc-300 cursor-pointer"
                    >
                      -
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustInterludeDice('mental', 1)}
                      className="px-1.5 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-zinc-300 cursor-pointer"
                    >
                      +
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {(Object.keys(ATTRIBUTE_LABELS) as Array<keyof OrdemAttributes>).map((attrKey) => {
            const baseVal = safeData.attributes[attrKey];
            const modVal = bonuses.attributes[attrKey] || 0;
            const effectiveVal = baseVal + modVal;
            const extraDice = bonuses.skillDiceAll + (bonuses.skillDice[attrKey] || 0);
            const isInterludePhysAttr =
              armInterludePhysical &&
              interludePhysical > 0 &&
              ['for', 'agi', 'vig'].includes(attrKey);
            const isInterludeMentAttr =
              armInterludeMental &&
              interludeMental > 0 &&
              ['int', 'pre'].includes(attrKey);
            const lerDiceBonusCount = hasOriginPower('nerd_entusiasta') ? 2 : 1;
            const rawTotalDice =
              effectiveVal + extraDice + (isInterludePhysAttr ? 1 : 0);

            return (
              <div
                key={attrKey}
                onClick={() => {
                  if (!allowAttrEdit) {
                    let attrMod = 0;
                    let labelSuffix = '';
                    let extraDiceForAttr: Array<{ count: number; sides: number; label: string }> | undefined;
                    // Acadêmico — Saber é Poder (+5 em testes usando Intelecto por 2 PE)
                    if (armedOriginId === 'academico' && attrKey === 'int') {
                      if (onSpendResource && !onSpendResource(2)) return;
                      attrMod += 5;
                      labelSuffix += ' [Saber é Poder +5]';
                      setArmedOriginId(null);
                    }
                    if (isInterludePhysAttr) {
                      labelSuffix += ' [Exercitar-se +1d20]';
                      adjustInterludeDice('physical', -1);
                      setArmInterludePhysical(false);
                    } else if (isInterludeMentAttr) {
                      const leitorExtra =
                        hasLeitorContumaz && armLeitorExtra && (!onSpendResource || onSpendResource(2)) ? 1 : 0;
                      if (armLeitorExtra) setArmLeitorExtra(false);
                      const lerCount = lerDiceBonusCount + leitorExtra;
                      labelSuffix += ` [Ler +${lerCount}d${lerDieSides}${leitorExtra ? ' (Leitor Contumaz -2 PE)' : ''}]`;
                      extraDiceForAttr = [
                        {
                          count: lerCount,
                          sides: lerDieSides,
                          label:
                            hasOriginPower('nerd_entusiasta')
                              ? 'Ler (O Inteligentão)'
                              : 'Ler (Interlúdio)',
                        },
                      ];
                      adjustInterludeDice('mental', -1);
                      setArmInterludeMental(false);
                    }
                    onRoll(
                      `Teste de ${ATTRIBUTE_LABELS[attrKey]}${labelSuffix}`,
                      rawTotalDice,
                      20,
                      attrMod,
                      buildCursePricePromptForAttr(attrKey),
                      extraDiceForAttr ? { extraDice: extraDiceForAttr } : undefined
                    );
                  }
                }}
                className={`bg-zinc-950 border border-zinc-800 rounded-xl p-4 flex flex-col items-center justify-center gap-1 transition ${
                  !allowAttrEdit ? 'hover:border-amber-500 cursor-pointer group' : ''
                }`}
              >
                <span className="text-[11px] font-bold uppercase tracking-widest text-zinc-400 group-hover:text-amber-400">
                  {attrKey.toUpperCase()}
                </span>
                <span className="text-xs text-zinc-500">{ATTRIBUTE_LABELS[attrKey]}</span>

                {allowAttrEdit ? (
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={baseVal}
                    onChange={(e) => handleAttributeChange(attrKey, Number(e.target.value))}
                    className="w-16 text-center bg-zinc-900 border border-zinc-700 rounded-lg py-1 mt-1 text-xl font-bold font-mono text-white"
                  />
                ) : (
                  <>
                    <div className="flex items-baseline gap-1 mt-1">
                      <span className="text-3xl font-extrabold font-mono text-white">
                        {effectiveVal}
                      </span>
                      {modVal !== 0 && (
                        <span
                          className={`text-xs font-mono ${
                            modVal > 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          ({modVal > 0 ? `+${modVal}` : modVal})
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-zinc-500">
                      {formatOrdemDiceLabel(rawTotalDice)}
                    </span>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Perícias (Tabela 2.1 Oficial v1.3: Somente Treinada, Penalidade de Carga, Kit, 0d20) */}
      <div id="sheet-skills" className="scroll-mt-40 md:scroll-mt-20 bg-zinc-900 p-5 rounded-xl border border-zinc-800">
        <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
          <h3 className="text-base font-semibold text-zinc-100">
            Perícias ({safeData.skills.length})
          </h3>
          <div className="flex flex-wrap gap-2 text-[10px] text-zinc-400">
            <span className="px-2 py-0.5 rounded bg-zinc-950 border border-zinc-800">
              <Icon name="lock" /> <strong>TREINADA:</strong> exige treinamento
            </span>
            <span className="px-2 py-0.5 rounded bg-zinc-950 border border-zinc-800">
              <Icon name="dumbbell" /> <strong>CARGA:</strong> sofre -5 em sobrecarga
            </span>
            <span className="px-2 py-0.5 rounded bg-zinc-950 border border-zinc-800">
              <Icon name="briefcase" /> <strong>KIT:</strong> certas ações exigem kit
            </span>
          </div>
        </div>

        {/* Barra de Automação Rápida do Poder de Origem para Testes de Perícia */}
        {renderOriginPowerBar(originId, originObj)}
        {flashbackOriginObj && renderOriginPowerBar(flashbackOriginObj.id, flashbackOriginObj)}

        {/* Barra de Automação do Ocultista na Seção de Perícias (Intuição Paranormal) */}
        {hasIntuicaoParanormal && (
          <div className="mb-3 p-3 rounded-xl bg-purple-950/20 border border-purple-800/40 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-purple-200">
              <strong className="text-purple-300"><Icon name="conhecimento" /> Intuição Paranormal:</strong> Ao facilitar investigação, soma seu Intelecto ({effectiveInt}) ou Presença ({effectivePre}) no teste.
            </span>
            <button
              type="button"
              onClick={() => setArmIntuicaoParanormal((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer shrink-0 ${
                armIntuicaoParanormal
                  ? 'bg-purple-500 text-white border-purple-300 shadow'
                  : 'bg-zinc-900 hover:bg-purple-950 text-purple-200 border-purple-700/60'
              }`}
            >
              {armIntuicaoParanormal
                ? `Intuição ARMADA (+${Math.max(effectiveInt, effectivePre)} no próx. teste)`
                : `Armar Intuição Paranormal (+${Math.max(effectiveInt, effectivePre)} Facilitar Investigação)`}
            </button>
          </div>
        )}

        {/* Painel de Automação do Especialista na Seção de Perícias (Eclético, Perito e Conhecimento Aplicado) */}
        {(hasEcletico || hasPerito || hasConhecimentoAplicado) && (
          <div className="mb-3 p-3.5 rounded-xl bg-blue-950/20 border border-blue-800/40 flex flex-col gap-3">
            {/* A. Eclético + Engenhosidade & Conhecimento Aplicado */}
            {(hasEcletico || hasConhecimentoAplicado) && (
              <div className="flex flex-wrap items-center gap-2">
                {hasEcletico && (
                  <>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-300 mr-1">
                      <Icon name="zap" /> Eclético{!patentEvoActive && classProgNex >= 40 ? ' / Engenhosidade' : ''}:
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setArmedEcleticoDegree((prev) => (prev === 5 ? 0 : 5))
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        armedEcleticoDegree === 5
                          ? 'bg-blue-600 text-white border-blue-300 shadow'
                          : 'bg-zinc-900 hover:bg-blue-950 text-blue-200 border-blue-800/70'
                      }`}
                    >
                      Treinado (+5 • -2 {pdActive ? 'PD' : 'PE'})
                    </button>
                    {!patentEvoActive && classProgNex >= 40 && (
                      <button
                        type="button"
                        onClick={() =>
                          setArmedEcleticoDegree((prev) => (prev === 10 ? 0 : 10))
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                          armedEcleticoDegree === 10
                            ? 'bg-blue-600 text-white border-blue-300 shadow'
                            : 'bg-zinc-900 hover:bg-blue-950 text-blue-200 border-blue-800/70'
                        }`}
                      >
                        Veterano (+10 • -4 {pdActive ? 'PD' : 'PE'})
                      </button>
                    )}
                    {!patentEvoActive && classProgNex >= 75 && (
                      <button
                        type="button"
                        onClick={() =>
                          setArmedEcleticoDegree((prev) => (prev === 15 ? 0 : 15))
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                          armedEcleticoDegree === 15
                            ? 'bg-blue-600 text-white border-blue-300 shadow'
                            : 'bg-zinc-900 hover:bg-blue-950 text-blue-200 border-blue-800/70'
                        }`}
                      >
                        Expert (+15 • -6 {pdActive ? 'PD' : 'PE'})
                      </button>
                    )}
                  </>
                )}

                {hasConhecimentoAplicado && (
                  <button
                    type="button"
                    onClick={() => setArmConhecimentoAplicado((prev) => !prev)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      armConhecimentoAplicado
                        ? 'bg-cyan-600 text-white border-cyan-300 shadow'
                        : 'bg-zinc-900 hover:bg-cyan-950 text-cyan-200 border-cyan-800/70'
                    }`}
                    title={`Muda o atributo-base da próxima perícia (exceto Luta e Pontaria) para Intelecto por ${intSwapCost} PE`}
                  >
                    <Icon name="brain" /> {intSwapLabel} (-{intSwapCost} PE → Usar INT [{effectiveInt}d20])
                  </button>
                )}
              </div>
            )}

            {/* B. Perito (Seleção das 2 Perícias + Dado Extra) */}
            {hasPerito && (() => {
              const currentPeritoIds = safeData.peritoSkills || [];
              const canEditPerito = currentPeritoIds.length < 2 || allowSkillEdit;
              const eligiblePeritoSkills = safeData.skills.filter(
                (s) => s.trainingDegree > 0 && s.id !== 'luta' && s.id !== 'pontaria'
              );
              const availableTiers = peritoTierList.filter((t) => classProgNex >= t.minNex);

              return (
                <div className="flex flex-col gap-2 pt-2 border-t border-blue-900/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-300">
                        <Icon name="graduation" /> Perito ({currentPeritoIds.length}/2):
                      </span>
                      {availableTiers.map((t) => (
                        <button
                          key={t.dice}
                          type="button"
                          onClick={() => setSelectedPeritoTierDice(t.dice)}
                          className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold border transition cursor-pointer ${
                            activePeritoDice === t.dice
                              ? 'bg-blue-700 text-white border-blue-400'
                              : 'bg-zinc-900 text-zinc-400 border-zinc-700 hover:text-white'
                          }`}
                        >
                          +1d{t.dice} (-{t.cost} {pdActive ? 'PD' : 'PE'})
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setArmPerito((prev) => !prev)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        armPerito
                          ? 'bg-amber-500 text-zinc-950 border-amber-300 shadow'
                          : 'bg-zinc-900 hover:bg-blue-950 text-blue-200 border-blue-800/70'
                      }`}
                    >
                      {armPerito
                        ? `Perito ARMADO (+1d${activePeritoDice} • -${peritoCost} PE)`
                        : `Armar Perito (+1d${activePeritoDice} • -${peritoCost} PE)`}
                    </button>
                  </div>

                  {canEditPerito ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] text-zinc-400 mr-1">
                        Escolha até 2 perícias treinadas (exceto Luta/Pontaria):
                      </span>
                      {eligiblePeritoSkills.length === 0 ? (
                        <span className="text-[10px] text-amber-400">
                          Nenhuma perícia treinada elegível encontrada.
                        </span>
                      ) : (
                        eligiblePeritoSkills.map((sk) => {
                          const selected = currentPeritoIds.includes(sk.id);
                          const disabled = !selected && currentPeritoIds.length >= 2;
                          return (
                            <button
                              key={sk.id}
                              type="button"
                              disabled={disabled}
                              onClick={() => {
                                const nextList = selected
                                  ? currentPeritoIds.filter((id) => id !== sk.id)
                                  : [...currentPeritoIds, sk.id];
                                onChange({ ...safeData, peritoSkills: nextList });
                              }}
                              className={`px-2 py-0.5 rounded text-[11px] font-bold border transition cursor-pointer ${
                                selected
                                  ? 'bg-blue-600 text-white border-blue-300'
                                  : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:border-blue-700 disabled:opacity-35 disabled:cursor-not-allowed'
                              }`}
                            >
                              {selected ? '✓ ' : '+ '}
                              {sk.name}
                            </button>
                          );
                        })
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                      <span>Perícias escolhidas:</span>
                      {currentPeritoIds.map((pid) => {
                        const sk = safeData.skills.find((s) => s.id === pid);
                        return (
                          <span
                            key={pid}
                            className="px-2 py-0.5 rounded bg-blue-950/70 text-blue-200 border border-blue-800 font-bold"
                          >
                            <Icon name="graduation" /> {sk?.name || pid}
                          </span>
                        );
                      })}
                      <span className="text-[10px] text-zinc-500">
                        (Ative o Modo Edição para trocar)
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 lg:max-h-[640px] lg:overflow-y-auto lg:pr-1">
          {safeData.skills.map((skill) => {
            const meta = ORDEM_SKILLS_METADATA.find((m) => m.id === skill.id);
            const canUseConhecimentoAplicadoHere =
              armConhecimentoAplicado && skill.id !== 'luta' && skill.id !== 'pontaria';
            const useForForIntimidacao =
              skill.id === 'intimidacao' && hasValentao && effectiveFor >= effectivePre;
            // Olhar Sinistro (Ocultismo com PRE) e Racionalidade Inflexível (Vontade com INT), SaH
            const attrOverride = getOrdemSkillAttrOverride(skill.id, abilities, {
              int: effectiveInt,
              pre: effectivePre,
            });
            const attrForSkill = canUseConhecimentoAplicadoHere
              ? 'int'
              : useForForIntimidacao
              ? 'for'
              : attrOverride
              ? attrOverride.attr
              : skill.attribute;
            const baseAttr =
              safeData.attributes[attrForSkill] +
              (bonuses.attributes[attrForSkill] || 0);
            const extraDice = bonuses.skillDiceAll + (bonuses.skillDice[skill.id] || 0);
            const isPrimeiraImpressaoEligible =
              hasPrimeiraImpressao &&
              !primeiraImpressaoUsedInScene &&
              ['diplomacia', 'enganacao', 'intimidacao', 'intuicao'].includes(skill.id);
            const isInterludePhysSkill =
              armInterludePhysical &&
              interludePhysical > 0 &&
              ['for', 'agi', 'vig'].includes(attrForSkill);
            const isInterludeMentSkill =
              armInterludeMental &&
              interludeMental > 0 &&
              (hasLeitorContumaz || ['int', 'pre'].includes(attrForSkill));
            const lerDiceBonusSkillCount = hasOriginPower('nerd_entusiasta') ? 2 : 1;
            const rawDiceCount =
              baseAttr +
              extraDice +
              (isPrimeiraImpressaoEligible ? 2 : 0) +
              (isInterludePhysSkill ? 1 : 0);

            const campoProtetorSkillBonus =
              hasCampoProtetorAffinity && skill.id === 'reflexos' ? 5 : 0;
            const autoBonus =
              bonuses.skillBonusAll +
              (bonuses.skillBonus[skill.id] || 0) +
              campoProtetorSkillBonus;
            const ignoresLoadPenalty = bonuses.ignoresLoadPenaltySkills.includes(skill.id);
            const loadSkillPenalty =
              meta?.armorPenalty && isOverloaded && !ignoresLoadPenalty ? -5 : 0;
            const isMissingKit = bonuses.missingSkillKits.some((k) => k.skillId === skill.id);
            const applyMissingKitPenalty = isMissingKit && !ignoreMissingKitBySkill[skill.id];
            const missingKitPenalty = applyMissingKitPenalty ? -5 : 0;
            const effectiveTraining =
              armedEcleticoDegree > 0 && skill.trainingDegree < armedEcleticoDegree
                ? armedEcleticoDegree
                : skill.trainingDegree;
            const totalBonus =
              effectiveTraining +
              skill.otherModifier +
              autoBonus +
              loadSkillPenalty +
              missingKitPenalty;

            const isUntrainedOcultismoUnlocked =
              skill.id === 'ocultismo' && separateNexActive && safeData.nex >= 25;
            const isUntrainedLocked =
              Boolean(meta?.trainedOnly) &&
              effectiveTraining === 0 &&
              !isUntrainedOcultismoUnlocked;
            const isPeritoSkill = (safeData.peritoSkills || []).includes(skill.id);
            const isEntendidoSkill = Boolean(
              hasEntendido && (safeData.entendidoSkills || []).includes(skill.id)
            );

            function handleExecuteSkillRoll(opts?: {
              forcePerito?: boolean;
              forceEntendido?: boolean;
              forceEmpenho?: boolean;
              forceMaosRapidas?: boolean;
              forceIdentificacaoParanormal?: boolean;
            }) {
              if (
                isUntrainedLocked &&
                safeData.characterClass !== 'especialista' &&
                !window.confirm(
                  `A perícia "${skill.name}" é Somente Treinada (p. 41) e você é Destreinado nela. Deseja rolar mesmo assim?`
                )
              ) {
                return;
              }

              let rollMod = totalBonus;
              let peToSpend = 0;
              const suffixParts: string[] = [];
              let sceneEffectToAdd: SceneEffect | undefined = undefined;

              // 1. Eclético / Engenhosidade
              const usedEcletico =
                armedEcleticoDegree > 0 && skill.trainingDegree < armedEcleticoDegree;
              if (usedEcletico) {
                peToSpend += ecleticoCost;
                suffixParts.push(`Eclético +${armedEcleticoDegree}`);
              }

              // 2. Conhecimento Aplicado
              if (canUseConhecimentoAplicadoHere) {
                peToSpend += intSwapCost;
                suffixParts.push(`${intSwapLabel} (INT)`);
              }

              // 2b. Intuição Paranormal (Ocultista)
              if (armIntuicaoParanormal) {
                const intuicaoBonus = Math.max(effectiveInt, effectivePre);
                rollMod += intuicaoBonus;
                suffixParts.push(`Intuição Paranormal +${intuicaoBonus}`);
              }

              // 2c. Identificação Paranormal (Ocultista — Ocultismo)
              if (opts?.forceIdentificacaoParanormal && skill.id === 'ocultismo') {
                rollMod += 10;
                suffixParts.push('Identificação Paranormal +10');
              }

              // 3. Perito / Entendido (Sobrevivente Esperto Estágio 4)
              const usedPerito = Boolean((armPerito || opts?.forcePerito) && isPeritoSkill);
              if (usedPerito) {
                const peritoDieResult = Math.floor(Math.random() * activePeritoDice) + 1;
                rollMod += peritoDieResult;
                peToSpend += peritoCost;
                suffixParts.push(`Perito +1d${activePeritoDice}: +${peritoDieResult}`);
              }
              const usedEntendido = Boolean(opts?.forceEntendido && isEntendidoSkill);
              if (usedEntendido) {
                const entResult = Math.floor(Math.random() * 4) + 1;
                rollMod += entResult;
                peToSpend += 1;
                suffixParts.push(`Entendido +1d4: +${entResult}`);
              }
              // Empenho (Sobrevivente Estágio 1): 1 PE para +2 neste teste
              const usedEmpenho = Boolean(opts?.forceEmpenho && hasEmpenhoPower);
              if (usedEmpenho) {
                rollMod += 2;
                peToSpend += 1;
                suffixParts.push('Empenho +2');
              }

              // 4. Primeira Impressão (+2d20 na 1ª vez da cena)
              if (isPrimeiraImpressaoEligible) {
                suffixParts.push('Primeira Impressão +2d20');
                if (isInCampaign) {
                  sceneEffectToAdd = {
                    id: 'pwr-scene-primeira-impressao',
                    name: 'Primeira Impressão (Especialista)',
                    source: '1x/Cena',
                    description: '+2d20 usado no 1º teste social/intuição desta cena',
                  };
                }
              }

              // 5. Poder de Origem Armado
              if (armedOriginId && armedOriginObj) {
                const originId = armedOriginId;
                const originObj = armedOriginObj;
                const isEligible =
                  (originId === 'academico' && skill.attribute === 'int') ||
                  (originId === 'atleta' &&
                    (skill.attribute === 'for' || skill.attribute === 'agi') &&
                    skill.id !== 'luta' &&
                    skill.id !== 'pontaria') ||
                  originId === 'executivo' ||
                  (originId === 'investigador' && (!faroPistasUsedInScene || !isInCampaign)) ||
                  (originId === 'trabalhador_rural' &&
                    (skill.id === 'adestramento' || skill.id === 'sobrevivencia')) ||
                  (originId === 'explorador' &&
                    ['fortitude', 'reflexos', 'vontade'].includes(skill.id)) ||
                  (originId === 'fotografo' &&
                    ['investigacao', 'percepcao'].includes(skill.id)) ||
                  (originId === 'legista_noturno' && skill.id === 'medicina') ||
                  (originId === 'motorista' &&
                    ['pilotagem', 'fortitude', 'reflexos', 'vontade'].includes(skill.id)) ||
                  (originId === 'reporter_investigativo' && skill.id === 'investigacao');

                if (isEligible) {
                  if (originId === 'investigador' && isInCampaign) {
                    sceneEffectToAdd = {
                      id: 'orig-scene-faro-pistas',
                      name: 'Faro para Pistas (Poder de Investigador)',
                      source: '1x/Cena',
                      description: '+5 usado em teste para procurar pistas nesta cena',
                    };
                  }
                  peToSpend += originObj.powerCost;
                  const originAbActive = abilities.some(
                    (a) => a.id === `orig-${originId}` && a.isActive !== false
                  );
                  if (!originAbActive) {
                    rollMod += 5;
                  }
                  suffixParts.push(`${originObj.powerName} (Poder de ${originObj.name}) +5`);
                }
              }

              if (
                peToSpend > 0 &&
                narrativePeExtra > 0 &&
                !['fortitude', 'reflexos', 'vontade', 'iniciativa'].includes(skill.id)
              ) {
                peToSpend += narrativePeExtra;
                suffixParts.push(`Complexidade +${narrativePeExtra} PE`);
              }

              if ((peToSpend > 0 || sceneEffectToAdd) && onSpendResource) {
                if (!onSpendResource(peToSpend, sceneEffectToAdd)) {
                  setArmedOriginId(null);
                  return;
                }
              }

              if (usedEcletico) setArmedEcleticoDegree(0);
              if (canUseConhecimentoAplicadoHere) setArmConhecimentoAplicado(false);
              if (armIntuicaoParanormal) setArmIntuicaoParanormal(false);
              if (usedPerito) setArmPerito(false);
              if (armedOriginId) setArmedOriginId(null);

              if (applyMissingKitPenalty) {
                suffixParts.push('Sem Kit -5');
              }
              let extraDiceForSkill: Array<{ count: number; sides: number; label: string }> | undefined;
              if (isInterludePhysSkill) {
                suffixParts.push('Exercitar-se +1d20');
                adjustInterludeDice('physical', -1);
                setArmInterludePhysical(false);
              } else if (isInterludeMentSkill) {
                const leitorExtra =
                  hasLeitorContumaz && armLeitorExtra && (!onSpendResource || onSpendResource(2)) ? 1 : 0;
                if (armLeitorExtra) setArmLeitorExtra(false);
                const lerCount = lerDiceBonusSkillCount + leitorExtra;
                suffixParts.push(`Ler +${lerCount}d${lerDieSides}${leitorExtra ? ' (Leitor Contumaz -2 PE)' : ''}`);
                extraDiceForSkill = [
                  {
                    count: lerCount,
                    sides: lerDieSides,
                    label:
                      hasOriginPower('nerd_entusiasta')
                        ? 'Ler (O Inteligentão)'
                        : 'Ler (Interlúdio)',
                  },
                ];
                adjustInterludeDice('mental', -1);
                setArmInterludeMental(false);
              }

              const mapaCelestePayload =
                hasOriginPower('mateiro') && skill.id === 'sobrevivencia'
                  ? {
                      canReroll: true,
                      diceCount: rawDiceCount,
                      sides: 20,
                      modifier: rollMod,
                    }
                  : undefined;

              const rollSuffix =
                suffixParts.length > 0 ? ` [${suffixParts.join(' • ')}]` : '';
              onRoll(
                `Perícia: ${skill.name}${rollSuffix}`,
                rawDiceCount,
                20,
                rollMod,
                buildCursePricePromptForAttr(attrForSkill),
                extraDiceForSkill || mapaCelestePayload
                  ? {
                      extraDice: extraDiceForSkill,
                      mapaCelestePayload,
                    }
                  : undefined
              );
            }

            return (
              <div
                key={skill.id}
                title={meta?.summary || skill.name}
                className="bg-zinc-950 border border-zinc-800/80 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 lg:flex-nowrap"
              >
                <div className="flex w-full items-center gap-2 min-w-0 lg:w-auto">
                  <button
                    type="button"
                    onClick={() => handleExecuteSkillRoll()}
                    className={`px-2.5 py-1 border rounded text-xs font-mono font-bold transition cursor-pointer shrink-0 ${
                      isUntrainedLocked
                        ? 'bg-zinc-900/50 text-zinc-500 border-zinc-800 hover:border-amber-600 hover:text-amber-300'
                        : 'bg-zinc-900 hover:bg-amber-600 text-amber-400 hover:text-white border-zinc-700'
                    }`}
                  >
                    <Icon name="d20" /> {formatOrdemDiceLabel(rawDiceCount)}
                    {totalBonus >= 0 ? `+${totalBonus}` : totalBonus}
                  </button>

                  {isPeritoSkill && hasPerito && (
                    <button
                      type="button"
                      onClick={() => handleExecuteSkillRoll({ forcePerito: true })}
                      title={`Rolar ${skill.name} somando Perito +1d${activePeritoDice} (-${peritoCost} PE)`}
                      className="px-2 py-1 bg-blue-950/70 hover:bg-blue-600 text-blue-200 hover:text-white border border-blue-700/70 rounded text-[10px] font-mono font-bold transition cursor-pointer shrink-0"
                    >
                      <Icon name="graduation" /> +1d{activePeritoDice} (-{peritoCost} PE)
                    </button>
                  )}

                  {isEntendidoSkill && (
                    <button
                      type="button"
                      onClick={() => handleExecuteSkillRoll({ forceEntendido: true })}
                      title={`Entendido (Sobrevivente Esperto Est. 4): somar +1d4 em ${skill.name} (-1 PE)`}
                      className="px-2 py-1 bg-amber-950/70 hover:bg-amber-600 text-amber-200 hover:text-white border border-amber-700/70 rounded text-[10px] font-mono font-bold transition cursor-pointer shrink-0"
                    >
                      +1d4 (-1 PE)
                    </button>
                  )}

                  {hasEmpenhoPower && (
                    <button
                      type="button"
                      onClick={() => handleExecuteSkillRoll({ forceEmpenho: true })}
                      title={`Empenho (Sobrevivente): somar +2 neste teste de ${skill.name} (-1 PE)`}
                      className="px-2 py-1 bg-amber-950/70 hover:bg-amber-600 text-amber-200 hover:text-white border border-amber-700/70 rounded text-[10px] font-mono font-bold transition cursor-pointer shrink-0"
                    >
                      +2 (-1 PE)
                    </button>
                  )}

                  {skill.id === 'ocultismo' && hasIdentificacaoParanormal && (
                    <button
                      type="button"
                      onClick={() =>
                        handleExecuteSkillRoll({ forceIdentificacaoParanormal: true })
                      }
                      title="Identificação Paranormal: +10 em Ocultismo para identificar criaturas, objetos ou rituais"
                      className="px-2 py-1 bg-purple-950/70 hover:bg-purple-600 text-purple-200 hover:text-white border border-purple-700/70 rounded text-[10px] font-mono font-bold transition cursor-pointer shrink-0"
                    >
                      <Icon name="search" /> Identificar (+10)
                    </button>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1">
                      <p className="text-sm font-semibold text-zinc-200 break-words">
                        {skill.name}
                      </p>
                      {meta?.trainedOnly && (
                        <span
                          className="text-[9px] font-bold px-1 rounded bg-zinc-900 text-zinc-400 border border-zinc-800"
                          title="Somente Treinada"
                        >
                          <Icon name="lock" />
                        </span>
                      )}
                      {meta?.armorPenalty && (
                        <span
                          className={`text-[9px] font-bold px-1 rounded border ${
                            isOverloaded
                              ? 'bg-red-950 text-red-300 border-red-800'
                              : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                          }`}
                          title="Penalidade de Carga (-5 se sobrecarregado)"
                        >
                          <Icon name="dumbbell" />{isOverloaded ? ' -5' : ''}
                        </span>
                      )}
                      {meta?.requiresKit && (
                        isMissingKit ? (
                          <button
                            type="button"
                            onClick={() =>
                              setIgnoreMissingKitBySkill((prev) => ({
                                ...prev,
                                [skill.id]: !prev[skill.id],
                              }))
                            }
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded border cursor-pointer transition ${
                              applyMissingKitPenalty
                                ? 'bg-red-950 text-red-300 border-red-700 hover:bg-red-900'
                                : 'bg-zinc-900 text-amber-300 border-amber-700/60 hover:bg-zinc-800'
                            }`}
                            title={
                              applyMissingKitPenalty
                                ? 'Sem Kit na mochila (-5 aplicado). Clique para dispensar o -5 se esta ação específica não exigir kit.'
                                : 'Sem Kit na mochila (-5 dispensado manualmente para esta ação). Clique para reativar -5.'
                            }
                          >
                            {applyMissingKitPenalty ? 'Sem Kit (-5)' : 'Sem Kit (0)'}
                          </button>
                        ) : (
                          <span
                            className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-800/70"
                            title="Kit de Perícia ou Acessório Instrumental presente na mochila!"
                          >
                            <Icon name="briefcase" /> Kit OK
                          </span>
                        )
                      )}
                      {isPeritoSkill && (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-blue-950 text-blue-300 border border-blue-800">
                          <Icon name="graduation" /> Perito
                        </span>
                      )}
                      {isPrimeiraImpressaoEligible && (
                        <span
                          className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700"
                          title="Primeira Impressão: +2d20 no primeiro teste social/intuição da cena"
                        >
                          <Icon name="sparkles" /> 1ª Impressão (+2d20)
                        </span>
                      )}
                      {useForForIntimidacao && (
                        <span
                          className="text-[9px] font-black px-1.5 py-0.5 rounded bg-red-950 text-red-200 border border-red-700/80"
                          title="Valentão: usando Força no lugar de Presença para Intimidação"
                        >
                          Valentão (FOR)
                        </span>
                      )}
                      {attrOverride && (
                        <span
                          className="text-[9px] font-black px-1.5 py-0.5 rounded bg-purple-950 text-purple-200 border border-purple-700/80"
                          title={`${attrOverride.source}: usando ${attrOverride.attr.toUpperCase()} nesta perícia`}
                        >
                          {attrOverride.source} ({attrOverride.attr.toUpperCase()})
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] uppercase font-mono text-zinc-500">
                        {attrForSkill.toUpperCase()}
                      </span>
                      {(autoBonus !== 0 || extraDice !== 0) && (
                        <span className="text-[10px] font-mono text-emerald-400">
                          [Efeito: {extraDice !== 0 ? `${extraDice > 0 ? '+' : ''}${extraDice}d20 ` : ''}
                          {autoBonus !== 0 ? `${autoBonus > 0 ? '+' : ''}${autoBonus}` : ''}]
                        </span>
                      )}
                      {narrativeCombatActive && (
                        <span
                          className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-950/60 text-cyan-200 border border-cyan-800/60"
                          title="Escolher 10 no Combate Narrativo (10 + bônus + 3 × dados extras)"
                        >
                          Escolher 10: {computeNarrativeTake10(rawDiceCount, totalBonus)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {allowSkillEdit ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      value={skill.trainingDegree}
                      onChange={(e) =>
                        handleSkillChange(skill.id, {
                          trainingDegree: Number(e.target.value) as 0 | 5 | 10 | 15,
                        })
                      }
                      className="bg-zinc-900 border border-zinc-700 rounded px-1.5 py-1 text-xs text-white"
                    >
                      <option value={0}>Destreinado (+0)</option>
                      <option value={5}>Treinado (+5)</option>
                      <option value={10}>Veterano (+10)</option>
                      <option value={15}>Expert (+15)</option>
                    </select>
                    <input
                      type="number"
                      value={skill.otherModifier}
                      onChange={(e) =>
                        handleSkillChange(skill.id, { otherModifier: Number(e.target.value) })
                      }
                      title="Outros Bônus Manuais"
                      className="w-12 bg-zinc-900 border border-zinc-700 rounded px-1.5 py-1 text-xs text-center font-mono text-white"
                    />
                  </div>
                ) : (
                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs font-mono px-2 py-0.5 rounded ${
                        skill.trainingDegree > 0
                          ? 'bg-amber-950/60 text-amber-400 border border-amber-800/60'
                          : 'text-zinc-500'
                      }`}
                    >
                      {skill.trainingDegree === 15
                        ? 'Expert (+15)'
                        : skill.trainingDegree === 10
                        ? 'Veterano (+10)'
                        : skill.trainingDegree === 5
                        ? 'Treinado (+5)'
                        : 'Destreinado'}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
