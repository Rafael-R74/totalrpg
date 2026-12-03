import { useMemo, useState } from 'react';
import {
  CharacterAbility,
  CompendiumEntryData,
  ComputedBonuses,
  OrdemComplexCastProgress,
  OrdemElement,
  OrdemPreparedRitualEntry,
  OrdemRitualCastForm,
  OrdemSheetData,
  ORDEM_COMPENDIUM_ENTRIES,
  RPGItem,
  COMPLEX_CASTING_STAGE1_OPTIONS,
  ComplexCastingStage1EffectId,
  ComplexCastingStage2Mode,
  ResolvedParanormalDisaster,
  computeComplexCastingParameters,
  findOrdemRitualDef,
  getCatalystElement,
  getCatalystType,
  CATALYST_INFO,
  getOrdemDiceRollCount,
  getOrdemOcultismoAttr,
  getOrdemRitualPeLimit,
  matchesContentSourceFilter,
  parseOrdemRitualForms,
  resolveEntrySourceId,
  resolveParanormalDisaster,
} from '@totalrpg/shared';
import { Icon } from '../ui/Icon';
import { SAH_RITUALS_WITH_CAST_DIALOG, SahRitualCastDialog } from './SahRitualCast';

export interface ComplexCastingResolutionPayload {
  ritual: CharacterAbility;
  form: OrdemRitualCastForm;
  isUnknownRitual: boolean;
  passed: boolean;
  ocultismoTotal: number;
  ocultismoRolls: number[];
  ocultismoDice: number;
  ocultismoMod: number;
  ocultismoDt: number;
  sanLost: number;
  permSanLost: number;
  effectivePeCost: number;
  ritualDtBonus: number;
  extraDamageDice: number;
  stage1Effects: ComplexCastingStage1EffectId[];
  consumedComponentItemId?: string;
  consumedCatalystItemId?: string;
  usePoderDoFlagelo?: boolean;
  disaster?: ResolvedParanormalDisaster | null;
  /** Guardar o ritual em vez de resolver o efeito */
  prepare?: OrdemPreparedRitualEntry | null;
  sahChoice?: string;
  removeOwnConditionId?: string;
}

/** Teste e custos já resolvidos, entregues ao motor normal de conjuração. */
export interface ComplexCastData {
  passed: boolean;
  ocultismoTotal: number;
  ocultismoRolls: number[];
  ocultismoDice: number;
  ocultismoMod: number;
  dt: number;
  cost: number;
  sanLost: number;
  permSanLost: number;
  extraDamageDice: number;
  healPv: number;
  notes: string[];
  consumedItemIds: string[];
  isUnknown?: boolean;
  prepare?: OrdemPreparedRitualEntry;
  /** Liberar ritual preparado: sem teste nem custo */
  free?: boolean;
  releaseEntryId?: string;
}

interface SahComplexCastingModalProps {
  mode: 'known' | 'unknown';
  initialRitual?: CharacterAbility | null;
  initialFormMode?: 'normal' | 'discente' | 'verdadeiro';
  sheetData: OrdemSheetData;
  inventory: RPGItem[];
  abilities: CharacterAbility[];
  bonuses: ComputedBonuses;
  levelOrNex: number;
  maxCircleUnlocked: number;
  pdActive: boolean;
  allowedSources?: string[] | null;
  /** Euforia Catatônica: limite de PE em dobro */
  doubleLimit?: boolean;
  weapons: Array<{ id: string; name: string }>;
  getRitualDt: (element: string) => number;
  onCheckCost: (cost: number, usePv: boolean, limit: number) => string | null;
  onConcentration: (dt: number, ritualName: string) => boolean;
  onClose: () => void;
  onSaveProgress: (progress: OrdemComplexCastProgress | null) => void;
  onResolveCast: (payload: ComplexCastingResolutionPayload) => void;
  onApplyDisaster?: (disaster: ResolvedParanormalDisaster, ritualName: string) => void;
}

