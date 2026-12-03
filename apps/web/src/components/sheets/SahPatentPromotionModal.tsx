import { useEffect, useMemo, useState } from 'react';
import {
  CompendiumEntryData,
  ORDEM_COMPENDIUM_ENTRIES,
  ORDEM_TRAILS,
  OrdemAttributes,
  OrdemElement,
  OrdemSeriesRules,
  OrdemSheetData,
  CharacterAbility,
  RPGItem,
  PATENT_CLASS_VITALS_CONFIG,
  SAH_PATENT_EVOLUTION_TIERS,
  calculateOrdemBasePdMax,
  calculateOrdemBaseVitals,
  checkOrdemPowerRequirements,
  createKnownRitualsKeySet,
  getNextPatentEvolutionTier,
  getPatentEvolutionTier,
  getPatentGraduadoExtraRitualCircle,
  getPatentMaxRitualCircle,
  getPatentOcultistaRitualGainOnPromotion,
  isOrdemGeneralPower,
  isOrdemRitualAlreadyOwned,
  matchesContentSourceFilter,
  resolveEntrySourceId,
} from '@totalrpg/shared';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';
import { ElementBadge, elementChoiceClasses } from '../ui/ElementBadge';
import { ContentSourceFilterBar } from '../ui/ContentSourceFilterBar';

const ATTR_KEYS: Array<keyof OrdemAttributes> = ['agi', 'for', 'int', 'pre', 'vig'];
const ATTR_LABELS: Record<keyof OrdemAttributes, string> = {
  agi: 'Agilidade',
  for: 'Força',
  int: 'Intelecto',
  pre: 'Presença',
  vig: 'Vigor',
};

const OCULTISTA_FEAR_99_RITUAL_MAP: Record<string, string> = {
  conduite: 'ord-rit-canalizar-medo',
  flagelador: 'ord-rit-medo-tangivel',
  graduado: 'ord-rit-conhecendo-medo',
  intuitivo: 'ord-rit-presenca-medo',
  lamina_paranormal: 'ord-rit-lamina-medo',
};

export interface SahPatentPromotionModalProps {
  open: boolean;
  onClose: () => void;
  sheet: OrdemSheetData;
  inventory?: RPGItem[];
  currentBasePvMax?: number;
  compendiumEntries?: CompendiumEntryData[];
  seriesRules?: Partial<OrdemSeriesRules> | null;
  isInCampaign: boolean;
  allowedSources?: string[] | null;
  /** Mestre ou cofre livre: pode promover sem o prestígio mínimo. */
  canOverridePrestige?: boolean;
  attrCap?: (k: keyof OrdemAttributes) => number;
  isAttrBlocked?: (k: keyof OrdemAttributes) => boolean;
  onConfirmPromotion: (
    nextSheetData: OrdemSheetData,
    logSummary: string,
    extraItems?: RPGItem[]
  ) => void;
}

export function SahPatentPromotionModal({
  open,
  onClose,
  sheet,
  inventory = [],
  currentBasePvMax,
  compendiumEntries = [],
  seriesRules,
  isInCampaign,
  allowedSources,
  canOverridePrestige = false,
  attrCap = () => 4,
  isAttrBlocked = () => false,
  onConfirmPromotion,
}: SahPatentPromotionModalProps) {
  const currentTier = getPatentEvolutionTier(sheet.patent);
  const nextTier = getNextPatentEvolutionTier(sheet.patent);

  const clsKey: 'combatente' | 'especialista' | 'ocultista' =
    sheet.characterClass === 'especialista' || sheet.characterClass === 'ocultista'
      ? sheet.characterClass
      : 'combatente';
  const cfg = PATENT_CLASS_VITALS_CONFIG[clsKey];

  const canRaiseAttr = (k: keyof OrdemAttributes) =>
    !isAttrBlocked(k) && (sheet.attributes?.[k] ?? 0) < attrCap(k);
  const lacksPrestige =
    Boolean(nextTier) && (sheet.prestigePoints ?? 0) < (nextTier?.minPrestige ?? 0);

  const [chosenAttr, setChosenAttr] = useState<keyof OrdemAttributes>('agi');
  const [extraIntSkillId, setExtraIntSkillId] = useState<string>('');
  const [chosenPowerId, setChosenPowerId] = useState<string>('');
  const [powerSkillIds, setPowerSkillIds] = useState<string[]>([]);
  const [chosenPowerElement, setChosenPowerElement] = useState<OrdemElement>('Sangue');
  const [powerSearch, setPowerSearch] = useState('');
  const [powerSourceFilter, setPowerSourceFilter] = useState<string[]>([]);
  const [chosenTrailId, setChosenTrailId] = useState<string>(sheet.trail || '');
  const [monstruosoElement, setMonstruosoElement] = useState<OrdemElement>('Sangue');
  const [eliteTrailChoice, setEliteTrailChoice] = useState<65 | 99>(
    sheet.eliteTrailPowerNex === 99 ? 99 : 65
  );
  const [upgradedSkillIds, setUpgradedSkillIds] = useState<string[]>([]);
  const [chosenRitualIds, setChosenRitualIds] = useState<string[]>([]);
  const [ritualSearch, setRitualSearch] = useState('');
  const [ritualSourceFilter, setRitualSourceFilter] = useState<string[]>([]);
  const [adjustPrestigeToMin, setAdjustPrestigeToMin] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    const firstEligibleAttr =
      ATTR_KEYS.find(canRaiseAttr) || 'agi';
    setChosenAttr(firstEligibleAttr);
    setExtraIntSkillId('');
    setChosenPowerId('');
    setPowerSkillIds([]);
    setChosenPowerElement('Sangue');
    setPowerSearch('');
    setPowerSourceFilter([]);
    setChosenTrailId(sheet.trail || '');
    setMonstruosoElement('Sangue');
    setEliteTrailChoice(sheet.eliteTrailPowerNex === 99 ? 99 : 65);
    setUpgradedSkillIds([]);
    setChosenRitualIds([]);
    setRitualSearch('');
    setRitualSourceFilter([]);
    setAdjustPrestigeToMin((sheet.prestigePoints ?? 0) < (nextTier?.minPrestige ?? 0));
    setErrorMsg('');
  }, [open, sheet.patent, sheet.trail, sheet.eliteTrailPowerNex]);

  const pool = useMemo(() => {
    const base = compendiumEntries.length > 0 ? compendiumEntries : ORDEM_COMPENDIUM_ENTRIES;
    return base;
  }, [compendiumEntries]);

  const grantsAttr = Boolean(nextTier?.grantsAttrIncrease);
  const eligibleAttrKeys = ATTR_KEYS.filter(canRaiseAttr);
  const eligibleAttrSignature = eligibleAttrKeys.join(',');

  const previewAttributes = useMemo<OrdemAttributes>(() => {
    const base: OrdemAttributes = {
      agi: sheet.attributes?.agi ?? 1,
      for: sheet.attributes?.for ?? 1,
      int: sheet.attributes?.int ?? 1,
      pre: sheet.attributes?.pre ?? 1,
      vig: sheet.attributes?.vig ?? 1,
    };
    if (grantsAttr && eligibleAttrKeys.includes(chosenAttr)) {
      base[chosenAttr] = Math.min(attrCap(chosenAttr), base[chosenAttr] + 1);
    }
    return base;
  }, [sheet.attributes, grantsAttr, eligibleAttrSignature, chosenAttr]);

  const gainedIntPoint = grantsAttr && chosenAttr === 'int' && eligibleAttrKeys.includes('int');

  const availableUntrainedSkills = useMemo(
    () =>
      (sheet.skills || []).filter(
        (s) => s.trainingDegree === 0
      ),
    [sheet.skills]
  );

  // Trilhas disponíveis (para Agente Especial) ou trilha atual (Oficial / Elite)
  const allowedTrails = useMemo(
    () =>
      ORDEM_TRAILS.filter(
        (t) =>
          t.classId === clsKey &&
          matchesContentSourceFilter(t.sourceId, [], allowedSources, 'ordem-paranormal')
      ),
    [clsKey, allowedSources]
  );

  const effectiveTrailId = useMemo(() => {
    if (nextTier?.rank === 3) {
      if (allowedTrails.some((t) => t.id === chosenTrailId)) return chosenTrailId;
      return allowedTrails[0]?.id || '';
    }
    if (sheet.trail && ORDEM_TRAILS.some((t) => t.id === sheet.trail)) {
      return sheet.trail;
    }
    return allowedTrails.some((t) => t.id === chosenTrailId)
      ? chosenTrailId
      : allowedTrails[0]?.id || '';
  }, [nextTier?.rank, allowedTrails, chosenTrailId, sheet.trail]);

  const activeTrailObj = useMemo(
    () => ORDEM_TRAILS.find((t) => t.id === effectiveTrailId) || null,
    [effectiveTrailId]
  );

  // Grau de Treinamento (Agente Especial -> até Veterano 10; Agente de Elite -> até Expert 15)
  const grantsTraining = Boolean(nextTier?.grantsTrainingUpgrade);
  const maxTrainingTarget = nextTier?.rank === 5 ? 15 : 10;
  const maxTrainingSlots = useMemo(() => {
    if (!grantsTraining) return 0;
    return Math.max(1, cfg.trainingUpgradeBase + Math.max(0, previewAttributes.int));
  }, [grantsTraining, cfg.trainingUpgradeBase, previewAttributes.int]);

  const upgradeableSkills = useMemo(() => {
    if (!grantsTraining) return [];
    const targetDegreeCap = maxTrainingTarget;
    return (sheet.skills || []).filter((s) => {
      // Só perícias já treinadas sobem de grau
      return s.trainingDegree >= 5 && s.trainingDegree < targetDegreeCap;
    });
  }, [grantsTraining, sheet.skills, maxTrainingTarget]);

  const effectiveTrainingCount = Math.min(maxTrainingSlots, upgradeableSkills.length);

  // Poderes de Classe / Gerais / Paranormais
  const previewSheetForReqs = useMemo<OrdemSheetData>(
    () => ({
      ...sheet,
      patent: nextTier?.name || sheet.patent,
      nex: nextTier?.equivalentNex ?? sheet.nex,
      level: nextTier?.equivalentLevel ?? sheet.level,
      attributes: previewAttributes,
      skills: (sheet.skills || []).map((s) =>
        gainedIntPoint && s.id === extraIntSkillId && s.trainingDegree === 0
          ? { ...s, trainingDegree: 5 }
          : s
      ),
    }),
    [sheet, nextTier, previewAttributes, gainedIntPoint, extraIntSkillId]
  );

  // Poderes paranormais pedem exposição de verdade; os de classe, o NEX equivalente da patente
  function getPowerReq(entry: CompendiumEntryData) {
    return checkOrdemPowerRequirements(
      entry,
      entry.category === 'paranormal_power'
        ? { ...previewSheetForReqs, nex: sheet.nex }
        : previewSheetForReqs,
      sheet.abilities || []
    );
  }

  const ownedAbilityNames = useMemo(
    () => new Set((sheet.abilities || []).map((a) => a.name.trim().toLowerCase())),
    [sheet.abilities]
  );

  const possuidoOnlyTranscend =
    clsKey === 'ocultista' && effectiveTrailId === 'possuido' && (nextTier?.rank ?? 0) >= 3;

  const availablePowers = useMemo(() => {
    return pool
      .filter((e) => {
        const src = resolveEntrySourceId(e, 'ordem-paranormal');
        if (!matchesContentSourceFilter(src, powerSourceFilter, allowedSources, 'ordem-paranormal')) {
          return false;
        }
        if (possuidoOnlyTranscend) {
          if (e.category !== 'paranormal_power') return false;
        } else {
          if (e.category !== 'power') return false;
          const req = (e.metadata?.requirements || '').toLowerCase();
          if (!isOrdemGeneralPower(e) && !req.includes('qualquer classe')) {
            if (clsKey === 'combatente') {
              const matches =
                e.id.startsWith('ord-pwr-comb') ||
                e.id.startsWith('sah-pwr-comb') ||
                req.includes('combatente') ||
                (!req.includes('especialista') && !req.includes('ocultista'));
              if (!matches) return false;
            } else if (clsKey === 'especialista') {
              const matches =
                e.id.startsWith('ord-pwr-esp') ||
                e.id.startsWith('sah-pwr-esp') ||
                req.includes('especialista');
              if (!matches) return false;
            } else if (clsKey === 'ocultista') {
              const matches =
                e.id.startsWith('ord-pwr-ocu') ||
                e.id.startsWith('sah-pwr-ocu') ||
                req.includes('ocultista');
              if (!matches) return false;
            }
          }
        }
        const ln = e.name.trim().toLowerCase();
        const isRepeatable =
          ln.includes('treinamento em perícia') ||
          ln.includes('expansão de conhecimento') ||
          ln.includes('aprender ritual') ||
          ln.includes('resistir a');
        if (ownedAbilityNames.has(ln) && !isRepeatable) {
          return false;
        }
        if (powerSearch.trim()) {
          const q = powerSearch.trim().toLowerCase();
          if (
            !e.name.toLowerCase().includes(q) &&
            !(e.description || '').toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [pool, powerSourceFilter, allowedSources, possuidoOnlyTranscend, clsKey, ownedAbilityNames, powerSearch]);

  const selectedPowerEntry = useMemo(
    () => pool.find((e) => e.id === chosenPowerId) || null,
    [pool, chosenPowerId]
  );

  // Treinamento em Perícia: 2 perícias sobem um grau (Veterano a partir de NEX 35, Expert de 70)
  const isSkillTrainingPower = Boolean(
    selectedPowerEntry?.name.trim().toLowerCase().includes('treinamento em perícia')
  );
  const powerSkillCap =
    (nextTier?.equivalentNex ?? 0) >= 70 ? 15 : (nextTier?.equivalentNex ?? 0) >= 35 ? 10 : 5;
  const powerSkillOptions = isSkillTrainingPower
    ? (sheet.skills || []).filter(
        (s) =>
          s.trainingDegree < powerSkillCap &&
          !upgradedSkillIds.includes(s.id) &&
          !(gainedIntPoint && s.id === extraIntSkillId)
      )
    : [];
  const powerSkillCount = Math.min(2, powerSkillOptions.length);
  const validPowerSkillIds = powerSkillIds.filter((id) => powerSkillOptions.some((s) => s.id === id));

  // Rituais de Ocultista (e Graduado)
  const baseOcultistaRitualGain =
    clsKey === 'ocultista' && nextTier
      ? getPatentOcultistaRitualGainOnPromotion(seriesRules, isInCampaign)
      : 0;
  const graduadoCircle =
    clsKey === 'ocultista' && effectiveTrailId === 'graduado' && nextTier
      ? getPatentGraduadoExtraRitualCircle(nextTier.rank)
      : null;
  const graduadoExtraRitual = graduadoCircle ? 1 : 0;
  const totalRitualsToPick = nextTier ? baseOcultistaRitualGain + graduadoExtraRitual : 0;
  const maxAllowedCircle = nextTier ? getPatentMaxRitualCircle(nextTier.name) : 1;

  const learnableRituals = useMemo(() => {
    if (totalRitualsToPick <= 0) return [];
    const knownSet = createKnownRitualsKeySet(sheet.abilities || []);
    return pool
      .filter((e) => {
        if (e.category !== 'spell') return false;
        const circle = e.metadata?.circle ?? 1;
        if (circle > maxAllowedCircle) return false;
        if (isOrdemRitualAlreadyOwned(e, sheet.abilities || [], knownSet)) return false;
        const src = resolveEntrySourceId(e, 'ordem-paranormal');
        return matchesContentSourceFilter(src, [], allowedSources, 'ordem-paranormal');
      })
      .sort((a, b) => (a.metadata?.circle ?? 1) - (b.metadata?.circle ?? 1) || a.name.localeCompare(b.name, 'pt-BR'));
  }, [
    totalRitualsToPick,
    pool,
    maxAllowedCircle,
    sheet.abilities,
    allowedSources,
  ]);

  const availableRituals = useMemo(() => {
    const q = ritualSearch.trim().toLowerCase();
    return learnableRituals.filter(
      (e) =>
        matchesContentSourceFilter(
          resolveEntrySourceId(e, 'ordem-paranormal'),
          ritualSourceFilter,
          allowedSources,
          'ordem-paranormal'
        ) &&
        (!q || e.name.toLowerCase().includes(q) || (e.description || '').toLowerCase().includes(q))
    );
  }, [learnableRituals, ritualSearch, ritualSourceFilter, allowedSources]);

  const currentBasePv = useMemo(
    () =>
      currentBasePvMax ??
      calculateOrdemBaseVitals({
        characterClass: clsKey,
        attributes: sheet.attributes,
        nex: sheet.nex ?? 5,
        originIdOrName: sheet.origin,
        permanentPvSacrificed: sheet.permanentPvSacrificed || 0,
        permanentPeSacrificed: sheet.permanentPeSacrificed || 0,
        patentEvolution: true,
        patent: sheet.patent,
      }).pvMax,
    [currentBasePvMax, clsKey, sheet]
  );

  const currentBasePd = useMemo(
    () => calculateOrdemBasePdMax(sheet, seriesRules, isInCampaign),
    [sheet, seriesRules, isInCampaign]
  );

  // Pré-visualização de PV e PD
  const previewVitals = useMemo(() => {
    if (!nextTier) {
      return { pvMax: currentBasePv, pdMax: currentBasePd };
    }
    const pvRes = calculateOrdemBaseVitals({
      characterClass: clsKey,
      attributes: previewAttributes,
      nex: sheet.nex ?? 5,
      originIdOrName: sheet.origin,
      permanentPvSacrificed: sheet.permanentPvSacrificed || 0,
      permanentPeSacrificed: sheet.permanentPeSacrificed || 0,
      patentEvolution: true,
      patent: nextTier.name,
    });
    const pdRes = calculateOrdemBasePdMax(
      {
        ...sheet,
        patent: nextTier.name,
        attributes: previewAttributes,
      },
      seriesRules,
      isInCampaign
    );
    return { pvMax: pvRes.pvMax, pdMax: pdRes };
  }, [nextTier, clsKey, sheet, previewAttributes, seriesRules, isInCampaign, currentBasePv, currentBasePd]);

  function toggleUpgradedSkill(skillId: string) {
    setUpgradedSkillIds((prev) => {
      if (prev.includes(skillId)) return prev.filter((id) => id !== skillId);
      if (prev.length >= effectiveTrainingCount) return prev;
      return [...prev, skillId];
    });
  }

  function toggleRitual(entryId: string) {
    setChosenRitualIds((prev) => {
      if (prev.includes(entryId)) return prev.filter((id) => id !== entryId);
      if (prev.length >= totalRitualsToPick) return prev;
      return [...prev, entryId];
    });
  }

  function handleConfirm() {
    if (!nextTier) return;
    if (lacksPrestige && !canOverridePrestige) {
      setErrorMsg(`Faltam Pontos de Prestígio: ${nextTier.name} exige ${nextTier.minPrestige} PP.`);
      return;
    }
    if (gainedIntPoint && availableUntrainedSkills.length > 0 && !extraIntSkillId) {
      setErrorMsg('Como aumentou Intelecto em +1, escolha 1 perícia para se tornar Treinado.');
      return;
    }
    if (!chosenPowerId || !selectedPowerEntry) {
      setErrorMsg('Escolha 1 Poder de Classe, Geral ou Paranormal para esta promoção.');
      return;
    }
    const powerReq = getPowerReq(selectedPowerEntry);
    if (!powerReq.met) {
      setErrorMsg(`Esse poder ainda exige: ${powerReq.missing.join(', ')}.`);
      return;
    }
    if (isSkillTrainingPower && validPowerSkillIds.length < powerSkillCount) {
      setErrorMsg(`Escolha ${powerSkillCount} perícia(s) para Treinamento em Perícia.`);
      return;
    }
    if (nextTier.rank === 3 && !effectiveTrailId) {
      setErrorMsg('Escolha sua Trilha ao alcançar Agente Especial.');
      return;
    }
    if (grantsTraining && upgradedSkillIds.length < effectiveTrainingCount) {
      setErrorMsg(
        `Selecione ${effectiveTrainingCount} perícia(s) para o Grau de Treinamento (faltam ${
          effectiveTrainingCount - upgradedSkillIds.length
        }).`
      );
      return;
    }
    if (totalRitualsToPick > 0 && chosenRitualIds.length < Math.min(totalRitualsToPick, learnableRituals.length)) {
      setErrorMsg(`Selecione ${totalRitualsToPick} ritual(is) novo(s) para concluir a promoção.`);
      return;
    }
    const circleOf = (id: string) => learnableRituals.find((r) => r.id === id)?.metadata?.circle ?? 1;
    if (
      graduadoCircle &&
      learnableRituals.some((r) => (r.metadata?.circle ?? 1) === graduadoCircle) &&
      !chosenRitualIds.some((id) => circleOf(id) === graduadoCircle)
    ) {
      setErrorMsg(`Graduado: um dos rituais precisa ser de ${graduadoCircle}º círculo.`);
      return;
    }

    const nextAbilities: CharacterAbility[] = [...(sheet.abilities || [])];
    const nextProficiencies: string[] = [...(sheet.proficiencies || [])];
    const extraItems: RPGItem[] = [];
    let nextTranscended = sheet.transcendedCount || 0;

    // 1. Poder escolhido
    const uid = Math.random().toString(36).slice(2, 7);
    const powNeedsEl = Boolean(selectedPowerEntry.metadata?.requiresElementChoice);
    if (selectedPowerEntry.category === 'paranormal_power') {
      nextTranscended += 1;
    }
    nextAbilities.push({
      id: `pat-${nextTier.id}-${selectedPowerEntry.id}-${uid}`,
      name: powNeedsEl ? `${selectedPowerEntry.name} (${chosenPowerElement})` : selectedPowerEntry.name,
      sourceId: resolveEntrySourceId(selectedPowerEntry, 'ordem-paranormal'),
      category:
        selectedPowerEntry.category === 'paranormal_power' ? 'poder_paranormal' : 'poder',
      cost: selectedPowerEntry.cost,
      element: powNeedsEl ? chosenPowerElement : selectedPowerEntry.metadata?.element,
      description: powNeedsEl
        ? `[Elemento: ${chosenPowerElement}] ${selectedPowerEntry.description}`
        : selectedPowerEntry.description,
      isActive: (selectedPowerEntry.cost ?? 0) === 0,
      modifiers: selectedPowerEntry.modifiers || [],
    });

    // 2. Poder(es) de Trilha desbloqueado(s)
    const trailNexToGrant: number | null =
      nextTier.rank === 3 ? 10 : nextTier.rank === 4 ? 40 : nextTier.rank === 5 ? eliteTrailChoice : null;

    if (activeTrailObj && trailNexToGrant) {
      const tp = activeTrailObj.powers.find((p) => p.nex === trailNexToGrant);
      const abId = `trail-${activeTrailObj.id}-${trailNexToGrant}`;
      if (tp && !nextAbilities.some((a) => a.id === abId)) {
        nextAbilities.push({
          id: abId,
          name: `Trilha ${
            activeTrailObj.id === 'monstruoso'
              ? `${activeTrailObj.name} de ${monstruosoElement}`
              : activeTrailObj.name
          } (${tp.nex}%): ${tp.name}`,
          category: 'classe',
          cost: tp.cost,
          description: tp.description,
          isActive: tp.cost === 0 || (tp.modifiers || []).length > 0,
          ...(activeTrailObj.id === 'monstruoso' && trailNexToGrant === 10
            ? { chosenElement: monstruosoElement }
            : {}),
          modifiers: tp.modifiers || [],
        });
      }
      if (
        activeTrailObj.id === 'atirador_elite' &&
        !nextProficiencies.some((p) => p.toLowerCase().includes('balas longas'))
      ) {
        nextProficiencies.push('Armas de fogo (balas longas)');
      }
      if (
        activeTrailObj.id === 'graduado' &&
        trailNexToGrant === 40 &&
        !inventory.some((it) => it.id === 'item-grimorio-ritualistico') &&
        !extraItems.some((it) => it.id === 'item-grimorio-ritualistico')
      ) {
        extraItems.push({
          id: 'item-grimorio-ritualistico',
          name: 'Grimório Ritualístico',
          slots: 1,
          quantity: 1,
          category: 0,
          description:
            'Grimório especial de Ocultista Graduado (40%): armazena rituais extras até seu Intelecto.',
        });
      }
      if (clsKey === 'ocultista' && trailNexToGrant === 99) {
        const fearRitId = OCULTISTA_FEAR_99_RITUAL_MAP[activeTrailObj.id];
        // As entradas do banco têm outros ids: o catálogo fixo garante o ritual
        const r99 = fearRitId
          ? pool.find((e) => e.id === fearRitId) ||
            ORDEM_COMPENDIUM_ENTRIES.find((e) => e.id === fearRitId)
          : undefined;
        if (
          r99 &&
          !nextAbilities.some(
            (a) => a.category === 'ritual' && a.name.toLowerCase() === r99.name.toLowerCase()
          )
        ) {
          nextAbilities.push({
            id: `rit-pat99-${r99.id}`,
            name: r99.name,
            category: 'ritual',
            cost: r99.cost,
            element: 'Medo',
            description: r99.description,
            damageFormula: r99.metadata?.damageFormula,
            isActive: false,
            modifiers: r99.modifiers || [],
          });
        }
      }
    }

    // 3. Rituais escolhidos
    for (const rId of chosenRitualIds) {
      const rEntry = pool.find((e) => e.id === rId);
      if (!rEntry) continue;
      nextAbilities.push({
        id: `rit-pat-${nextTier.id}-${rEntry.id}-${Math.random().toString(36).slice(2, 6)}`,
        name: rEntry.name,
        sourceId: resolveEntrySourceId(rEntry, 'ordem-paranormal'),
        category: 'ritual',
        cost: rEntry.cost,
        element: rEntry.metadata?.element,
        description: rEntry.description,
        damageFormula: rEntry.metadata?.damageFormula,
        isActive: false,
        modifiers: rEntry.modifiers || [],
      });
    }

    // 4. Perícias (+1 INT e Grau de Treinamento)
    const upgradeSet = new Set(upgradedSkillIds);
    const nextSkills = (sheet.skills || []).map((s) => {
      let deg = s.trainingDegree;
      if (gainedIntPoint && s.id === extraIntSkillId && deg === 0) {
        deg = 5;
      }
      if (isSkillTrainingPower && validPowerSkillIds.includes(s.id)) {
        deg = Math.min(powerSkillCap, deg + 5) as typeof deg;
      }
      if (upgradeSet.has(s.id) && deg >= 5) {
        if (deg < 10) deg = 10;
        else if (deg < 15 && maxTrainingTarget >= 15) deg = 15;
      }
      return deg === s.trainingDegree ? s : { ...s, trainingDegree: deg };
    });

    const nextSheet: OrdemSheetData = {
      ...sheet,
      patent: nextTier.name,
      prestigePoints: adjustPrestigeToMin
        ? Math.max(sheet.prestigePoints ?? 0, nextTier.minPrestige)
        : sheet.prestigePoints ?? 0,
      trail: effectiveTrailId || sheet.trail,
      eliteTrailPowerNex: nextTier.rank === 5 ? eliteTrailChoice : sheet.eliteTrailPowerNex,
      attributes: previewAttributes,
      skills: nextSkills,
      abilities: nextAbilities,
      proficiencies: nextProficiencies,
      transcendedCount: nextTranscended,
    };

    const parts = [
      `Promovido para ${nextTier.name}`,
      `Poder: ${selectedPowerEntry.name}`,
    ];
    if (grantsAttr) parts.push(`+1 ${ATTR_LABELS[chosenAttr]}`);
    if (activeTrailObj && trailNexToGrant) {
      parts.push(`Trilha ${activeTrailObj.name} (${trailNexToGrant}%)`);
    }
    if (chosenRitualIds.length > 0) parts.push(`+${chosenRitualIds.length} ritual(is)`);

    onConfirmPromotion(nextSheet, parts.join(' • '), extraItems);
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="xl"
      title={
        nextTier
          ? `Promover Patente: ${currentTier.name} → ${nextTier.name}`
          : 'Patente Máxima Alcançada'
      }
      description="Evolução por Patentes (SaH p. 108–112) • Progressão por mérito da Ordem"
      headerAside={
        nextTier ? (
          <span className="px-2.5 py-1 rounded-full bg-amber-950/70 border border-amber-500/40 text-amber-200 text-xs font-bold">
            Limite {nextTier.pdLimit} PD/turno • Recup. {nextTier.recoveryBase}
          </span>
        ) : undefined
      }
      footer={
        nextTier ? (
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="text-xs text-red-400 font-medium">{errorMsg}</div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-zinc-950 text-xs font-extrabold cursor-pointer flex items-center gap-1.5"
              >
                <Icon name="check" size={14} /> Confirmar Promoção para {nextTier.name}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex justify-end w-full">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )
      }
    >
      {!nextTier ? (
        <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-zinc-300">
          Você já atingiu a patente máxima ({SAH_PATENT_EVOLUTION_TIERS[4].name}).
        </div>
      ) : (
        <div className="space-y-5">
          {/* 1. Resumo de Patente & Vitais */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-zinc-900/90 border border-zinc-800">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">
                Nova Patente
              </div>
              <div className="text-sm font-extrabold text-amber-300 mt-0.5">{nextTier.name}</div>
              <div className="text-[11px] text-zinc-400">
                Crédito {nextTier.creditLimit} • Nível eq. {nextTier.equivalentLevel}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-900/90 border border-zinc-800">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">
                PV Máximo Base
              </div>
              <div className="text-sm font-extrabold text-emerald-300 mt-0.5">
                {currentBasePv} → {previewVitals.pvMax}
              </div>
              <div className="text-[11px] text-zinc-400">
                +{Math.max(0, previewVitals.pvMax - currentBasePv)} PV
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-900/90 border border-zinc-800">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">
                PD Máximo Base
              </div>
              <div className="text-sm font-extrabold text-violet-300 mt-0.5">
                {currentBasePd} → {previewVitals.pdMax}
              </div>
              <div className="text-[11px] text-zinc-400">
                Limite {nextTier.pdLimit} PD/turno
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-900/90 border border-zinc-800">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">
                Interlúdio & Rituais
              </div>
              <div className="text-sm font-extrabold text-sky-300 mt-0.5">
                Recup. {nextTier.recoveryBase} • {nextTier.maxCircle}º Círculo
              </div>
              <div className="text-[11px] text-zinc-400">
                Prestígio mín.: {nextTier.minPrestige} PP
              </div>
            </div>
          </div>

          {lacksPrestige && !canOverridePrestige && (
            <p className="p-2.5 rounded-lg bg-amber-950/30 border border-amber-500/30 text-xs text-amber-200">
              Você tem {sheet.prestigePoints ?? 0} de {nextTier.minPrestige} PP. Só o Mestre pode
              promover antes disso.
            </p>
          )}
          {lacksPrestige && canOverridePrestige && (
            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-950/30 border border-amber-500/30 text-xs text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={adjustPrestigeToMin}
                onChange={(e) => setAdjustPrestigeToMin(e.target.checked)}
                className="accent-amber-500"
              />
              <span>
                Ajustar Pontos de Prestígio para o mínimo da patente ({sheet.prestigePoints ?? 0} →{' '}
                {nextTier.minPrestige} PP). Desmarque se for promoção especial do Mestre.
              </span>
            </label>
          )}

          {/* 2. Aumento de Atributo (+1 em Operador e Oficial de Operações) */}
          {grantsAttr && (
            <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  1. Aumento de Atributo (+1 até o limite)
                </h4>
                <span className="text-[11px] text-zinc-400">
                  Concedido em {nextTier.name}
                </span>
              </div>
              {eligibleAttrKeys.length === 0 ? (
                <p className="text-xs text-zinc-400">
                  Nenhum atributo pode subir (limite da regra ou da idade).
                </p>
              ) : (
                <div className="grid grid-cols-5 gap-2">
                  {ATTR_KEYS.map((k) => {
                    const val = sheet.attributes?.[k] ?? 0;
                    const maxed = !canRaiseAttr(k);
                    const active = chosenAttr === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        disabled={maxed}
                        onClick={() => setChosenAttr(k)}
                        className={`p-2 rounded-lg border text-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          active
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        <div className="text-[10px] font-bold uppercase">{k}</div>
                        <div className="text-sm font-extrabold">
                          {val} {active && !maxed ? `→ ${val + 1}` : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {gainedIntPoint && availableUntrainedSkills.length > 0 && (
                <div className="pt-2 border-t border-zinc-800">
                  <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                    +1 Intelecto concede treinamento em 1 perícia adicional:
                  </label>
                  <select
                    value={extraIntSkillId}
                    onChange={(e) => setExtraIntSkillId(e.target.value)}
                    className="w-full sm:w-72 bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="">Selecione a nova perícia treinada...</option>
                    {availableUntrainedSkills.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* 3. Trilha / Escolha 65% vs 99% */}
          {nextTier.trailStage && (
            <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  {nextTier.rank === 3
                    ? 'Escolha de Trilha (1º Poder — 10%)'
                    : nextTier.rank === 4
                    ? '2º Poder de Trilha (40%)'
                    : 'Agente de Elite: 3º (65%) OU 4º Poder da Trilha (99%)'}
                </h4>
              </div>

              {nextTier.rank === 3 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {allowedTrails.map((t) => {
                    const p10 = t.powers.find((p) => p.nex === 10);
                    const active = effectiveTrailId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setChosenTrailId(t.id)}
                        className={`text-left p-2.5 rounded-lg border transition cursor-pointer ${
                          active
                            ? 'bg-sky-500/15 border-sky-400 text-white'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        <div className="text-xs font-bold">{t.name}</div>
                        {p10 && (
                          <div className="text-[11px] text-zinc-400 line-clamp-2 mt-0.5">
                            <strong>{p10.name}:</strong> {p10.description}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTrailObj && nextTier.rank === 3 && activeTrailObj.id === 'monstruoso' && (
                <div className="pt-2">
                  <div className="text-[11px] text-zinc-300 font-semibold mb-1.5">
                    Elemento de Monstruoso:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['Sangue', 'Morte', 'Conhecimento', 'Energia'] as const).map((el) => (
                      <button
                        key={el}
                        type="button"
                        onClick={() => setMonstruosoElement(el)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${elementChoiceClasses(
                          el,
                          monstruosoElement === el
                        )}`}
                      >
                        {el}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeTrailObj && nextTier.rank === 4 && (
                <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800">
                  {(() => {
                    const p40 = activeTrailObj.powers.find((p) => p.nex === 40);
                    return p40 ? (
                      <>
                        <div className="text-xs font-bold text-sky-200">
                          {activeTrailObj.name} (40%): {p40.name}
                        </div>
                        <p className="text-[11px] text-zinc-400 mt-1">{p40.description}</p>
                      </>
                    ) : (
                      <span className="text-xs text-zinc-400">
                        Trilha selecionada: {activeTrailObj.name}
                      </span>
                    );
                  })()}
                </div>
              )}

              {activeTrailObj && nextTier.rank === 5 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {([65, 99] as const).map((nexStep) => {
                    const tp = activeTrailObj.powers.find((p) => p.nex === nexStep);
                    const active = eliteTrailChoice === nexStep;
                    return (
                      <button
                        key={nexStep}
                        type="button"
                        onClick={() => setEliteTrailChoice(nexStep)}
                        className={`text-left p-3 rounded-lg border transition cursor-pointer ${
                          active
                            ? 'bg-sky-500/20 border-sky-400 text-white'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-sky-200">
                            {nexStep === 65 ? '3º Poder da Trilha (65%)' : '4º Poder da Trilha (99%)'}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700">
                            {nexStep}%
                          </span>
                        </div>
                        {tp && (
                          <div className="text-[11px] text-zinc-400 mt-1">
                            <strong className="text-zinc-200">{tp.name}:</strong>{' '}
                            <span className="line-clamp-3">{tp.description}</span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 4. Grau de Treinamento (Agente Especial & Agente de Elite) */}
          {grantsTraining && (
            <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Grau de Treinamento (até +{maxTrainingTarget}{' '}
                  {nextTier.rank === 5 ? 'Expert' : 'Veterano'})
                </h4>
                <span className="text-xs font-bold text-emerald-200">
                  {upgradedSkillIds.length} / {effectiveTrainingCount} selecionada(s)
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 max-h-48 overflow-y-auto pr-1">
                {upgradeableSkills.map((sk) => {
                  const selected = upgradedSkillIds.includes(sk.id);
                  const curDeg =
                    gainedIntPoint && sk.id === extraIntSkillId && sk.trainingDegree === 0
                      ? 5
                      : sk.trainingDegree;
                  const nextDeg = curDeg < 5 ? 5 : curDeg < 10 ? 10 : 15;
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      onClick={() => toggleUpgradedSkill(sk.id)}
                      className={`text-left px-2.5 py-1.5 rounded-lg border text-xs transition cursor-pointer ${
                        selected
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      <div className="font-semibold truncate">{sk.name}</div>
                      <div className="text-[10px] text-zinc-400">
                        +{curDeg} → +{nextDeg}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. Poder de Classe / Geral / Paranormal */}
          <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-violet-300">
                Poder de Classe / Geral / Paranormal (Nível eq. {nextTier.equivalentLevel} • NEX eq.{' '}
                {nextTier.equivalentNex}%)
              </h4>
              <input
                type="text"
                value={powerSearch}
                onChange={(e) => setPowerSearch(e.target.value)}
                placeholder="Buscar poder..."
                className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1 text-xs text-white w-48"
              />
            </div>
            <ContentSourceFilterBar
              system="ordem-paranormal"
              selectedSources={powerSourceFilter}
              onChange={setPowerSourceFilter}
              allowedSources={allowedSources}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
              {availablePowers.map((pow) => {
                const req = getPowerReq(pow);
                const selected = chosenPowerId === pow.id;
                return (
                  <button
                    key={pow.id}
                    type="button"
                    disabled={!req.met}
                    onClick={() => {
                      setChosenPowerId(pow.id);
                      setPowerSkillIds([]);
                    }}
                    className={`text-left p-2.5 rounded-lg border transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      selected
                        ? 'bg-violet-500/20 border-violet-400 text-white'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-bold truncate">{pow.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 shrink-0">
                        {pow.category === 'paranormal_power' ? 'Paranormal' : 'Poder'}
                      </span>
                    </div>
                    {!req.met && (
                      <div className="text-[10px] text-amber-400 mt-0.5">
                        Falta: {req.missing.join(', ')}
                      </div>
                    )}
                    <p className="text-[11px] text-zinc-400 line-clamp-2 mt-0.5">
                      {pow.description}
                    </p>
                  </button>
                );
              })}
            </div>
            {isSkillTrainingPower && powerSkillCount > 0 && (
              <div className="pt-2 border-t border-zinc-800 space-y-1.5">
                <span className="text-xs text-zinc-300 font-semibold">
                  Perícias do Treinamento ({validPowerSkillIds.length}/{powerSkillCount}):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {powerSkillOptions.map((s) => {
                    const on = validPowerSkillIds.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          setPowerSkillIds(
                            on
                              ? validPowerSkillIds.filter((id) => id !== s.id)
                              : validPowerSkillIds.length < powerSkillCount
                              ? [...validPowerSkillIds, s.id]
                              : validPowerSkillIds
                          )
                        }
                        className={`px-2 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                          on
                            ? 'bg-violet-500/20 border-violet-400 text-white'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                        }`}
                      >
                        {s.name} (+{s.trainingDegree})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {selectedPowerEntry?.metadata?.requiresElementChoice && (
              <div className="pt-2 border-t border-zinc-800 flex flex-wrap items-center gap-2">
                <span className="text-xs text-zinc-300 font-semibold">Elemento do Poder:</span>
                {(['Sangue', 'Morte', 'Conhecimento', 'Energia'] as const).map((el) => (
                  <button
                    key={el}
                    type="button"
                    onClick={() => setChosenPowerElement(el)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${elementChoiceClasses(
                      el,
                      chosenPowerElement === el
                    )}`}
                  >
                    {el}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 6. Rituais de Ocultista / Graduado */}
          {totalRitualsToPick > 0 && (
            <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-fuchsia-300">
                  Novos Rituais (até {maxAllowedCircle}º Círculo) —{' '}
                  {chosenRitualIds.length} / {totalRitualsToPick}
                </h4>
                <input
                  type="text"
                  value={ritualSearch}
                  onChange={(e) => setRitualSearch(e.target.value)}
                  placeholder="Buscar ritual..."
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1 text-xs text-white w-48"
                />
              </div>
              <ContentSourceFilterBar
                system="ordem-paranormal"
                selectedSources={ritualSourceFilter}
                onChange={setRitualSourceFilter}
                allowedSources={allowedSources}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                {availableRituals.map((rit) => {
                  const selected = chosenRitualIds.includes(rit.id);
                  return (
                    <button
                      key={rit.id}
                      type="button"
                      onClick={() => toggleRitual(rit.id)}
                      className={`text-left p-2.5 rounded-lg border transition cursor-pointer ${
                        selected
                          ? 'bg-fuchsia-500/20 border-fuchsia-400 text-white'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold truncate">
                          {rit.name} ({rit.metadata?.circle ?? 1}º)
                        </span>
                        <ElementBadge element={rit.metadata?.element} />
                      </div>
                      <p className="text-[11px] text-zinc-400 line-clamp-2 mt-0.5">
                        {rit.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