export function SahComplexCastingModal({
  mode,
  initialRitual,
  initialFormMode,
  sheetData,
  inventory,
  abilities,
  bonuses,
  levelOrNex,
  maxCircleUnlocked,
  pdActive,
  allowedSources,
  onClose,
  onSaveProgress,
  onResolveCast,
  onApplyDisaster,
  doubleLimit = false,
  weapons,
  getRitualDt,
  onCheckCost,
  onConcentration,
}: SahComplexCastingModalProps) {
  const isUnknownMode = mode === 'unknown';

  const unknownRitualCatalog = useMemo(() => {
    return ORDEM_COMPENDIUM_ENTRIES.filter((entry) => {
      if (entry.category !== 'spell') return false;
      const src = resolveEntrySourceId(entry, 'ordem-paranormal');
      return matchesContentSourceFilter(src, [], allowedSources, 'ordem-paranormal');
    });
  }, [allowedSources]);

  const [selectedUnknownId, setSelectedUnknownId] = useState<string>(
    () =>
      sheetData.complexCastProgress?.isUnknownRitual
        ? sheetData.complexCastProgress.ritualId.replace(/^unknown-/, '')
        : unknownRitualCatalog[0]?.id || ''
  );
  const [unknownSearch, setUnknownSearch] = useState('');

  const activeRitualAbility: CharacterAbility | null = useMemo(() => {
    if (!isUnknownMode && initialRitual) return initialRitual;
    const entry: CompendiumEntryData | undefined = unknownRitualCatalog.find(
      (e) => e.id === selectedUnknownId
    );
    if (!entry) return null;
    return {
      id: `unknown-${entry.id}`,
      name: entry.name,
      category: 'ritual',
      cost: entry.cost || 1,
      element: (entry.metadata?.element as OrdemElement) || 'Conhecimento',
      description: entry.description,
      damageFormula: entry.metadata?.damageFormula,
      isActive: false,
      modifiers: entry.modifiers || [],
    };
  }, [isUnknownMode, initialRitual, unknownRitualCatalog, selectedUnknownId]);

  const ritualDef = useMemo(
    () =>
      activeRitualAbility
        ? findOrdemRitualDef(activeRitualAbility.id) ||
          findOrdemRitualDef(activeRitualAbility.name)
        : undefined,
    [activeRitualAbility]
  );

  const ritualElement: OrdemElement =
    ((activeRitualAbility?.element || ritualDef?.element || 'Conhecimento') as OrdemElement);

  const forms = useMemo(() => {
    if (!activeRitualAbility) return [];
    const parsed = parseOrdemRitualForms(
      activeRitualAbility.name,
      activeRitualAbility.description,
      activeRitualAbility.cost || 1,
      activeRitualAbility.damageFormula,
      {
        ritualId: activeRitualAbility.id,
        element: ritualElement,
        isFavoriteRitual: activeRitualAbility.isFavoriteRitual,
        abilities,
        sceneEffects: sheetData.sceneEffects,
      }
    );
    if (parsed.length > 0) return parsed;
    return [
      {
        mode: 'normal' as const,
        label: 'Normal',
        extraCost: 0,
        totalCost: Math.max(1, Number(activeRitualAbility.cost || 1)),
        requiredCircle: Number(ritualDef?.circle || 1),
        requiresAffinity: false,
        description: activeRitualAbility.description,
        damageFormula: activeRitualAbility.damageFormula,
        element: ritualElement,
      },
    ];
  }, [activeRitualAbility, ritualDef, ritualElement, abilities, sheetData.sceneEffects]);

  const [selectedFormMode, setSelectedFormMode] = useState<'normal' | 'discente' | 'verdadeiro'>(
    initialFormMode || sheetData.complexCastProgress?.formMode || 'normal'
  );
  const selectedForm =
    forms.find((f) => f.mode === selectedFormMode) || forms[0];

  const hasAcelerar = abilities.some(
    (ab) => ab.name.toLowerCase().includes('acelerar ritual')
  );
  const hasMesclar = abilities.some(
    (ab) =>
      ab.name.toLowerCase().includes('anular ritual') ||
      ab.name.toLowerCase().includes('mesclar elemento')
  );
  const hasTatuagem = abilities.some(
    (ab) => ab.name.toLowerCase().includes('tatuagem ritual')
  );
  const hasPoderFlagelo = abilities.some(
    (ab) => ab.name.toLowerCase().includes('poder do flagelo')
  );
  const hasCamuflar = abilities.some(
    (ab) => ab.name.toLowerCase().includes('camuflar ocultismo')
  );
  const hasConjuracaoMarcial = abilities.some((ab) =>
    /conjura[çc][ãa]o marcial/.test(ab.name.toLowerCase())
  );
  const isMedo = ritualElement.toLowerCase() === 'medo';
  const execution = String(selectedForm?.execution || ritualDef?.execution || '').toLowerCase();
  const canPrepareReaction = /rea[çc][ãa]o/.test(execution);
  const canPrepareMartial =
    hasConjuracaoMarcial && /rea[çc][ãa]o|livre|movimento|padr[ãa]o/.test(execution) && !/completa/.test(execution);

  const isTattooed =
    Boolean(hasTatuagem && activeRitualAbility && sheetData.tattooedRitualId === activeRitualAbility.id);

  const savedProg = sheetData.complexCastProgress;
  const matchesSaved = Boolean(
    savedProg && activeRitualAbility && savedProg.ritualId === activeRitualAbility.id
  );

  const [stage1Effects, setStage1Effects] = useState<ComplexCastingStage1EffectId[]>(() =>
    matchesSaved && savedProg ? savedProg.stage1EffectIds : []
  );
  const [stage2Mode, setStage2Mode] = useState<ComplexCastingStage2Mode>(() =>
    matchesSaved && savedProg ? savedProg.stage2Mode : 'normal'
  );
  const [selectedComponentId, setSelectedComponentId] = useState<string>('');
  const [selectedCatalystId, setSelectedCatalystId] = useState<string>('');
  const [extraStandardActions, setExtraStandardActions] = useState<number>(() =>
    matchesSaved && savedProg ? savedProg.extraStandardActions : 0
  );
  const [useAcelerarRitual, setUseAcelerarRitual] = useState<boolean>(() =>
    matchesSaved && savedProg ? Boolean(savedProg.useAcelerarRitual) : false
  );
  const [skipStage1WithTattoo, setSkipStage1WithTattoo] = useState<boolean>(() =>
    matchesSaved && savedProg ? Boolean(savedProg.skipStage1WithTattoo) : false
  );
  const [usePoderDoFlagelo, setUsePoderDoFlagelo] = useState<boolean>(false);
  const [currentTrackedRound, setCurrentTrackedRound] = useState<1 | 2 | 3>(() =>
    matchesSaved && savedProg ? savedProg.currentStage : 1
  );
  const [prepareMode, setPrepareMode] = useState<'' | 'reaction' | 'martial_weapon'>('');
  const [prepareWeaponId, setPrepareWeaponId] = useState('');
  const [concKind, setConcKind] = useState<'hurt' | 'bad' | 'terrible'>('hurt');
  const [concDamage, setConcDamage] = useState(1);
  const [askSahChoice, setAskSahChoice] = useState(false);
  const usedWeaponIds = new Set((sheetData.preparedRituals || []).map((e) => e.weaponItemId));
  const freeWeapons = weapons.filter((w) => !usedWeaponIds.has(w.id));
  const [disasterResult, setDisasterResult] = useState<{
    roll: number;
    resolved: ResolvedParanormalDisaster;
    applied: boolean;
  } | null>(null);
  const [localError, setLocalError] = useState('');

  // Componentes e Catalisadores no inventário
  const matchingComponents = useMemo(() => {
    const elLower = ritualElement.toLowerCase();
    return inventory.filter((it) => {
      if ((it.quantity ?? 1) <= 0) return false;
      const nm = it.name.toLowerCase();
      if (!nm.includes('componente')) return false;
      return elLower === 'medo' || nm.includes(elLower);
    });
  }, [inventory, ritualElement]);

  const matchingCatalysts = useMemo(() => {
    const elLower = ritualElement.toLowerCase();
    return inventory.filter((it) => {
      if ((it.quantity ?? 1) <= 0) return false;
      const t = getCatalystType(it);
      if (!t) return false;
      const catEl = getCatalystElement(it).toLowerCase();
      return !catEl || elLower.includes(catEl);
    });
  }, [inventory, ritualElement]);

  const preAttr = Number(sheetData.attributes?.pre ?? 1) + (bonuses.attributes['pre'] || 0);
  const intAttr = Number(sheetData.attributes?.int ?? 1) + (bonuses.attributes['int'] || 0);
  const basePeLimit = (doubleLimit ? 2 : 1) * getOrdemRitualPeLimit(
    levelOrNex,
    sheetData.origin,
    abilities,
    preAttr,
    sheetData.trail
  );

  const params = useMemo(() => {
    return computeComplexCastingParameters({
      basePeCost: selectedForm?.totalCost || 1,
      preAttr,
      basePeLimit,
      maxUnlockedCircle: maxCircleUnlocked,
      ritualElement,
      isUnknownRitual: isUnknownMode,
      stage1EffectIds: stage1Effects,
      hasMesclarElemento: hasMesclar,
      stage2Mode,
      extraStandardActions,
      useAcelerarRitual,
      isTattooedRitual: isTattooed,
      skipStage1WithTattoo,
    });
  }, [
    selectedForm,
    preAttr,
    basePeLimit,
    maxCircleUnlocked,
    ritualElement,
    isUnknownMode,
    stage1Effects,
    hasMesclar,
    stage2Mode,
    extraStandardActions,
    useAcelerarRitual,
    isTattooed,
    skipStage1WithTattoo,
  ]);

  const ocultismoSkill = (sheetData.skills || []).find((s) => s.id === 'ocultismo');
  const ocultismoAttr = getOrdemOcultismoAttr(abilities, intAttr, preAttr);
  const ocultismoDice =
    ocultismoAttr.value +
    bonuses.skillDiceAll +
    (bonuses.skillDice['ocultismo'] || 0) +
    params.ocultismoDiceDelta;
  const ocultismoMod =
    Number(ocultismoSkill?.trainingDegree ?? 0) +
    Number(ocultismoSkill?.otherModifier ?? 0) +
    bonuses.skillBonusAll +
    (bonuses.skillBonus['ocultismo'] || 0) +
    params.ocultismoBonusDelta;

  function toggleStage1Effect(id: ComplexCastingStage1EffectId) {
    if (isTattooed && skipStage1WithTattoo) return;
    setStage1Effects((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      const maxPick = hasMesclar ? 2 : 1;
      if (prev.length >= maxPick) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  }

  function validateFormRequirements(): string | null {
    if (!selectedForm || !activeRitualAbility) return 'Selecione um ritual.';
    const circleReq = Number(selectedForm.requiredCircle || 1);
    const ignoredOneReq = params.ignoresOneUpgradeReq;
    const circleOk = circleReq <= params.effectiveMaxCircle;
    const charAff = (sheetData.affinity || '').toLowerCase();
    const elLower = (selectedForm.element || ritualElement).toLowerCase();
    const affinityOk =
      !selectedForm.requiresAffinity ||
      Boolean(
        sheetData.nex >= 50 &&
          charAff &&
          charAff !== 'nenhuma' &&
          (elLower === 'medo' || elLower.includes(charAff))
      );
    // "Ignorar 1 requisito" (Conhecimento) dispensa só um dos dois
    const missing = (circleOk ? 0 : 1) + (affinityOk ? 0 : 1);
    if (missing > (ignoredOneReq ? 1 : 0)) {
      return !circleOk
        ? `Círculo insuficiente (máximo ${params.effectiveMaxCircle}º na Conjuração Complexa).`
        : 'Esta forma exige Afinidade com o elemento do ritual.';
    }
    if (params.effectivePeCost > params.effectivePeLimit) {
      return `Custo (${params.effectivePeCost} ${pdActive ? 'PD' : 'PE'}) excede seu limite de Conjuração Complexa (${params.effectivePeLimit} ${pdActive ? 'PD' : 'PE'}).`;
    }
    if (stage2Mode === 'consume_component' && !selectedComponentId && matchingComponents.length === 0) {
      return `Você não possui Componente Ritualístico de ${ritualElement} no inventário para consumir (+1d20).`;
    }
    if (stage2Mode === 'consume_catalyst' && matchingCatalysts.length === 0) {
      return `Você não possui catalisador de ${ritualElement} para consumir.`;
    }
    if (prepareMode === 'martial_weapon' && !(prepareWeaponId || freeWeapons[0]?.id)) {
      return 'Escolha uma arma livre para guardar o ritual.';
    }
    return onCheckCost(params.effectivePeCost, usePoderDoFlagelo, params.effectivePeLimit);
  }

  function handleSaveRoundStep(nextStage: 1 | 2 | 3) {
    if (!activeRitualAbility) return;
    setCurrentTrackedRound(nextStage);
    onSaveProgress({
      ritualId: activeRitualAbility.id,
      ritualName: activeRitualAbility.name,
      element: ritualElement,
      currentStage: nextStage,
      formMode: selectedForm?.mode,
      isUnknownRitual: isUnknownMode,
      stage1EffectIds: stage1Effects,
      stage2Mode,
      extraStandardActions,
      useAcelerarRitual,
      skipStage1WithTattoo,
    });
  }

  function handleRollStage3(sahChoice?: string, removeOwnConditionId?: string) {
    if (!activeRitualAbility || !selectedForm) return;
    const err = validateFormRequirements();
    if (err) {
      setLocalError(err);
      return;
    }
    setLocalError('');
    if (!sahChoice && ritualDef && SAH_RITUALS_WITH_CAST_DIALOG.has(ritualDef.id)) {
      setAskSahChoice(true);
      return;
    }

    const numDice = getOrdemDiceRollCount(ocultismoDice);
    const rolls: number[] = [];
    for (let i = 0; i < numDice; i++) {
      rolls.push(Math.floor(Math.random() * 20) + 1);
    }
    const kept = ocultismoDice <= 0 ? Math.min(...rolls) : Math.max(...rolls);
    const total = kept + ocultismoMod;
    const passed = total >= params.ocultismoDt;
    const failedBy5 = !passed && params.ocultismoDt - total >= 5;

    let sanLost = 0;
    let permSanLost = 0;
    if (isMedo) {
      sanLost = params.sanCostMin;
      permSanLost =
        selectedForm.mode === 'verdadeiro' ? 3 : selectedForm.mode === 'discente' ? 2 : 1;
    } else if (!passed) {
      sanLost = params.sanCostMin;
      permSanLost = failedBy5 ? 1 : 0;
    }

    let disaster: ResolvedParanormalDisaster | null = null;
    if (!passed && isUnknownMode) {
      const d8 = Math.floor(Math.random() * 8) + 1;
      const circle = Number(ritualDef?.circle || selectedForm.requiredCircle || 1);
      disaster = resolveParanormalDisaster(
        d8,
        circle,
        ritualElement,
        sheetData.nex || 5,
        getRitualDt(ritualElement) + params.ritualDtBonus,
        pdActive
      );
      setDisasterResult({ roll: d8, resolved: disaster, applied: false });
    }

    const compId =
      stage2Mode === 'consume_component' && !isMedo
        ? selectedComponentId || matchingComponents[0]?.id
        : undefined;
    const catId =
      stage2Mode === 'consume_catalyst' && !isMedo
        ? selectedCatalystId || matchingCatalysts[0]?.id
        : undefined;

    const weapon = freeWeapons.find((w) => w.id === prepareWeaponId) || freeWeapons[0];
    onResolveCast({
      ritual: activeRitualAbility,
      form: selectedForm,
      isUnknownRitual: isUnknownMode,
      passed,
      ocultismoTotal: total,
      ocultismoRolls: rolls,
      ocultismoDice,
      ocultismoMod,
      ocultismoDt: params.ocultismoDt,
      sanLost,
      permSanLost,
      effectivePeCost: params.effectivePeCost,
      ritualDtBonus: params.ritualDtBonus,
      extraDamageDice: params.extraDamageDice,
      stage1Effects: isTattooed && skipStage1WithTattoo ? [] : stage1Effects,
      consumedComponentItemId: compId,
      consumedCatalystItemId: catId,
      usePoderDoFlagelo,
      disaster,
      sahChoice,
      removeOwnConditionId,
      prepare:
        prepareMode && (prepareMode === 'reaction' ? canPrepareReaction : canPrepareMartial)
          ? {
              id: `prep-${Date.now()}`,
              ritualId: activeRitualAbility.id,
              ritualName: activeRitualAbility.name,
              formLabel: selectedForm.label,
              peLocked: params.effectivePeCost,
              mode: prepareMode,
              isUnknownRitual: isUnknownMode,
              ritual: activeRitualAbility,
              form: selectedForm,
              ritualDtBonus: params.ritualDtBonus,
              ...(prepareMode === 'martial_weapon' && weapon
                ? { weaponItemId: weapon.id, weaponName: weapon.name }
                : {}),
            }
          : null,
    });

    // Se falhou em ritual desconhecido, mantém modal aberto para exibir o card do Desastre 1d8!
    if (passed || !isUnknownMode) {
      onClose();
    }
  }

  const filteredUnknownCatalog = useMemo(() => {
    const q = unknownSearch.trim().toLowerCase();
    if (!q) return unknownRitualCatalog;
    return unknownRitualCatalog.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        String(e.metadata?.element || '')
          .toLowerCase()
          .includes(q)
    );
  }, [unknownRitualCatalog, unknownSearch]);

  const isLastRound = currentTrackedRound >= params.totalRounds;
  const unit = pdActive ? 'PD' : 'PE';
  const concDt =
    concKind === 'hurt'
      ? Math.max(1, concDamage)
      : (concKind === 'bad' ? 15 : 20) + params.sanCostMin;

  if (askSahChoice && activeRitualAbility && selectedForm && ritualDef) {
    return (
      <SahRitualCastDialog
        pending={{ ritualId: ritualDef.id, ab: activeRitualAbility, form: selectedForm }}
        ownConditions={(sheetData as unknown as { conditions?: Array<{ id: string; name: string }> }).conditions || []}
        onCancel={() => setAskSahChoice(false)}
        onConfirm={(choice, removeId) => {
          setAskSahChoice(false);
          handleRollStage3(choice, removeId);
        }}
      />
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-zinc-900 border border-purple-700/60 shadow-2xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800 pb-3">
          <div>
            <h3 className="text-lg font-black text-white flex items-center gap-2">
              <Icon name="sparkles" size={18} className="text-purple-400" />
              {isUnknownMode
                ? 'Conjurar Ritual Desconhecido (DT +5 • Desastre 1d8)'
                : `Conjuração Complexa — ${activeRitualAbility?.name || 'Ritual'}`}
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Você fica desprevenido enquanto conjura. Limite de {unit}:{' '}
              <strong>{params.effectivePeLimit}</strong>. Aprimoramentos até o{' '}
              <strong>{params.effectiveMaxCircle}º círculo</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        {/* Seletor de Ritual Desconhecido */}
        {isUnknownMode && (
          <div className="bg-red-950/25 border border-red-800/50 rounded-xl p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-red-300 uppercase">
                Escolher Ritual Desconhecido (qualquer ritual do Compêndio)
              </span>
              <input
                type="text"
                value={unknownSearch}
                onChange={(e) => setUnknownSearch(e.target.value)}
                placeholder="Buscar ritual ou elemento..."
                className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-700 text-xs text-white w-56"
              />
            </div>
            <select
              value={selectedUnknownId}
              onChange={(e) => setSelectedUnknownId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-sm text-white"
            >
              {filteredUnknownCatalog.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name} ({entry.metadata?.element || 'Outro'} · {entry.metadata?.circle || 1}º Círculo)
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Forma (Normal / Discente / Verdadeiro) */}
        <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase text-zinc-400">Forma do Ritual</span>
            {hasCamuflar && (
              <span className="text-[11px] text-amber-300">
                Camuflar Ocultismo sem efeito sob Conjuração Complexa
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {forms.map((f) => {
              const active = selectedForm?.mode === f.mode;
              return (
                <button
                  key={f.mode}
                  type="button"
                  onClick={() => setSelectedFormMode(f.mode)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    active
                      ? 'bg-purple-600 text-white border-purple-400'
                      : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:border-purple-500'
                  }`}
                >
                  {f.label} ({f.totalCost} {unit}
                  {f.requiredCircle > 1 ? ` · ${f.requiredCircle}ºC` : ''}
                  {f.requiresAffinity ? ' · Afin.' : ''})
                </button>
              );
            })}
          </div>
          {selectedForm?.description && (
            <p className="text-[11px] text-zinc-400">{selectedForm.description}</p>
          )}
        </div>

        {/* 1ª Etapa — O Símbolo */}
        <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase text-indigo-300">
              1ª Etapa — O Símbolo ({stage1Effects.length > 0 ? '−1d20 em Ocultismo' : 'Padrão: 0'})
            </span>
            {isTattooed && (
              <label className="flex items-center gap-1.5 text-xs text-emerald-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipStage1WithTattoo}
                  onChange={(e) => {
                    setSkipStage1WithTattoo(e.target.checked);
                    if (e.target.checked) setStage1Effects([]);
                  }}
                />
                Pular a 1ª etapa com a Tatuagem (menos 1 rodada)
              </label>
            )}
          </div>
          {hasMesclar && (
            <p className="text-[11px] text-purple-300">
              Mesclar Elemento ativo: você pode escolher até 2 efeitos elementais mantendo a penalidade única de −1d20.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {COMPLEX_CASTING_STAGE1_OPTIONS.map((opt) => {
              const selected = stage1Effects.includes(opt.id);
              const disabled = (isTattooed && skipStage1WithTattoo) || currentTrackedRound > 1;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleStage1Effect(opt.id)}
                  className={`p-2 rounded-lg border text-left transition cursor-pointer disabled:opacity-40 ${
                    selected
                      ? 'bg-indigo-900/50 border-indigo-400 text-white'
                      : 'bg-zinc-900/80 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.label}</div>
                  <div className="text-[10px] text-zinc-400">{opt.summary}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2ª Etapa — Componentes & Opções */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-3 space-y-2">
            <span className="text-xs font-bold uppercase text-emerald-300 block">
              2ª Etapa — Componentes Ritualísticos
            </span>
            <div className="flex flex-col gap-1.5 text-xs">
              <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
                <input
                  type="radio"
                  name="stage2Mode"
                  checked={stage2Mode === 'normal'}
                  onChange={() => setStage2Mode('normal')}
                />
                Uso normal (sem bônus nem consumo)
              </label>
              <label className="flex items-center gap-2 text-emerald-200 cursor-pointer">
                <input
                  type="radio"
                  name="stage2Mode"
                  disabled={isMedo}
                  checked={stage2Mode === 'consume_component'}
                  onChange={() => {
                    setStage2Mode('consume_component');
                    if (!selectedComponentId && matchingComponents[0]) {
                      setSelectedComponentId(matchingComponents[0].id);
                    }
                  }}
                />
                Consumir Componente de {ritualElement} (+1d20 em Ocultismo)
              </label>
              {stage2Mode === 'consume_component' && (
                <select
                  value={selectedComponentId || matchingComponents[0]?.id || ''}
                  onChange={(e) => setSelectedComponentId(e.target.value)}
                  className="ml-5 px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-white"
                >
                  {matchingComponents.length === 0 ? (
                    <option value="">Nenhum componente de {ritualElement} no inventário</option>
                  ) : (
                    matchingComponents.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name} (x{it.quantity ?? 1})
                      </option>
                    ))
                  )}
                </select>
              )}
              <label className="flex items-center gap-2 text-purple-200 cursor-pointer">
                <input
                  type="radio"
                  name="stage2Mode"
                  disabled={isMedo}
                  checked={stage2Mode === 'consume_catalyst'}
                  onChange={() => {
                    setStage2Mode('consume_catalyst');
                    if (!selectedCatalystId && matchingCatalysts[0]) {
                      setSelectedCatalystId(matchingCatalysts[0].id);
                    }
                  }}
                />
                Consumir Catalisador Ritualístico
              </label>
              {stage2Mode === 'consume_catalyst' && (
                <select
                  value={selectedCatalystId || matchingCatalysts[0]?.id || ''}
                  onChange={(e) => setSelectedCatalystId(e.target.value)}
                  className="ml-5 px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-white"
                >
                  {matchingCatalysts.length === 0 ? (
                    <option value="">Nenhum catalisador compatível no inventário</option>
                  ) : (
                    matchingCatalysts.map((it) => {
                      const t = getCatalystType(it);
                      return (
                        <option key={it.id} value={it.id}>
                          {it.name} ({t ? CATALYST_INFO[t].label : 'Catalisador'})
                        </option>
                      );
                    })
                  )}
                </select>
              )}
            </div>
          </div>

          <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-3 space-y-2.5">
            <span className="text-xs font-bold uppercase text-amber-300 block">
              Ações Extras & Adaptações de Poderes
            </span>
            <div className="flex items-center justify-between text-xs text-zinc-200">
              <span>Ações padrão extras (+2 Ocultismo cada):</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setExtraStandardActions((n) => Math.max(0, n - 1))}
                  className="w-6 h-6 rounded bg-zinc-800 border border-zinc-700 text-white font-bold cursor-pointer"
                >
                  -
                </button>
                <span className="font-mono font-bold w-4 text-center">{extraStandardActions}</span>
                <button
                  type="button"
                  onClick={() => setExtraStandardActions((n) => Math.min(4, n + 1))}
                  className="w-6 h-6 rounded bg-zinc-800 border border-zinc-700 text-white font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
            {hasAcelerar && (
              <label className="flex items-center gap-2 text-xs text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useAcelerarRitual}
                  onChange={(e) => setUseAcelerarRitual(e.target.checked)}
                />
                Acelerar Ritual (+4 PE, menos 1 rodada)
              </label>
            )}
            {hasPoderFlagelo && (
              <label className="flex items-center gap-2 text-xs text-red-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={usePoderDoFlagelo}
                  onChange={(e) => setUsePoderDoFlagelo(e.target.checked)}
                />
                Poder do Flagelo (pagar {params.effectivePeCost * 2} PV no lugar de PE/PD)
              </label>
            )}

            {(canPrepareReaction || canPrepareMartial) && (
              <div className="pt-2 border-t border-zinc-800 flex flex-wrap items-center gap-2">
                <select
                  aria-label="Guardar o ritual"
                  value={prepareMode}
                  onChange={(e) => setPrepareMode(e.target.value as '' | 'reaction' | 'martial_weapon')}
                  className="px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-[11px] text-zinc-200"
                >
                  <option value="">Resolver na hora</option>
                  {canPrepareReaction && <option value="reaction">Guardar para usar como reação</option>}
                  {canPrepareMartial && <option value="martial_weapon">Guardar em uma arma</option>}
                </select>
                {prepareMode === 'martial_weapon' && (
                  <select
                    aria-label="Arma"
                    value={prepareWeaponId || freeWeapons[0]?.id || ''}
                    onChange={(e) => setPrepareWeaponId(e.target.value)}
                    className="px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-[11px] text-zinc-200"
                  >
                    {freeWeapons.length === 0 && <option value="">Nenhuma arma livre</option>}
                    {freeWeapons.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Concentração (OPRPG p. 119) */}
        <div className="bg-zinc-950/70 border border-zinc-800 rounded-xl p-3 flex flex-wrap items-center gap-2 text-xs text-zinc-300">
          <span className="font-bold uppercase text-zinc-400">Concentração</span>
          <select
            aria-label="Motivo do teste"
            value={concKind}
            onChange={(e) => setConcKind(e.target.value as 'hurt' | 'bad' | 'terrible')}
            className="px-2 py-1 rounded bg-zinc-900 border border-zinc-700"
          >
            <option value="hurt">Sofri dano</option>
            <option value="bad">Condição ruim</option>
            <option value="terrible">Condição terrível</option>
          </select>
          {concKind === 'hurt' && (
            <input
              type="number"
              min={1}
              aria-label="Dano sofrido"
              value={concDamage}
              onChange={(e) => setConcDamage(Number(e.target.value) || 1)}
              className="w-16 px-2 py-1 rounded bg-zinc-900 border border-zinc-700"
            />
          )}
          <button
            type="button"
            onClick={() => {
              if (!onConcentration(concDt, activeRitualAbility?.name || 'Ritual')) onClose();
            }}
            className="px-2.5 py-1 rounded-lg bg-indigo-800 hover:bg-indigo-700 text-white font-bold cursor-pointer"
          >
            Testar Vontade (DT {concDt})
          </button>
        </div>

        {/* Resumo 3ª Etapa + Rastreamento por Rodadas */}
        <div className="bg-purple-950/30 border border-purple-700/50 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 text-xs">
            <div className="font-bold text-purple-200">
              3ª Etapa — Invocar Entidade: Ocultismo {ocultismoDice}d20{' '}
              {ocultismoMod >= 0 ? `+${ocultismoMod}` : ocultismoMod} vs{' '}
              <span className="text-amber-300 font-black">DT {params.ocultismoDt}</span>
            </div>
            <div className="text-[11px] text-zinc-400">
              Tempo: <strong>{params.totalRounds} rodadas</strong> (Rodada atual:{' '}
              {currentTrackedRound}/{params.totalRounds}) • Custo:{' '}
              <strong>
                {usePoderDoFlagelo
                  ? `${params.effectivePeCost * 2} PV`
                  : `${params.effectivePeCost} ${pdActive ? 'PD' : 'PE'}`}
              </strong>
              {params.ritualDtBonus > 0 ? ` • +${params.ritualDtBonus} DT do ritual` : ''}
              {params.extraDamageDice > 0 ? ` • +${params.extraDamageDice} dado(s) de dano` : ''}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isLastRound && (
              <button
                type="button"
                onClick={() => handleSaveRoundStep((currentTrackedRound + 1) as 1 | 2 | 3)}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-600 text-xs font-bold cursor-pointer"
              >
                Concluir rodada {currentTrackedRound} de {params.totalRounds}
              </button>
            )}
            <button
              type="button"
              disabled={!isLastRound || Boolean(disasterResult)}
              title={isLastRound ? undefined : 'O teste é feito na última rodada.'}
              onClick={() => handleRollStage3()}
              className="disabled:opacity-40 disabled:cursor-not-allowed px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white border border-purple-400 text-xs font-extrabold shadow cursor-pointer"
            >
              {prepareMode ? 'Rolar Ocultismo e guardar' : 'Rolar Ocultismo e invocar'}
            </button>
          </div>
        </div>

        {localError && (
          <div className="p-2.5 rounded-lg bg-red-950/60 border border-red-700 text-xs text-red-200">
            {localError}
          </div>
        )}

        {/* Resultado de Desastre Paranormal 1d8 se falhou em Ritual Desconhecido */}
        {disasterResult && (
          <div className="bg-red-950/70 border-2 border-red-500 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-black text-red-200">
                Desastre Paranormal (1d8 = {disasterResult.roll}): {disasterResult.resolved.title}
              </h4>
              {!disasterResult.applied && onApplyDisaster && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyDisaster(
                      disasterResult.resolved,
                      activeRitualAbility?.name || 'Ritual Desconhecido'
                    );
                    setDisasterResult((prev) => (prev ? { ...prev, applied: true } : null));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  Aplicar Desastre na Ficha
                </button>
              )}
              {disasterResult.applied && (
                <span className="text-xs font-bold text-emerald-300">Desastre aplicado!</span>
              )}
            </div>
            <p className="text-xs text-red-100">{disasterResult.resolved.description}</p>
          </div>
        )}
      </div>
    </div>
  );
}
