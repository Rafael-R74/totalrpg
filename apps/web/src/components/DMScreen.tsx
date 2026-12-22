import { useState, useEffect, useRef } from 'react';
import {
  SystemId,
  SheetPermissions,
  DiceRollResult,
  CompendiumEntryData,
  ActiveCondition,
  SceneEffect,
  OrdemAttributes,
  SceneTableApplyPreset,
  buildOrdemAttributeSkillBonusModifiers,
  matchesContentSourceFilter,
  rollPresetRounds,
  tickHorrorRound,
  removeSceneEndingConditions,
  hasHorrorRoundTimers,
  TRAUMA_ATTRIBUTE_BY_D6,
  CharacterAbility,
  RPGItem,
  VitalBar,
  PreparedAttack,
  CampaignThreat,
  CampaignMerchant,
  StickyPostIt,
  MonitorDirectorState,
  calculateActiveBonuses,
  SessionActivityCategory,
  SessionActivityLogEntry,
  CharacterLivePatch,
  resolveTempVitalMax,
  applyZeroHpRule,
  currentPvOf,
  hasDyingCondition,
  isDyingCondition,
  isUnconsciousCondition,
  hasApegoAngustiado,
  dyingTurnsOf,
  deathAtOf,
  DYING_TURNS_TO_DIE,
  getDyingTurnsToDie,
  OrdemSeriesRules,
  countActiveSeriesRules,
  resolveOrdemPdState,
  isPdBelowHalf,
  applyPdLoss,
  clampPdCurrent,
  getEffectiveClassProgressionNex,
  getOrdemDiceRollCount,
  applyPdSpend,
  applyPdMentalDamage,
  applyPdRecovery,
  rollInjuryAttribute1d6,
  INJURY_ATTRIBUTE_LABELS,
  OrdemDebilitatingInjury,
  OrdemPermanentLesao,
  computeNarrativeInitiative,
  getLockedPreparedRitualsPe,
  isComplexCastingActive,
  isNonLethalMadnessActive,
  computeNarrativeAverageDamage,
  parseCritMultiplierFromRange,
  SAH_DISTANCE_ZONES_7,
  SAH_NARRATIVE_ZONES_4,
  ResoluteInspirationEntry,
  isNarrativeCombatActive,
  isPlayingWithoutMapActive,
  isResoluteInspirationActive,
  isDeterminationPointsActive,
  isPatentEvolutionActive,
  OrdemSheetData,
  SAH_MISSION_PRESTIGE_EVENTS,
  computeMissionPrestigeDelta,
  getNextPatentEvolutionTier,
} from '@totalrpg/shared';
import {
  DMScreenCampaignData,
  DMScreenCharacter,
  fetchDMScreenData,
  updateCampaignPermissions,
  updateCampaignSeriesRules,
  updateCampaignDMData,
  updateCharacter,
  fetchCompendium,
  removeCharacterFromCampaign
} from '../services/api';
import { BestiaryManager } from './dm/BestiaryManager';
import { HorrorSceneDirector } from './dm/HorrorSceneDirector';
import { SeriesRulesDialog } from './dm/SeriesRulesDialog';
import { ProgressionGrantsDialog } from './dm/ProgressionGrantsDialog';
import { FreeEditDialog } from './dm/FreeEditDialog';
import { LootAndMerchantsManager, CampaignStoredItem } from './dm/LootAndMerchantsManager';
import { NotesAndPostItsManager, FloatingPostItsLayer } from './dm/NotesAndPostItsManager';
import { MonitorDirectorPanel } from './dm/MonitorPanel';
import { DyingTracker } from './ui/DyingTracker';
import { RequestInitiativeDialog, ManualInitiativeDialog } from './dm/InitiativeDialogs';
import { TempVitalBar } from './TempVitalBar';
import { ResoluteInspirationPanel } from './sheets/SahOptionalRulesPanels';
import { useTheme } from '../theme/themeEngine';

import { Icon } from './ui/Icon';
export interface CombatantEntry {
  id: string;
  characterId?: string;
  name: string;
  imageUrl?: string;
  initiative: number;
  isNPC: boolean;
  hpCurrent?: number;
  hpMax?: number;
  vd?: number;
  element?: string;
  defense?: number;
  resistances?: string;
  vulnerabilities?: string;
  attacks?: PreparedAttack[];
  attackName?: string;
  attackDice?: number;
  attackBonus?: number;
  damageFormula?: string;
}

interface DMScreenProps {
  campaignId: string;
  /** Admin pode trocar também a imagem padrão das criaturas do Bestiário */
  isAdmin?: boolean;
  rollHistory: DiceRollResult[];
  liveActivityLog?: SessionActivityLogEntry[];
  onClearRolls: () => void;
  onClearActivityLog?: () => void;
  onLogActivity?: (
    entry: Omit<SessionActivityLogEntry, 'id' | 'timestamp' | 'createdAt' | 'campaignId'> & {
      campaignId?: string;
    }
  ) => void;
  onInspectCharacter: (characterId: string) => void;
  onRollDice: (
    characterName: string,
    system: SystemId,
    label: string,
    count: number,
    sides: number,
    modifier: number,
    isSecret?: boolean,
    isInitiativeRoll?: boolean,
    characterId?: string,
    extraDice?: Array<{ count: number; sides: number; label: string }>
  ) => void;
  onBroadcastPermissions: (permissions: SheetPermissions) => void;
  onBroadcastCharacterSync: (characterId: string) => void;
  onBroadcastCharacterPatch?: (
    patch: Omit<CharacterLivePatch, 'campaignId' | 'patchTimestamp'>
  ) => void;
  onBroadcastBatchCharacterPatch?: (
    patches: Array<Omit<CharacterLivePatch, 'campaignId' | 'patchTimestamp'>>
  ) => void;
  /** Sem lista: todos os jogadores. Com lista: só esses personagens rolam. */
  onRequestPlayersInitiative: (characterIds?: string[]) => void;
  onSharePostIt: (postIt: StickyPostIt, action: 'show' | 'hide') => void;
  onNotifyItemGiven: (targetCharacterId: string, item: RPGItem, attack?: PreparedAttack) => void;
  lastUpdatedCharSignal: { characterId: string; timestamp: number } | null;
  lastInitiativeSubmission: {
    characterId: string;
    characterName: string;
    initiative: number;
    timestamp: number;
  } | null;
  dismissedPostItSignal: { postItId: string; characterId: string; timestamp: number } | null;
  onSyncSecondMonitor: (
    director: MonitorDirectorState,
    combatState: { combatants: CombatantEntry[]; currentTurnIndex: number; roundNumber: number },
    merchants: CampaignMerchant[],
    postIts: StickyPostIt[]
  ) => void;
  onBroadcastSceneEnd?: () => void;
  /** Avisa a TV para limpar o que é só dela (rolagens, destaques, janelas abertas) */
  onResetSecondMonitor?: () => void;
}

function parseFormula(formula: string): { count: number; sides: number; modifier: number } {
  const clean = formula.toLowerCase().replace(/\s+/g, '');
  const match = clean.match(/^(\d+)d(\d+)([+-]\d+)?$/);
  if (!match) return { count: 1, sides: 6, modifier: 0 };
  return {
    count: parseInt(match[1], 10),
    sides: parseInt(match[2], 10),
    modifier: match[3] ? parseInt(match[3], 10) : 0,
  };
}

const ACTIVITY_CATEGORY_META: Record<
  SessionActivityCategory,
  { icon: string; label: string; badgeClass: string }
> = {
  ability: {
    icon: 'sparkles',
    label: 'Poder / Ritual',
    badgeClass: 'bg-purple-950/70 text-purple-300 border-purple-700/60',
  },
  inventory: {
    icon: 'backpack',
    label: 'Equipamento',
    badgeClass: 'bg-blue-950/70 text-blue-300 border-blue-700/60',
  },
  consumable: {
    icon: 'flask',
    label: 'Consumível',
    badgeClass: 'bg-amber-950/70 text-amber-300 border-amber-700/60',
  },
  transfer: {
    icon: 'handshake',
    label: 'Troca / Entrega',
    badgeClass: 'bg-cyan-950/70 text-cyan-300 border-cyan-700/60',
  },
  vital: {
    icon: 'heart',
    label: 'Vital',
    badgeClass: 'bg-red-950/70 text-red-300 border-red-700/60',
  },
  condition: {
    icon: 'sangue',
    label: 'Condição / Cena',
    badgeClass: 'bg-rose-950/70 text-rose-300 border-rose-700/60',
  },
  interlude: {
    icon: 'moon',
    label: 'Interlúdio',
    badgeClass: 'bg-indigo-950/70 text-indigo-300 border-indigo-700/60',
  },
  progression: {
    icon: 'trending',
    label: 'Evolução',
    badgeClass: 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60',
  },
  system: {
    icon: 'shield',
    label: 'Mesa',
    badgeClass: 'bg-zinc-900 text-zinc-300 border-zinc-700',
  },
};

const ACTIVITY_TONE_CLASSES: Record<NonNullable<SessionActivityLogEntry['tone']>, string> = {
  neutral: 'bg-zinc-950 border-zinc-800',
  info: 'bg-blue-950/20 border-blue-800/50',
  success: 'bg-emerald-950/20 border-emerald-800/50',
  warning: 'bg-amber-950/20 border-amber-800/50',
  danger: 'bg-red-950/25 border-red-800/60',
  purple: 'bg-purple-950/25 border-purple-800/60',
};

function mergeActivityLogs(
  primary: SessionActivityLogEntry[],
  secondary: SessionActivityLogEntry[]
): SessionActivityLogEntry[] {
  const byId = new Map<string, SessionActivityLogEntry>();
  for (const item of [...primary, ...secondary]) {
    if (item && item.id && !byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 250);
}

export function DMScreen({
  campaignId,
  isAdmin = false,
  rollHistory,
  liveActivityLog = [],
  onClearRolls,
  onClearActivityLog,
  onLogActivity,
  onInspectCharacter,
  onRollDice,
  onBroadcastPermissions,
  onBroadcastCharacterSync,
  onBroadcastCharacterPatch,
  onBroadcastBatchCharacterPatch,
  onRequestPlayersInitiative,
  onSharePostIt,
  onNotifyItemGiven,
  lastUpdatedCharSignal,
  lastInitiativeSubmission,
  dismissedPostItSignal,
  onSyncSecondMonitor,
  onBroadcastSceneEnd,
  onResetSecondMonitor,
}: DMScreenProps) {
  const { setActiveSystem } = useTheme();
  const [campaign, setCampaign] = useState<DMScreenCampaignData | null>(null);
  const [compendiumEntries, setCompendiumEntries] = useState<CompendiumEntryData[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Trava que impede sobrescrever o banco SQLite antes do carregamento inicial terminar
  const isHydratedRef = useRef(false);
  const latestCampaignRef = useRef<DMScreenCampaignData | null>(null);
  latestCampaignRef.current = campaign;
  const pendingCharVitalSaveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const inFlightCharVitalSavesRef = useRef<Record<string, number>>({});
  const charMutationVersionRef = useRef<Record<string, number>>({});
  const recentRemotePatchAtRef = useRef<Record<string, number>>({});
  const recentBatchPatchAtRef = useRef<number>(0);
  const reloadDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [activeDMTab, setActiveDMTab] = useState<
    'table' | 'bestiary' | 'horror' | 'loot' | 'notes' | 'monitor' | 'activity'
  >('table');
  const [sessionActivityLog, setSessionActivityLog] = useState<SessionActivityLogEntry[]>([]);
  const [rightPanelFeedTab, setRightPanelFeedTab] = useState<'activity' | 'rolls'>('activity');
  const [quickActivityFilter, setQuickActivityFilter] = useState<'all' | 'vital' | 'ability' | 'items'>('all');
  const [fullLogCategoryFilter, setFullLogCategoryFilter] = useState<'all' | SessionActivityCategory>('all');
  const [fullLogCharFilter, setFullLogCharFilter] = useState<string>('ALL');
  const [fullLogSearch, setFullLogSearch] = useState<string>('');
  const [initiativeDialog, setInitiativeDialog] = useState<'request' | 'manual' | null>(null);
  const [conditionPickerCharId, setConditionPickerCharId] = useState<string | null>(null);
  const [initFeedback, setInitFeedback] = useState('');
  const [sceneEndToast, setSceneEndToast] = useState('');
  const [isDMInterludeModalOpen, setIsDMInterludeModalOpen] = useState(false);
  const [isSeriesRulesModalOpen, setIsSeriesRulesModalOpen] = useState(false);
  const [isProgressionModalOpen, setIsProgressionModalOpen] = useState(false);
  const [isFreeEditModalOpen, setIsFreeEditModalOpen] = useState(false);
  const [isSavingSeriesRules, setIsSavingSeriesRules] = useState(false);
  const [missionCaseSolved, setMissionCaseSolved] = useState(false);
  const [missionExtraClues, setMissionExtraClues] = useState(0);
  const [missionInnocentDeaths, setMissionInnocentDeaths] = useState(0);
  const [missionPartyDeaths, setMissionPartyDeaths] = useState(0);
  const [missionManualDelta, setMissionManualDelta] = useState(0);
  const [isApplyingMissionPrestige, setIsApplyingMissionPrestige] = useState(false);
  const [dmInterludeMode, setDmInterludeMode] = useState<'all' | 'individual'>('all');
  const [dmInterludeGlobalComfort, setDmInterludeGlobalComfort] = useState<0.5 | 1 | 2 | 3>(1);
  const [dmInterludePerCharComfort, setDmInterludePerCharComfort] = useState<
    Record<string, 0 | 0.5 | 1 | 2 | 3>
  >({});

  // Estados sincronizados com o Banco de Dados SQLite (Etapa 4D)
  const [combatants, setCombatants] = useState<CombatantEntry[]>([]);
  const [currentTurnIndex, setCurrentTurnIndex] = useState<number>(0);
  const [roundNumber, setRoundNumber] = useState<number>(1);
  const [threats, setThreats] = useState<CampaignThreat[]>([]);
  const [campaignItems, setCampaignItems] = useState<CampaignStoredItem[]>([]);
  const [merchants, setMerchants] = useState<CampaignMerchant[]>([]);
  const [dmNotes, setDmNotes] = useState<string>('');
  const [postIts, setPostIts] = useState<StickyPostIt[]>([]);
  const [monitorDirector, setMonitorDirector] = useState<MonitorDirectorState>({
    showCombatTracker: true,
    enemyHpVisibility: 'narrative',
    activeMerchantId: null,
    activeProjection: null,
    sceneTitle: '',
    sceneSubtitle: '',
    backgroundUrl: '',
    handoutTitle: '',
    handoutImageUrl: '',
    handoutText: '',
  });

  const [isSecretRoll, setIsSecretRoll] = useState(false);
  const [dmRollLabel, setDmRollLabel] = useState('Teste de Ameaça / NPC');
  const [dmDiceCount, setDmDiceCount] = useState(1);
  const [dmDiceSides, setDmDiceSides] = useState(20);
  const [dmDiceMod, setDmDiceMod] = useState(0);

  async function loadScreenData(silent = false) {
    if (!silent) setIsLoading(true);
    try {
      const data = await fetchDMScreenData(campaignId);
      setCampaign((prev) => {
        if (!silent || !prev) return data;
        const localById = new Map(prev.characters.map((c) => [c.id, c]));
        return {
          ...data,
          characters: data.characters.map((serverChar) => {
            const hasPendingLocal =
              Boolean(pendingCharVitalSaveTimersRef.current[serverChar.id]) ||
              (inFlightCharVitalSavesRef.current[serverChar.id] || 0) > 0;
            if (!hasPendingLocal) return serverChar;
            const localChar = localById.get(serverChar.id);
            if (!localChar) return serverChar;
            return {
              ...serverChar,
              vitals: localChar.vitals,
              sheetData: localChar.sheetData,
            };
          }),
        };
      });

      // Na primeira abertura da tela, hidrata os estados com os dados vindos do SQLite
      // (com fallback inteligente para migrar dados que estavam no localStorage anteriormente)
      if (!silent || !isHydratedRef.current) {
        const dbCombat =
          data.combatState &&
          (Array.isArray(data.combatState.combatants) || Boolean(data.combatState.director))
            ? data.combatState
            : JSON.parse(localStorage.getItem(`totalrpg_combat_${campaignId}`) || '{}');

        const dbThreats =
          Array.isArray(data.threats) && data.threats.length > 0
            ? data.threats
            : JSON.parse(localStorage.getItem(`totalrpg_threats_${campaignId}`) || '[]');

        const dbItems =
          Array.isArray(data.campaignItems) && data.campaignItems.length > 0
            ? data.campaignItems
            : JSON.parse(localStorage.getItem(`totalrpg_campitems_${campaignId}`) || '[]');

        const dbMerchants =
          Array.isArray(data.merchants) && data.merchants.length > 0
            ? data.merchants
            : JSON.parse(localStorage.getItem(`totalrpg_merchants_${campaignId}`) || '[]');

        const dbNotes =
          data.dmNotes || localStorage.getItem(`totalrpg_notes_${campaignId}`) || '';

        const dbPostIts =
          Array.isArray(data.postIts) && data.postIts.length > 0
            ? data.postIts
            : JSON.parse(localStorage.getItem(`totalrpg_postits_${campaignId}`) || '[]');

        setCombatants(dbCombat.combatants || []);
        setCurrentTurnIndex(dbCombat.currentTurnIndex || 0);
        setRoundNumber(dbCombat.roundNumber || 1);
        if (dbCombat.director) {
          setMonitorDirector((prev) => ({ ...prev, ...dbCombat.director }));
        }
        setThreats(dbThreats);
        setCampaignItems(dbItems);
        setMerchants(dbMerchants);
        setDmNotes(dbNotes);
        setPostIts(dbPostIts);

        const dbActivity: SessionActivityLogEntry[] = Array.isArray(dbCombat.activityLog)
          ? dbCombat.activityLog
          : JSON.parse(localStorage.getItem(`totalrpg_activity_${campaignId}`) || '[]');
        const campaignLive = liveActivityLog.filter((e) => e.campaignId === campaignId);
        const mergedActivity = mergeActivityLogs(campaignLive, dbActivity);
        setSessionActivityLog(mergedActivity);
        localStorage.setItem(`totalrpg_activity_${campaignId}`, JSON.stringify(mergedActivity));

        isHydratedRef.current = true;
      }

      const comp = await fetchCompendium(data.system);
      setCompendiumEntries(comp.entries);
    } catch (err: any) {
      alert(err.message);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }

  useEffect(() => {
    if (campaign?.system) {
      setActiveSystem(campaign.system);
    }
  }, [campaign?.system, setActiveSystem]);

  useEffect(() => {
    isHydratedRef.current = false;
    loadScreenData();
  }, [campaignId]);

  useEffect(() => {
    return () => {
      Object.values(pendingCharVitalSaveTimersRef.current).forEach((t) => clearTimeout(t));
      pendingCharVitalSaveTimersRef.current = {};
      if (reloadDebounceTimerRef.current) {
        clearTimeout(reloadDebounceTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    function applyLivePatch(patch: CharacterLivePatch) {
      if (!patch || patch.campaignId !== campaignId) return;
      recentRemotePatchAtRef.current[patch.characterId] = Date.now();
      setCampaign((prev) => {
        if (!prev) return prev;
        let matched = false;
        const nextChars = prev.characters.map((ch) => {
          if (ch.id !== patch.characterId) return ch;
          matched = true;
          const prevRaw = (ch.sheetData || {}) as Record<string, any>;
          const nextRaw: Record<string, any> = { ...prevRaw };
          if (patch.tempHp !== undefined) nextRaw.tempHp = patch.tempHp;
          if (patch.tempHpMax !== undefined) nextRaw.tempHpMax = patch.tempHpMax;
          if (patch.tempPe !== undefined) nextRaw.tempPe = patch.tempPe;
          if (patch.tempPeMax !== undefined) nextRaw.tempPeMax = patch.tempPeMax;
          if (patch.pdCurrent !== undefined) nextRaw.pdCurrent = patch.pdCurrent;
          if (patch.tempPd !== undefined) nextRaw.tempPd = patch.tempPd;
          if (patch.tempPdMax !== undefined) nextRaw.tempPdMax = patch.tempPdMax;
          if (patch.pdMentalState !== undefined) nextRaw.pdMentalState = patch.pdMentalState;
          if (patch.debilitatingInjuries !== undefined)
            nextRaw.debilitatingInjuries = patch.debilitatingInjuries;
          if (patch.permanentLesoes !== undefined)
            nextRaw.permanentLesoes = patch.permanentLesoes;
          if (patch.lesaoCheckPending !== undefined)
            nextRaw.lesaoCheckPending = patch.lesaoCheckPending;
          if (patch.lesaoCheckedInScene !== undefined)
            nextRaw.lesaoCheckedInScene = patch.lesaoCheckedInScene;
          if (patch.conditions !== undefined) nextRaw.conditions = patch.conditions;
          if (patch.sceneEffects !== undefined) nextRaw.sceneEffects = patch.sceneEffects;
          if (patch.pendingInterlude !== undefined) nextRaw.pendingInterlude = patch.pendingInterlude;
          if (patch.prestigePoints !== undefined) nextRaw.prestigePoints = patch.prestigePoints;
        if (patch.dyingTurns !== undefined) nextRaw.dyingTurns = patch.dyingTurns;
        if (patch.deathAt !== undefined) nextRaw.deathAt = patch.deathAt;
          return {
            ...ch,
            vitals: patch.vitals ?? ch.vitals,
            inventory: patch.inventory ?? ch.inventory,
            sheetData: nextRaw,
          };
        });
        if (!matched) return prev;
        const updated = { ...prev, characters: nextChars };
        latestCampaignRef.current = updated;
        return updated;
      });
    }

    function onSinglePatch(ev: Event) {
      const patch = (ev as CustomEvent<CharacterLivePatch>).detail;
      applyLivePatch(patch);
    }

    function onBatchPatch(ev: Event) {
      const payload = (
        ev as CustomEvent<{ campaignId: string; patches: CharacterLivePatch[] }>
      ).detail;
      if (!payload || payload.campaignId !== campaignId || !Array.isArray(payload.patches)) return;
      recentBatchPatchAtRef.current = Date.now();
      for (const p of payload.patches) {
        applyLivePatch(p);
      }
    }

    window.addEventListener('totalrpg:character-patched', onSinglePatch);
    window.addEventListener('totalrpg:characters-batch-patched', onBatchPatch);
    return () => {
      window.removeEventListener('totalrpg:character-patched', onSinglePatch);
      window.removeEventListener('totalrpg:characters-batch-patched', onBatchPatch);
    };
  }, [campaignId]);

  // Modo de edição livre iniciado ou encerrado: recarrega já, sem a janela de patches ao vivo. Uma ficha
  // antiga no escudo (ex.: entregar item do baú) gravaria o estado de teste por cima da restauração.
  useEffect(() => {
    function onFreeEdit(e: Event) {
      const detail = (e as CustomEvent).detail;
      if (detail?.campaignId !== campaignId) return;
      if (reloadDebounceTimerRef.current) clearTimeout(reloadDebounceTimerRef.current);
      reloadDebounceTimerRef.current = setTimeout(() => {
        reloadDebounceTimerRef.current = null;
        loadScreenData(true);
      }, 180);
    }
    window.addEventListener('totalrpg:free-edit', onFreeEdit);
    return () => window.removeEventListener('totalrpg:free-edit', onFreeEdit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  useEffect(() => {
    if (!lastUpdatedCharSignal) return;
    const now = Date.now();
    const sigCharId = lastUpdatedCharSignal.characterId;
    if (sigCharId === 'ALL' && now - recentBatchPatchAtRef.current < 2200) {
      return;
    }
    if (
      sigCharId &&
      sigCharId !== 'ALL' &&
      now - (recentRemotePatchAtRef.current[sigCharId] || 0) < 2200
    ) {
      return;
    }
    if (reloadDebounceTimerRef.current) {
      clearTimeout(reloadDebounceTimerRef.current);
    }
    reloadDebounceTimerRef.current = setTimeout(() => {
      reloadDebounceTimerRef.current = null;
      loadScreenData(true);
    }, 180);
  }, [lastUpdatedCharSignal]);

  useEffect(() => {
    if (!isHydratedRef.current || !liveActivityLog || liveActivityLog.length === 0) return;
    const campaignLive = liveActivityLog.filter((e) => e.campaignId === campaignId);
    if (campaignLive.length === 0) return;
    setSessionActivityLog((prev) => {
      const merged = mergeActivityLogs(campaignLive, prev);
      if (
        merged.length === prev.length &&
        merged.every((item, idx) => item.id === prev[idx]?.id)
      ) {
        return prev;
      }
      localStorage.setItem(`totalrpg_activity_${campaignId}`, JSON.stringify(merged));
      return merged;
    });
  }, [liveActivityLog, campaignId]);

  /**
   * Reinicia o 2º monitor: encerra o combate (turnos e ameaças), fecha loja e projeção,
   * tira os post-its da TV e volta à tela padrão. As ambientações salvas continuam guardadas.
   */
  function handleResetSecondMonitor() {
    setCombatants([]);
    setCurrentTurnIndex(0);
    setRoundNumber(1);
    setMonitorDirector((prev) => ({
      ...prev,
      activeMerchantId: null,
      activeProjection: null,
      activeSceneId: null,
      sceneTitle: '',
      sceneSubtitle: '',
      backgroundUrl: '',
      scenePalette: null,
      atmosphere: null,
      horrorScene: prev.horrorScene ? { ...prev.horrorScene, activeMode: 'none' } : null,
    }));
    setPostIts((prev) =>
      prev.some((p) => p.sharedOnMonitor) ? prev.map((p) => ({ ...p, sharedOnMonitor: false })) : prev
    );
    onResetSecondMonitor?.();
  }

  useEffect(() => {
    if (!isHydratedRef.current) return;

    // Transmite tudo imediatamente para o 2º Monitor no 1º clique!
    onSyncSecondMonitor(
      monitorDirector,
      { combatants, currentTurnIndex, roundNumber },
      merchants,
      postIts
    );

    const timer = setTimeout(() => {
      updateCampaignDMData(campaignId, {
        dmNotes,
        combatState: {
          combatants,
          currentTurnIndex,
          roundNumber,
          director: monitorDirector,
          activityLog: sessionActivityLog.slice(0, 200),
        },
        threats,
        campaignItems,
        merchants,
        postIts,
      }).catch((err) => console.error('Erro no auto-save do Escudo:', err));
    }, 350);

    return () => clearTimeout(timer);
  }, [
    dmNotes,
    combatants,
    currentTurnIndex,
    roundNumber,
    monitorDirector,
    threats,
    campaignItems,
    merchants,
    postIts,
    sessionActivityLog,
    campaignId,
  ]);

  useEffect(() => {
    if (!dismissedPostItSignal) return;
    setPostIts((prev) =>
      prev.map((p) => {
        if (p.id !== dismissedPostItSignal.postItId) return p;
        const currentIds = Array.isArray(p.sharedWithCharacterIds)
          ? p.sharedWithCharacterIds
          : [];
        return {
          ...p,
          sharedWithCharacterIds: currentIds.filter(
            (id) => id !== dismissedPostItSignal.characterId
          ),
        };
      })
    );
  }, [dismissedPostItSignal]);

  // Recebe automaticamente a Iniciativa dos Jogadores ou das Ameaças
  useEffect(() => {
    if (!lastInitiativeSubmission) return;

    const matchedThreat = threats.find((t) => t.id === lastInitiativeSubmission.characterId);

    if (matchedThreat) {
      const primaryAtk = matchedThreat.attacks[0];
      const newThreatCombatant: CombatantEntry = {
        id: Math.random().toString(36).substring(2, 9),
        name: matchedThreat.name,
        imageUrl: matchedThreat.imageUrl,
        initiative: lastInitiativeSubmission.initiative,
        isNPC: true,
        hpCurrent: matchedThreat.hpMax,
        hpMax: matchedThreat.hpMax,
        vd: matchedThreat.vd,
        element: matchedThreat.element,
        defense: matchedThreat.defense,
        resistances: matchedThreat.resistances,
        vulnerabilities: matchedThreat.vulnerabilities,
        attacks: matchedThreat.attacks,
        attackName: primaryAtk?.name || 'Ataque',
        attackDice: primaryAtk?.diceCount ?? 1,
        attackBonus: primaryAtk?.attackBonus || 0,
        damageFormula: primaryAtk?.damageFormula || '1d6',
      };

      setCombatants((prev) =>
        [...prev, newThreatCombatant].sort((a, b) => b.initiative - a.initiative)
      );
      onLogActivity?.({
        characterName: matchedThreat.name,
        actorLabel: 'Mestre',
        category: 'system',
        summary: `Enviou ameaça ao combate: ${matchedThreat.name} (INI ${lastInitiativeSubmission.initiative})`,
        tone: 'warning',
      });
      setActiveDMTab('table');
      return;
    }

    setCombatants((prev) => {
      const exists = prev.some((c) => c.characterId === lastInitiativeSubmission.characterId);
      let updated: CombatantEntry[];

      if (exists) {
        updated = prev.map((c) =>
          c.characterId === lastInitiativeSubmission.characterId
            ? { ...c, initiative: lastInitiativeSubmission.initiative }
            : c
        );
      } else {
        updated = [
          ...prev,
          {
            id: Math.random().toString(36).substring(2, 9),
            characterId: lastInitiativeSubmission.characterId,
            name: lastInitiativeSubmission.characterName,
            initiative: lastInitiativeSubmission.initiative,
            isNPC: false,
          },
        ];
      }

      return [...updated].sort((a, b) => b.initiative - a.initiative);
    });
  }, [lastInitiativeSubmission]);

  if (isLoading || !campaign) {
    return (
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center text-zinc-400">
        Abrindo Escudo do Mestre e sincronizando banco de dados da campanha...
      </div>
    );
  }

  const compendiumConditions = compendiumEntries.filter((e) => e.category === 'condition');
  const partyTotalNex = campaign.characters.reduce(
    (acc, ch) => acc + Number((ch.sheetData as any)?.nex ?? 0),
    0
  );

  function rollLocalInitiativeForThreat(threat: CampaignThreat): number {
    if (campaign?.system === 'ordem-paranormal') {
      const poolCount =
        threat.initiativeDice <= 0
          ? 2 + Math.abs(threat.initiativeDice)
          : threat.initiativeDice;
      const rolls = Array.from(
        { length: poolCount },
        () => Math.floor(Math.random() * 20) + 1
      );
      const chosen =
        threat.initiativeDice <= 0 ? Math.min(...rolls) : Math.max(...rolls);
      return chosen + (threat.initiativeBonus || 0);
    }
    return Math.floor(Math.random() * 20) + 1 + (threat.initiativeBonus || 0);
  }

  function handleToggleProjection(projection: MonitorDirectorState['activeProjection']) {
    if (!projection) return;
    setMonitorDirector((prev) => ({
      ...prev,
      activeProjection:
        prev.activeProjection?.id === projection.id ? null : projection,
    }));
  }

  function handleSendThreatToCombatManual(threat: CampaignThreat, manualInitiative: number) {
    const primaryAtk = threat.attacks[0];
    const newEntry: CombatantEntry = {
      id: Math.random().toString(36).substring(2, 9),
      name: threat.name,
      imageUrl: threat.imageUrl,
      initiative: Number(manualInitiative),
      isNPC: true,
      hpCurrent: threat.hpMax,
      hpMax: threat.hpMax,
      vd: threat.vd,
      element: threat.element,
      defense: threat.defense,
      resistances: threat.resistances,
      vulnerabilities: threat.vulnerabilities,
      attacks: threat.attacks,
      attackName: primaryAtk?.name || 'Ataque',
      attackDice: primaryAtk?.diceCount ?? 1,
      attackBonus: primaryAtk?.attackBonus || 0,
      damageFormula: primaryAtk?.damageFormula || '1d6',
    };

    setCombatants((prev) => [...prev, newEntry].sort((a, b) => b.initiative - a.initiative));
    onLogActivity?.({
      characterName: threat.name,
      actorLabel: 'Mestre',
      category: 'system',
      summary: `Adicionou ameaça ao combate: ${threat.name} (INI ${Number(manualInitiative)})`,
      tone: 'warning',
    });
    setActiveDMTab('table');
  }

  function handleSendThreatBatchToCombat(
    threat: CampaignThreat,
    count: number,
    mode: 'roll' | 'manual',
    manualInit?: number
  ) {
    const safeCount = Math.max(1, Math.min(10, count));
    const baseName = threat.name.replace(/\s*#\d+$/, '').trim();

    setCombatants((prev) => {
      const existingSameBase = prev.filter(
        (c) => c.isNPC && c.name.replace(/\s*#\d+$/, '').trim().toLowerCase() === baseName.toLowerCase()
      ).length;
      const shouldNumber = safeCount > 1 || existingSameBase > 0;
      const primaryAtk = threat.attacks[0];
      const added: CombatantEntry[] = [];

      for (let idx = 0; idx < safeCount; idx++) {
        const instanceLabel = shouldNumber
          ? `${baseName} #${existingSameBase + idx + 1}`
          : baseName;
        const initVal =
          mode === 'manual' && manualInit !== undefined
            ? Number(manualInit)
            : rollLocalInitiativeForThreat(threat);

        added.push({
          id: Math.random().toString(36).substring(2, 9),
          name: instanceLabel,
          imageUrl: threat.imageUrl,
          initiative: initVal,
          isNPC: true,
          hpCurrent: threat.hpMax,
          hpMax: threat.hpMax,
          vd: threat.vd,
          element: threat.element,
          defense: threat.defense,
          resistances: threat.resistances,
          vulnerabilities: threat.vulnerabilities,
          attacks: threat.attacks,
          attackName: primaryAtk?.name || 'Ataque',
          attackDice: primaryAtk?.diceCount ?? 1,
          attackBonus: primaryAtk?.attackBonus || 0,
          damageFormula: primaryAtk?.damageFormula || '1d6',
        });
      }

      return [...prev, ...added].sort((a, b) => b.initiative - a.initiative);
    });

    onLogActivity?.({
      characterName: baseName,
      actorLabel: 'Mestre',
      category: 'system',
      summary: `Enviou ${safeCount}x ${baseName} ao combate${
        threat.vd !== undefined ? ` (VD ${threat.vd})` : ''
      }`,
      tone: 'warning',
    });
    setInitFeedback(
      `${safeCount}x ${baseName} adicionado${safeCount > 1 ? 's' : ''} à ordem de iniciativa!`
    );
    setTimeout(() => setInitFeedback(''), 3500);
    setActiveDMTab('table');
  }

  // Entrega um item ao jogador no SQLite, sincroniza a ficha e dispara o Modal de Recompensa na tela dele!
async function handleDeliverItemToCharacter(
    targetChar: DMScreenCharacter,
    item: RPGItem,
    attack?: PreparedAttack,
    fromMerchant?: boolean
  ) {
    const currentInv = targetChar.inventory || [];
    const existingItemIndex = currentInv.findIndex(
      (i) => i.name.toLowerCase().trim() === item.name.toLowerCase().trim() && i.slots === item.slots
    );

    let nextInventory: RPGItem[];
    if (existingItemIndex >= 0) {
      // Se o jogador já possui este item na mochila, soma a quantidade na mesma pilha!
      nextInventory = currentInv.map((i, idx) =>
        idx === existingItemIndex ? { ...i, quantity: (i.quantity || 1) + (item.quantity || 1) } : i
      );
    } else {
      nextInventory = [...currentInv, item];
    }

    // Evita duplicar o botão de ataque se o jogador já tinha essa mesma arma
    const currentAttacks = targetChar.attacks || [];
    const alreadyHasAttack =
      attack &&
      currentAttacks.some((a) => a.name.toLowerCase().trim() === attack.name.toLowerCase().trim());

    const nextAttacks =
      attack && !alreadyHasAttack ? [...currentAttacks, attack] : currentAttacks;

    onBroadcastCharacterPatch?.({
      characterId: targetChar.id,
      inventory: nextInventory,
    });
    await updateCharacter(targetChar.id, {
      inventory: nextInventory,
      attacks: nextAttacks,
    });
    onBroadcastCharacterSync(targetChar.id);

    // Só abre o Modal de Loot na tela do jogador se for recompensa direta (não comprada em Mercador)
    if (!fromMerchant) {
      onNotifyItemGiven(targetChar.id, item, attack);
    }
    onLogActivity?.({
      characterId: targetChar.id,
      characterName: targetChar.name,
      actorLabel: fromMerchant ? 'Mercador' : 'Mestre',
      category: 'transfer',
      summary: `${fromMerchant ? 'Adquiriu no Mercador' : 'Recebeu do Mestre'}: ${
        item.quantity || 1
      }x ${item.name}`,
      costText: `+${item.quantity || 1}x`,
      tone: 'success',
    });
    loadScreenData(true);
  }

  function handleRequestInitiative(characterIds: string[]) {
    const all = campaign ? characterIds.length >= campaign.characters.length : true;
    onRequestPlayersInitiative(all ? undefined : characterIds);
    setInitiativeDialog(null);
    setInitFeedback(
      all
        ? 'Pedido de iniciativa enviado para todos os jogadores.'
        : `Pedido de iniciativa enviado para ${characterIds.length} jogador${characterIds.length === 1 ? '' : 'es'}.`
    );
    setTimeout(() => setInitFeedback(''), 4000);
  }

  /** Coloca jogadores em combate com a iniciativa digitada pelo mestre (ou altera a de quem já está). */
  function handleManualPlayersInitiative(entries: Array<{ characterId: string; initiative: number }>) {
    if (!campaign || entries.length === 0) return;
    setCombatants((prev) => {
      let next = [...prev];
      for (const entry of entries) {
        const char = campaign.characters.find((c) => c.id === entry.characterId);
        if (!char) continue;
        if (next.some((c) => !c.isNPC && c.characterId === entry.characterId)) {
          next = next.map((c) =>
            !c.isNPC && c.characterId === entry.characterId ? { ...c, initiative: entry.initiative } : c
          );
        } else {
          next.push({
            id: Math.random().toString(36).substring(2, 9),
            characterId: char.id,
            name: char.name,
            initiative: entry.initiative,
            isNPC: false,
          });
        }
      }
      return next.sort((a, b) => b.initiative - a.initiative);
    });
    for (const entry of entries) {
      const char = campaign.characters.find((c) => c.id === entry.characterId);
      if (!char) continue;
      onLogActivity?.({
        characterId: char.id,
        characterName: char.name,
        actorLabel: 'Mestre',
        category: 'system',
        summary: `Entrou em combate com iniciativa manual (INI ${entry.initiative})`,
        tone: 'info',
      });
    }
    setInitiativeDialog(null);
    setInitFeedback(
      `${entries.length} jogador${entries.length === 1 ? '' : 'es'} em combate com iniciativa manual.`
    );
    setTimeout(() => setInitFeedback(''), 4000);
  }

  function handleManualInitiativeChange(id: string, newInit: number) {
    setCombatants((prev) => {
      const updated = prev.map((c) => (c.id === id ? { ...c, initiative: newInit } : c));
      return [...updated].sort(
        (a, b) =>
          b.initiative - a.initiative ||
          (a.isNPC === b.isNPC ? 0 : a.isNPC ? 1 : -1)
      );
    });
  }

  function handleBuildNarrativeFixedOrder() {
    if (!campaign) return;
    setCombatants((prev) => {
      const next = [...prev];
      const baseNameOf = (name: string) => name.replace(/\s*#\d+$/, '').trim().toLowerCase();
      for (let i = 0; i < next.length; i++) {
        if (!next[i].isNPC) continue;
        const threat = threats.find((t) => baseNameOf(t.name) === baseNameOf(next[i].name));
        if (!threat) continue;
        next[i] = {
          ...next[i],
          initiative: computeNarrativeInitiative(threat.initiativeDice, threat.initiativeBonus),
        };
      }
      for (const char of campaign.characters) {
        const raw = (char.sheetData || {}) as Partial<OrdemSheetData>;
        if (deathAtOf(raw)) continue;
        const progNex = getEffectiveClassProgressionNex(raw, campaign.seriesRules, true);
        const charBonuses = calculateActiveBonuses(
          char.system,
          progNex,
          Array.isArray(raw.abilities) ? raw.abilities : [],
          Array.isArray(char.inventory) ? char.inventory : [],
          Array.isArray((raw as any).conditions) ? (raw as any).conditions : [],
          Array.isArray(raw.sceneEffects) ? raw.sceneEffects : [],
          raw,
          campaign.seriesRules,
          true
        );
        const iniSk = (raw.skills || []).find((s) => s.id === 'iniciativa');
        const agiVal = Number(raw.attributes?.agi ?? 1) + (charBonuses.attributes['agi'] || 0);
        const diceCount =
          agiVal + charBonuses.skillDiceAll + (charBonuses.skillDice['iniciativa'] || 0);
        const bonusMod =
          Number(iniSk?.trainingDegree ?? 0) +
          Number(iniSk?.otherModifier ?? 0) +
          charBonuses.skillBonusAll +
          (charBonuses.skillBonus['iniciativa'] || 0);
        const fixedInit = computeNarrativeInitiative(diceCount, bonusMod);

        const existingIdx = next.findIndex((c) => !c.isNPC && c.characterId === char.id);
        if (existingIdx >= 0) {
          next[existingIdx] = { ...next[existingIdx], initiative: fixedInit };
        } else {
          next.push({
            id: Math.random().toString(36).substring(2, 9),
            characterId: char.id,
            name: char.name,
            initiative: fixedInit,
            isNPC: false,
          });
        }
      }
      // Empate: personagem de jogador vem antes da ameaça; entre jogadores, decide no dado
      const tieRoll = new Map(next.map((c) => [c.id, Math.random()]));
      return next.sort(
        (a, b) =>
          b.initiative - a.initiative ||
          (a.isNPC === b.isNPC
            ? (tieRoll.get(b.id) || 0) - (tieRoll.get(a.id) || 0)
            : a.isNPC
            ? 1
            : -1)
      );
    });
    setInitFeedback('Ordem fixa aplicada (empate: jogadores antes das ameaças; entre jogadores, sorteio).');
    setTimeout(() => setInitFeedback(''), 4000);
  }

  async function handleApplyResoluteFromDM(
    deadCharName: string,
    allyId: string,
    entry: ResoluteInspirationEntry,
    rollValue: number,
    healNumbers?: { pv: number; peOrPd: number }
  ) {
    const curCamp = latestCampaignRef.current;
    const ally = curCamp?.characters.find((c) => c.id === allyId);
    if (!curCamp || !ally) return;
    const allyRaw = (ally.sheetData || {}) as Record<string, any>;
    const pdActiveHere = isDeterminationPointsActive(curCamp.seriesRules, true, allyRaw as any);
    let nextVitals = [...ally.vitals];
    let nextEffects: SceneEffect[] = Array.isArray(allyRaw.sceneEffects)
      ? [...allyRaw.sceneEffects]
      : [];
    let nextConditions: ActiveCondition[] = Array.isArray(allyRaw.conditions)
      ? [...allyRaw.conditions]
      : [];
    const nextSheetPatch: Record<string, any> = {};

    const progNex = getEffectiveClassProgressionNex(
      allyRaw as Partial<OrdemSheetData>,
      curCamp.seriesRules,
      true
    );
    const allyBonuses = calculateActiveBonuses(
      ally.system,
      progNex,
      Array.isArray(allyRaw.abilities) ? allyRaw.abilities : [],
      Array.isArray(ally.inventory) ? ally.inventory : [],
      nextConditions,
      nextEffects,
      allyRaw,
      curCamp.seriesRules,
      true
    );
    const addEffect = (
      key: string,
      description: string,
      extra: Partial<SceneEffect> = {}
    ) => {
      nextEffects = [
        ...nextEffects,
        {
          id: `resolute-${key}-${Date.now()}`,
          name: `${entry.name} (${deadCharName})`,
          source: 'Inspiração Resoluta',
          description,
          ...extra,
        },
      ];
    };
    const addExtraAction = () =>
      addEffect('acao', '+1 ação padrão no próximo turno. Remova depois de usar.', {
        roundsLeft: 2,
      });

    if (entry.effectKind === 'attack_bonus') {
      addEffect('ataque', '+5 em ataques até o fim da cena, só contra quem causou a morte. Contra outros alvos, desconte 5.', {
        modifiers: [
          { id: 'resolute-atk-5', targetType: 'attack_bonus', targetKey: 'all', value: 5 },
        ],
      });
    } else if (entry.effectKind === 'for_plus_action') {
      addEffect('forca', '+2 em Força até o fim da cena.', {
        modifiers: [
          { id: 'resolute-for-2', targetType: 'attribute', targetKey: 'for', value: 2 },
        ],
      });
      addExtraAction();
    } else if (entry.effectKind === 'rd_mental') {
      addEffect('rd', 'RD Mental 10 até o fim da cena.');
    } else if (entry.effectKind === 'heal_vitals' && healNumbers) {
      const isEuforia =
        isNonLethalMadnessActive(curCamp.seriesRules, true) &&
        allyRaw.nonLethalMadnessEffect?.key === 'euforia_catatonica';
      const lockedPe = isComplexCastingActive(curCamp.seriesRules, true)
        ? getLockedPreparedRitualsPe(allyRaw as OrdemSheetData)
        : 0;
      const healTo = (current: number, max: number, amount: number) =>
        Math.max(current, Math.min(Math.max(0, max), current + amount));
      nextVitals = nextVitals.map((bar) => {
        const effMax = bar.max + (allyBonuses.vitalMax[bar.id] || 0);
        if (bar.id === 'pv') {
          return { ...bar, current: healTo(bar.current, effMax, healNumbers.pv) };
        }
        if (bar.id === 'pe' && !pdActiveHere && !isEuforia) {
          return { ...bar, current: healTo(bar.current, effMax - lockedPe, healNumbers.peOrPd) };
        }
        return bar;
      });
      if (pdActiveHere && !isEuforia) {
        const pdSt = resolveOrdemPdState(
          allyRaw as Partial<OrdemSheetData>,
          allyBonuses,
          curCamp.seriesRules,
          true
        );
        const before = clampPdCurrent(allyRaw.pdCurrent, pdSt.effectivePdMax);
        const allowed =
          healTo(before, pdSt.effectivePdMax - lockedPe, healNumbers.peOrPd) - before;
        const rec = applyPdRecovery(
          { pdCurrent: before, mentalState: pdSt.mentalState },
          allowed,
          pdSt.effectivePdMax,
          { isMonstruoso75Plus: pdSt.isMonstruoso75Plus }
        );
        nextSheetPatch.pdCurrent = rec.pdCurrent;
        nextSheetPatch.pdMentalState = rec.mentalState;
      }
    } else if (entry.effectKind === 'unparalyze_action') {
      const paralysisKeys = ['atordoad', 'paralisad', 'pasmo', 'imovel', 'imóvel'];
      nextConditions = nextConditions.filter(
        (c) => !paralysisKeys.some((k) => c.name.toLowerCase().includes(k))
      );
      addExtraAction();
    }

    const updatedSheetData = {
      ...allyRaw,
      ...nextSheetPatch,
      sceneEffects: nextEffects,
      conditions: nextConditions,
    };

    const nextCamp: DMScreenCampaignData = {
      ...curCamp,
      characters: curCamp.characters.map((c) =>
        c.id === ally.id ? { ...c, vitals: nextVitals, sheetData: updatedSheetData as any } : c
      ),
    };
    latestCampaignRef.current = nextCamp;
    setCampaign(nextCamp);

    onBroadcastCharacterPatch?.({
      characterId: ally.id,
      vitals: nextVitals,
      sceneEffects: nextEffects,
      conditions: nextConditions,
      ...(nextSheetPatch.pdCurrent !== undefined ? { pdCurrent: nextSheetPatch.pdCurrent } : {}),
      ...(nextSheetPatch.pdMentalState !== undefined
        ? { pdMentalState: nextSheetPatch.pdMentalState }
        : {}),
    });

    await updateCharacter(ally.id, { vitals: nextVitals, sheetData: updatedSheetData as any });
    onLogActivity?.({
      characterId: ally.id,
      characterName: ally.name,
      actorLabel: 'Inspiração Resoluta',
      category: 'ability',
      summary: `${entry.name} (1d10 = ${rollValue}) vinda de ${deadCharName}`,
      details: entry.summary,
      tone: 'warning',
    });
  }

  /**
   * Morrendo (Ordem, p. 311): altera contador/morte/condições de um personagem,
   * mostra na hora (escudo, ficha, TV) e salva.
   */
  async function updateDyingState(
    charId: string,
    next: {
      dyingTurns?: number;
      deathAt?: number | null;
      conditions?: ActiveCondition[];
      vitals?: VitalBar[];
      lesaoCheckPending?: boolean;
      lesaoCheckedInScene?: boolean;
      pdCurrent?: number;
      tempPd?: number;
      tempPdMax?: number;
      pdMentalState?: 'sao' | 'perturbado' | 'enlouquecendo';
    }
  ) {
    const current = latestCampaignRef.current?.characters.find((c) => c.id === charId);
    if (!current) return;
    const raw = (current.sheetData || {}) as Record<string, any>;
    const nextSheetData: Record<string, any> = { ...raw };
    if (next.dyingTurns !== undefined) nextSheetData.dyingTurns = next.dyingTurns;
    if (next.deathAt !== undefined) nextSheetData.deathAt = next.deathAt;
    if (next.conditions !== undefined) nextSheetData.conditions = next.conditions;
    if (next.lesaoCheckPending !== undefined)
      nextSheetData.lesaoCheckPending = next.lesaoCheckPending;
    if (next.lesaoCheckedInScene !== undefined)
      nextSheetData.lesaoCheckedInScene = next.lesaoCheckedInScene;
    if (next.pdCurrent !== undefined) nextSheetData.pdCurrent = next.pdCurrent;
    if (next.tempPd !== undefined) nextSheetData.tempPd = next.tempPd;
    if (next.tempPdMax !== undefined) nextSheetData.tempPdMax = next.tempPdMax;
    if (next.pdMentalState !== undefined) nextSheetData.pdMentalState = next.pdMentalState;

    const prevCampaign = latestCampaignRef.current;
    if (prevCampaign) {
      const nextCampaign: DMScreenCampaignData = {
        ...prevCampaign,
        characters: prevCampaign.characters.map((c) =>
          c.id === charId
            ? {
                ...c,
                ...(next.vitals ? { vitals: next.vitals } : {}),
                sheetData: nextSheetData as any,
              }
            : c
        ),
      };
      latestCampaignRef.current = nextCampaign;
      setCampaign(nextCampaign);
    }
    onBroadcastCharacterPatch?.({
      characterId: charId,
      ...(next.dyingTurns !== undefined ? { dyingTurns: next.dyingTurns } : {}),
      ...(next.deathAt !== undefined ? { deathAt: next.deathAt } : {}),
      ...(next.conditions !== undefined ? { conditions: next.conditions } : {}),
      ...(next.vitals ? { vitals: next.vitals } : {}),
      ...(next.lesaoCheckPending !== undefined ? { lesaoCheckPending: next.lesaoCheckPending } : {}),
      ...(next.lesaoCheckedInScene !== undefined
        ? { lesaoCheckedInScene: next.lesaoCheckedInScene }
        : {}),
      ...(next.pdCurrent !== undefined ? { pdCurrent: next.pdCurrent } : {}),
      ...(next.tempPd !== undefined ? { tempPd: next.tempPd } : {}),
      ...(next.tempPdMax !== undefined ? { tempPdMax: next.tempPdMax } : {}),
      ...(next.pdMentalState !== undefined ? { pdMentalState: next.pdMentalState } : {}),
    });
    try {
      await updateCharacter(charId, {
        ...(next.vitals ? { vitals: next.vitals } : {}),
        sheetData: nextSheetData as any,
      });
      onBroadcastCharacterSync(charId);
    } catch (err: any) {
      alert(err.message);
    }
  }

  /** Um personagem começou o turno: se está morrendo, preenche mais uma marca (na 3ª, morre). */
  function registerTurnStart(combatant: CombatantEntry | undefined) {
    if (!combatant || combatant.isNPC || !combatant.characterId) return;
    const char = latestCampaignRef.current?.characters.find((c) => c.id === combatant.characterId);
    if (!char || char.system !== 'ordem-paranormal') return;
    const raw = (char.sheetData || {}) as Record<string, any>;
    if (!hasDyingCondition(raw.conditions) || deathAtOf(raw)) return;
    const turnsToDie = getDyingTurnsToDie(raw.abilities);
    const turns = Math.min(turnsToDie, dyingTurnsOf(raw) + 1);
    const dies = turns >= turnsToDie;
    const isConsciousApego =
      hasApegoAngustiado(raw.abilities) &&
      !(Array.isArray(raw.conditions) && raw.conditions.some(isUnconsciousCondition));
    const seriesRules = latestCampaignRef.current?.seriesRules;
    const pdActive = isDeterminationPointsActive(seriesRules, true, raw as any);
    const injuriesActive = Boolean(seriesRules?.injuries);

    let apegoPdPatch: Record<string, any> = {};
    let nextVitals: VitalBar[] | undefined;
    if (isConsciousApego) {
      if (pdActive) {
        const bonusesForPd = calculateActiveBonuses(
          char.system,
          getEffectiveClassProgressionNex(raw as any, seriesRules, true),
          Array.isArray(raw.abilities) ? raw.abilities : [],
          char.inventory || [],
          Array.isArray(raw.conditions) ? raw.conditions : [],
          Array.isArray(raw.sceneEffects) ? raw.sceneEffects : [],
          raw as any,
          seriesRules,
          true
        );
        const pdState = resolveOrdemPdState(raw as any, bonusesForPd, seriesRules, true);
        const dmg = applyPdLoss(
          {
            pdCurrent: pdState.pdCurrent,
            tempPd: pdState.tempPd,
            tempPdMax: pdState.tempPdMax,
            mentalState: pdState.mentalState,
          },
          2,
          { isMonstruoso99: pdState.isMonstruoso99 }
        );
        apegoPdPatch = {
          pdCurrent: dmg.pdCurrent,
          tempPd: dmg.tempPd,
          tempPdMax: dmg.tempPdMax,
          pdMentalState: dmg.mentalState,
        };
      } else {
        nextVitals = char.vitals.map((v) =>
          v.id === 'san' ? { ...v, current: Math.max(0, v.current - 2) } : v
        );
      }
    }

    const triggersLesaoPrompt =
      injuriesActive && turns === 2 && !dies && !raw.lesaoCheckedInScene;

    updateDyingState(char.id, {
      dyingTurns: turns,
      ...(dies ? { deathAt: Date.now() } : {}),
      ...(nextVitals ? { vitals: nextVitals } : {}),
      ...apegoPdPatch,
      ...(triggersLesaoPrompt ? { lesaoCheckPending: true } : {}),
    });
    const apegoTag = isConsciousApego ? (pdActive ? '-2 PD' : '-2 SAN') : '';
    onLogActivity?.({
      characterId: char.id,
      characterName: char.name,
      actorLabel: 'Mestre',
      category: 'condition',
      summary: dies
        ? `Morreu: iniciou o terceiro turno morrendo nesta cena${
            isConsciousApego ? ` (${apegoTag} por Apego Angustiado)` : ''
          }`
        : `Iniciou o turno morrendo (${turns} de ${turnsToDie})${
            isConsciousApego ? ` • Apego Angustiado (${apegoTag})` : ''
          }${triggersLesaoPrompt ? ' • Teste de Lesão (Vigor DT 10) liberado' : ''}`,
      costText: isConsciousApego ? apegoTag : undefined,
      tone: 'danger',
    });
  }

  /** Mestre estabiliza (Medicina DT 20 ou efeito): retira morrendo. O contador da cena fica. */
  function handleStabilizeCharacter(char: DMScreenCharacter) {
    const raw = (char.sheetData || {}) as Record<string, any>;
    const conds: ActiveCondition[] = Array.isArray(raw.conditions) ? raw.conditions : [];
    updateDyingState(char.id, { conditions: conds.filter((c) => !isDyingCondition(c)) });
    onLogActivity?.({
      characterId: char.id,
      characterName: char.name,
      actorLabel: 'Mestre',
      category: 'condition',
      summary: 'Foi estabilizado (deixou de estar morrendo)',
      tone: 'success',
    });
  }

  /** Desfaz uma morte marcada por engano: volta para 2 de 3 e continua morrendo. */
  function handleUndoDeath(char: DMScreenCharacter) {
    updateDyingState(char.id, {
      deathAt: null,
      dyingTurns: getDyingTurnsToDie((char.sheetData as any)?.abilities) - 1,
    });
    onLogActivity?.({
      characterId: char.id,
      characterName: char.name,
      actorLabel: 'Mestre',
      category: 'condition',
      summary: 'Morte desfeita pelo mestre',
      tone: 'warning',
    });
  }

  function handleNextTurn() {
    if (combatants.length === 0) return;
    const nextIndex = currentTurnIndex + 1 >= combatants.length ? 0 : currentTurnIndex + 1;
    if (nextIndex === 0) {
      setCurrentTurnIndex(0);
      setRoundNumber((r) => r + 1);
    } else {
      setCurrentTurnIndex(nextIndex);
    }
    registerTurnStart(combatants[nextIndex]);
  }

  function handlePrevTurn() {
    if (combatants.length === 0) return;
    if (currentTurnIndex - 1 < 0) {
      setCurrentTurnIndex(Math.max(0, combatants.length - 1));
      setRoundNumber((r) => Math.max(1, r - 1));
    } else {
      setCurrentTurnIndex((i) => i - 1);
    }
  }

  function handleUpdateNPCHp(id: string, delta: number) {
    setCombatants((prev) =>
      prev.map((c) => {
        if (c.id !== id || c.hpCurrent === undefined || c.hpMax === undefined) return c;
        return {
          ...c,
          hpCurrent: Math.max(0, Math.min(c.hpMax, c.hpCurrent + delta)),
        };
      })
    );
  }

  async function handleTogglePermission(key: keyof SheetPermissions) {
    if (!campaign) return;
    const newValue = !campaign[key];

    const updatedPermissions: SheetPermissions = {
      lockAllSheets: campaign.lockAllSheets,
      allowEditVitals: campaign.allowEditVitals,
      allowEditInventory: campaign.allowEditInventory,
      allowEditAbilities: campaign.allowEditAbilities,
      allowEditAttributes: campaign.allowEditAttributes,
      allowTrade: campaign.allowTrade,
      allowedSources: (campaign as any).allowedSources ?? null,
      seriesRules: campaign.seriesRules ?? null,
      [key]: newValue,
    };

    setCampaign({ ...campaign, ...updatedPermissions });

    try {
      await updateCampaignPermissions(campaign.id, { [key]: newValue });
      onBroadcastPermissions(updatedPermissions);
    } catch (err: any) {
      alert(err.message);
      loadScreenData(true);
    }
  }

  function handleQuickVitalChange(char: DMScreenCharacter, barId: string, delta: number) {
    const activeCampaign = latestCampaignRef.current;
    const targetChar =
      activeCampaign?.characters.find((c) => c.id === char.id) || char;
    const rawSheet = (targetChar.sheetData || {}) as Record<string, any>;
    const abilities: CharacterAbility[] = Array.isArray(rawSheet.abilities) ? rawSheet.abilities : [];
    const conditions: ActiveCondition[] = Array.isArray(rawSheet.conditions) ? rawSheet.conditions : [];
    const sceneEffects = Array.isArray(rawSheet.sceneEffects) ? rawSheet.sceneEffects : [];
    const levelOrNex =
      targetChar.system === 'ordem-paranormal'
        ? getEffectiveClassProgressionNex(rawSheet as any, activeCampaign?.seriesRules, true)
        : Number(rawSheet.level ?? 1);

    const bonuses = calculateActiveBonuses(
      targetChar.system,
      levelOrNex,
      abilities,
      targetChar.inventory || [],
      conditions,
      sceneEffects,
      targetChar.system === 'ordem-paranormal' ? (rawSheet as any) : undefined,
      targetChar.system === 'ordem-paranormal' ? activeCampaign?.seriesRules : undefined,
      true
    );

    const prevTempHp = Number(rawSheet.tempHp || 0);
    const prevTempPe = Number(rawSheet.tempPe || 0);
    let effectiveDelta = delta;
    let nextTempHp = prevTempHp;
    let nextTempPe = prevTempPe;
    let tempHpChanged = false;
    let tempPeChanged = false;

    if (barId === 'pv' && delta < 0 && nextTempHp > 0) {
      const damage = Math.abs(delta);
      const absorbed = Math.min(nextTempHp, damage);
      nextTempHp -= absorbed;
      effectiveDelta = -(damage - absorbed);
      tempHpChanged = true;
    }

    if (barId === 'pe' && delta < 0 && nextTempPe > 0) {
      const spent = Math.abs(delta);
      const absorbed = Math.min(nextTempPe, spent);
      nextTempPe -= absorbed;
      effectiveDelta = -(spent - absorbed);
      tempPeChanged = true;
    }

    const nextTempHpMax = resolveTempVitalMax(prevTempHp, rawSheet.tempHpMax, nextTempHp);
    const nextTempPeMax = resolveTempVitalMax(prevTempPe, rawSheet.tempPeMax, nextTempPe);

    const updatedVitals = targetChar.vitals.map((bar) => {
      if (bar.id !== barId) return bar;
      const effectiveMax = Math.max(1, bar.max + (bonuses.vitalMax[bar.id] || 0));
      const nextCurrent = Math.max(0, Math.min(effectiveMax, bar.current + effectiveDelta));
      return { ...bar, current: nextCurrent };
    });

    const baseSheetData =
      tempHpChanged || tempPeChanged
        ? {
            ...rawSheet,
            tempHp: nextTempHp,
            tempHpMax: nextTempHpMax,
            tempPe: nextTempPe,
            tempPeMax: nextTempPeMax,
          }
        : rawSheet;

    // Regra dos 0 PV (Ordem, p. 311): caiu a 0 → morrendo + inconsciente; curou → sai inconsciente.
    const skipUnconscious = hasApegoAngustiado(abilities);
    const zeroHp = applyZeroHpRule(
      targetChar.system,
      currentPvOf(targetChar.vitals),
      currentPvOf(updatedVitals),
      conditions,
      { skipUnconscious }
    );
    const nextSheetData =
      zeroHp.transition && zeroHp.conditions !== conditions
        ? { ...baseSheetData, conditions: zeroHp.conditions }
        : baseSheetData;
    if (zeroHp.transition === 'fell') {
      onLogActivity?.({
        characterId: targetChar.id,
        characterName: targetChar.name,
        actorLabel: 'Mestre',
        category: 'condition',
        summary: skipUnconscious
          ? 'Caiu a 0 PV: ficou morrendo (Apego Angustiado — permanece consciente)'
          : 'Caiu a 0 PV: ficou morrendo e inconsciente',
        tone: 'danger',
      });
    }

    if (activeCampaign) {
      const nextCampaign: DMScreenCampaignData = {
        ...activeCampaign,
        characters: activeCampaign.characters.map((c) =>
          c.id === targetChar.id
            ? { ...c, vitals: updatedVitals, sheetData: nextSheetData }
            : c
        ),
      };
      latestCampaignRef.current = nextCampaign;
      setCampaign(nextCampaign);
    }

    // Dispara imediatamente em tempo real (<5ms) para o 2º Monitor e para a Ficha do Jogador!
    onBroadcastCharacterPatch?.({
      characterId: targetChar.id,
      vitals: updatedVitals,
      tempHp: nextTempHp,
      tempHpMax: nextTempHpMax,
      tempPe: nextTempPe,
      tempPeMax: nextTempPeMax,
      ...(nextSheetData !== baseSheetData ? { conditions: zeroHp.conditions } : {}),
    });

    const nextVer = (charMutationVersionRef.current[targetChar.id] || 0) + 1;
    charMutationVersionRef.current[targetChar.id] = nextVer;

    if (pendingCharVitalSaveTimersRef.current[targetChar.id]) {
      clearTimeout(pendingCharVitalSaveTimersRef.current[targetChar.id]);
    }

    pendingCharVitalSaveTimersRef.current[targetChar.id] = setTimeout(async () => {
      delete pendingCharVitalSaveTimersRef.current[targetChar.id];
      const latestChar =
        latestCampaignRef.current?.characters.find((c) => c.id === targetChar.id);
      if (!latestChar) return;
      const saveVer = charMutationVersionRef.current[targetChar.id] || 0;
      inFlightCharVitalSavesRef.current[targetChar.id] =
        (inFlightCharVitalSavesRef.current[targetChar.id] || 0) + 1;
      try {
        await updateCharacter(latestChar.id, {
          vitals: latestChar.vitals,
          sheetData: latestChar.sheetData,
        });
        if ((charMutationVersionRef.current[targetChar.id] || 0) === saveVer) {
          onBroadcastCharacterSync(latestChar.id);
        }
      } catch (err: any) {
        alert(err.message);
      } finally {
        inFlightCharVitalSavesRef.current[targetChar.id] = Math.max(
          0,
          (inFlightCharVitalSavesRef.current[targetChar.id] || 1) - 1
        );
      }
    }, 200);
  }

  async function mutateDMSheetWithSync(
    char: DMScreenCharacter,
    buildNext: (
      rawSheet: Record<string, any>
    ) => {
      nextSheet: Record<string, any>;
      patch: Partial<CharacterLivePatch>;
      log?: { category: SessionActivityCategory; summary: string; costText?: string; tone?: SessionActivityLogEntry['tone'] };
    }
  ) {
    const activeCampaign = latestCampaignRef.current;
    const targetChar = activeCampaign?.characters.find((c) => c.id === char.id) || char;
    const rawSheet = (targetChar.sheetData || {}) as Record<string, any>;
    const { nextSheet, patch, log } = buildNext(rawSheet);

    if (activeCampaign) {
      const nextCampaign: DMScreenCampaignData = {
        ...activeCampaign,
        characters: activeCampaign.characters.map((c) =>
          c.id === targetChar.id ? { ...c, sheetData: nextSheet as any } : c
        ),
      };
      latestCampaignRef.current = nextCampaign;
      setCampaign(nextCampaign);
    }

    onBroadcastCharacterPatch?.({
      characterId: targetChar.id,
      ...patch,
    });
    if (log) {
      onLogActivity?.({
        characterId: targetChar.id,
        characterName: targetChar.name,
        actorLabel: 'Mestre',
        ...log,
      });
    }
    try {
      await updateCharacter(targetChar.id, { sheetData: nextSheet as any });
      onBroadcastCharacterSync(targetChar.id);
    } catch (err: any) {
      alert(err.message);
    }
  }

  function handleDMPdAdjust(char: DMScreenCharacter, effectivePdMax: number, isMonstruoso75Plus: boolean, delta: number) {
    mutateDMSheetWithSync(char, (raw) => {
      const curPd = clampPdCurrent(raw.pdCurrent, effectivePdMax);
      const curState = raw.pdMentalState || 'sao';
      if (delta < 0) {
        const res = applyPdSpend(
          { pdCurrent: curPd, tempPd: Number(raw.tempPd || 0), tempPdMax: Number(raw.tempPdMax || 0), mentalState: curState },
          Math.abs(delta)
        );
        return {
          nextSheet: { ...raw, pdCurrent: res.pdCurrent, tempPd: res.tempPd, tempPdMax: res.tempPdMax },
          patch: { pdCurrent: res.pdCurrent, tempPd: res.tempPd, tempPdMax: res.tempPdMax },
        };
      }
      const rec = applyPdRecovery({ pdCurrent: curPd, mentalState: curState }, delta, effectivePdMax, { isMonstruoso75Plus });
      return {
        nextSheet: { ...raw, pdCurrent: rec.pdCurrent, pdMentalState: rec.mentalState },
        patch: { pdCurrent: rec.pdCurrent, pdMentalState: rec.mentalState },
      };
    });
  }

  function handleDMPdMentalDamage(
    char: DMScreenCharacter,
    effectivePdMax: number,
    opts: { isMonstruoso75Plus: boolean; isMonstruoso99: boolean },
    damage: number
  ) {
    mutateDMSheetWithSync(char, (raw) => {
      const curPd = clampPdCurrent(raw.pdCurrent, effectivePdMax);
      const res = applyPdMentalDamage(
        { pdCurrent: curPd, tempPd: Number(raw.tempPd || 0), tempPdMax: Number(raw.tempPdMax || 0), mentalState: raw.pdMentalState || 'sao' },
        damage,
        effectivePdMax,
        opts
      );
      return {
        nextSheet: { ...raw, pdCurrent: res.pdCurrent, tempPd: res.tempPd, tempPdMax: res.tempPdMax, pdMentalState: res.mentalState },
        patch: { pdCurrent: res.pdCurrent, tempPd: res.tempPd, tempPdMax: res.tempPdMax, pdMentalState: res.mentalState },
        log: {
          category: 'vital',
          summary: `Aplicou ${damage} de dano mental em PD${res.triggeredEnlouquecendo ? ' → ENLOUQUECENDO!' : res.triggeredPerturbado ? ' → PERTURBADO!' : ''}`,
          costText: `-${damage} PD`,
          tone: 'purple',
        },
      };
    });
  }

  function handleDMAddDebInjury(char: DMScreenCharacter, forcedAttr?: keyof OrdemAttributes) {
    const d6 = Math.floor(Math.random() * 6) + 1;
    const attr = forcedAttr ?? rollInjuryAttribute1d6(d6);
    if (!attr) {
      onLogActivity?.({
        characterId: char.id,
        characterName: char.name,
        actorLabel: 'Mestre',
        category: 'condition',
        summary: 'Dano Massivo (1d6 = 6): Ferimento superficial (sem efeito mecânico)',
        tone: 'success',
      });
      return;
    }
    const newItem: OrdemDebilitatingInjury = {
      id: `debinj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      attribute: attr,
      treatedInInterlude: false,
      createdAt: Date.now(),
      ...(forcedAttr ? {} : { note: `1d6=${d6}` }),
    };
    mutateDMSheetWithSync(char, (raw) => {
      const list: OrdemDebilitatingInjury[] = Array.isArray(raw.debilitatingInjuries) ? raw.debilitatingInjuries : [];
      const nextList = [...list, newItem];
      return {
        nextSheet: { ...raw, debilitatingInjuries: nextList },
        patch: { debilitatingInjuries: nextList },
        log: {
          category: 'condition',
          summary: `Ferimento Debilitante em ${INJURY_ATTRIBUTE_LABELS[attr]} (-1d20${attr === 'vig' ? ' e -PV máx' : ''})${forcedAttr ? '' : ` [1d6=${d6}]`}`,
          tone: 'danger',
        },
      };
    });
  }

  function handleDMRollLesao(char: DMScreenCharacter, vigDice: number) {
    const rolls = Array.from(
      { length: getOrdemDiceRollCount(vigDice) },
      () => Math.floor(Math.random() * 20) + 1
    );
    const kept = vigDice <= 0 ? Math.min(...rolls) : Math.max(...rolls);
    if (kept < 10) {
      setSceneEndToast(`${char.name}: falhou no teste de Lesão (Vigor ${kept} vs DT 10).`);
      setTimeout(() => setSceneEndToast(''), 3500);
      handleDMAddLesao(char, kept);
      return;
    }
    setSceneEndToast(`${char.name}: passou no teste de Lesão (Vigor ${kept} vs DT 10).`);
    setTimeout(() => setSceneEndToast(''), 3500);
    mutateDMSheetWithSync(char, (raw) => ({
      nextSheet: { ...raw, lesaoCheckPending: false, lesaoCheckedInScene: true },
      patch: { lesaoCheckPending: false, lesaoCheckedInScene: true },
      log: {
        category: 'condition',
        summary: `Passou no teste de Lesão (Vigor ${kept} vs DT 10)`,
        tone: 'success',
      },
    }));
  }

  function handleDMAddLesao(char: DMScreenCharacter, vigRoll: number) {
    const d6 = Math.floor(Math.random() * 6) + 1;
    const attr = rollInjuryAttribute1d6(d6);
    mutateDMSheetWithSync(char, (raw) => {
      const list: OrdemPermanentLesao[] = Array.isArray(raw.permanentLesoes) ? raw.permanentLesoes : [];
      if (!attr) {
        return {
          nextSheet: { ...raw, lesaoCheckPending: false, lesaoCheckedInScene: true },
          patch: { lesaoCheckPending: false, lesaoCheckedInScene: true },
          log: { category: 'condition', summary: `Falhou no teste de Lesão (Vigor ${vigRoll} vs DT 10), 1d6 = 6: escapou sem perda de atributo`, tone: 'success' },
        };
      }
      const nextList = [...list, { id: `lesao-${Date.now().toString(36)}`, attribute: attr, createdAt: Date.now() }];
      return {
        nextSheet: { ...raw, permanentLesoes: nextList, lesaoCheckPending: false, lesaoCheckedInScene: true },
        patch: { permanentLesoes: nextList, lesaoCheckPending: false, lesaoCheckedInScene: true },
        log: { category: 'condition', summary: `Sofreu Lesão permanente: -1 ${INJURY_ATTRIBUTE_LABELS[attr]} (Vigor ${vigRoll} vs DT 10, 1d6=${d6})`, tone: 'danger' },
      };
    });
  }

  async function handleEndSceneForAll() {
    if (!campaign) return;
    const updatedChars = campaign.characters.map((char) => {
      const rawSheet = (char.sheetData || {}) as Record<string, any>;
      return {
        ...char,
        sheetData: {
          ...rawSheet,
          // Condições vindas das tabelas de Cenas de Horror terminam com a cena
          conditions: removeSceneEndingConditions(rawSheet.conditions),
          tempHp: 0,
          tempHpMax: 0,
          tempPe: 0,
          tempPeMax: 0,
          tempPd: 0,
          tempPdMax: 0,
          lesaoCheckPending: false,
          lesaoCheckedInScene: false,
          sceneEffects: [],
          // Rituais sustentados terminam junto com a cena
          ...(Array.isArray(rawSheet.abilities)
            ? {
                abilities: rawSheet.abilities.map((ab: any) =>
                  ab?.isSustainedActive ? { ...ab, isSustainedActive: false } : ab
                ),
              }
            : {}),
          // Morrendo conta turnos "na mesma cena": cena nova, contador zerado.
          dyingTurns: 0,
        },
      };
    });

    setCampaign({ ...campaign, characters: updatedChars });
    onBroadcastBatchCharacterPatch?.(
      updatedChars.map((c) => ({
        characterId: c.id,
        tempHp: 0,
        tempHpMax: 0,
        tempPe: 0,
        tempPeMax: 0,
        tempPd: 0,
        tempPdMax: 0,
        lesaoCheckPending: false,
        lesaoCheckedInScene: false,
        sceneEffects: [],
        conditions: (c.sheetData as Record<string, any>).conditions,
        dyingTurns: 0,
      }))
    );
    setSceneEndToast('Cena encerrada! Efeitos de cena e quantias temporárias foram encerrados.');
    setTimeout(() => setSceneEndToast(''), 3500);

    try {
      await Promise.all(
        updatedChars.map((c) => updateCharacter(c.id, { sheetData: c.sheetData }))
      );
      onBroadcastCharacterSync('ALL');
      onBroadcastSceneEnd?.();
      onLogActivity?.({
        characterName: 'Mestre',
        category: 'condition',
        summary:
          'Encerrou a cena atual para todos os personagens (efeitos de cena e PV/PE temporários limpos)',
        tone: 'purple',
      });
    } catch (err: any) {
      alert(err.message);
    }
  }

  function handleOpenDMInterludeModal() {
    if (!campaign) return;
    const perCharMap: Record<string, 0 | 0.5 | 1 | 2 | 3> = {};
    for (const c of campaign.characters) {
      const existingComfort = (c.sheetData as any)?.pendingInterlude?.comfort;
      perCharMap[c.id] =
        existingComfort === 0.5 ||
        existingComfort === 1 ||
        existingComfort === 2 ||
        existingComfort === 3
          ? existingComfort
          : 1;
    }
    setDmInterludePerCharComfort(perCharMap);
    setIsDMInterludeModalOpen(true);
  }

  // Ferimentos tratados só valem no interlúdio em que foram tratados
  function clearInterludeTreatment(rawSheet: Record<string, any>): Record<string, any> {
    return Array.isArray(rawSheet.debilitatingInjuries)
      ? {
          debilitatingInjuries: (rawSheet.debilitatingInjuries as OrdemDebilitatingInjury[]).map((i) =>
            i.treatedInInterlude ? { ...i, treatedInInterlude: false } : i
          ),
        }
      : {};
  }

  async function handleReleaseInterludeForPlayers() {
    if (!campaign) return;
    const interludeId = `interlude-${Date.now()}`;
    const grantedAt = Date.now();
    const updatedChars = campaign.characters.map((char) => {
      const rawSheet = (char.sheetData || {}) as Record<string, any>;
      const targetComfort =
        dmInterludeMode === 'all'
          ? dmInterludeGlobalComfort
          : (dmInterludePerCharComfort[char.id] ?? 1);
      return {
        ...char,
        sheetData: {
          ...rawSheet,
          ...clearInterludeTreatment(rawSheet),
          pendingInterlude:
            targetComfort === 0
              ? null
              : { id: interludeId, comfort: targetComfort, grantedAt },
        },
      };
    });

    setCampaign({ ...campaign, characters: updatedChars });
    onBroadcastBatchCharacterPatch?.(
      updatedChars.map((c) => ({
        characterId: c.id,
        pendingInterlude: (c.sheetData as any)?.pendingInterlude ?? null,
        ...((c.sheetData as any)?.debilitatingInjuries
          ? { debilitatingInjuries: (c.sheetData as any).debilitatingInjuries }
          : {}),
      }))
    );
    setIsDMInterludeModalOpen(false);
    setSceneEndToast('Cena de Interlúdio liberada para os jogadores!');
    setTimeout(() => setSceneEndToast(''), 3500);

    try {
      await Promise.all(
        updatedChars.map((c) => updateCharacter(c.id, { sheetData: c.sheetData }))
      );
      onBroadcastCharacterSync('ALL');
      onLogActivity?.({
        characterName: 'Mestre',
        category: 'interlude',
        summary:
          dmInterludeMode === 'all'
            ? `Liberou Cena de Interlúdio para todos (Descanso ${dmInterludeGlobalComfort}x)`
            : 'Liberou Cena de Interlúdio individual por personagem',
        tone: 'info',
      });
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleCancelAllPendingInterludes() {
    if (!campaign) return;
    const updatedChars = campaign.characters.map((char) => {
      const rawSheet = (char.sheetData || {}) as Record<string, any>;
      return {
        ...char,
        sheetData: {
          ...rawSheet,
          ...clearInterludeTreatment(rawSheet),
          pendingInterlude: null,
        },
      };
    });

    setCampaign({ ...campaign, characters: updatedChars });
    onBroadcastBatchCharacterPatch?.(
      updatedChars.map((c) => ({
        characterId: c.id,
        pendingInterlude: null,
        ...((c.sheetData as any)?.debilitatingInjuries
          ? { debilitatingInjuries: (c.sheetData as any).debilitatingInjuries }
          : {}),
      }))
    );
    setIsDMInterludeModalOpen(false);
    setSceneEndToast('Interlúdios pendentes recolhidos para todos os personagens.');
    setTimeout(() => setSceneEndToast(''), 3500);

    try {
      await Promise.all(
        updatedChars.map((c) => updateCharacter(c.id, { sheetData: c.sheetData }))
      );
      onBroadcastCharacterSync('ALL');
      onLogActivity?.({
        characterName: 'Mestre',
        category: 'interlude',
        summary: 'Recolheu Interlúdios pendentes para todos os personagens',
        tone: 'warning',
      });
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function handleApplyMissionPrestige() {
    const campaign = latestCampaignRef.current;
    if (!campaign || isApplyingMissionPrestige) return;
    const delta = computeMissionPrestigeDelta({
      caseSolved: missionCaseSolved,
      extraClues: missionExtraClues,
      innocentDeaths: missionInnocentDeaths,
      partyDeaths: missionPartyDeaths,
      manualDelta: missionManualDelta,
    });
    if (delta === 0) {
      setSceneEndToast('Marque o que aconteceu na missão: o total está em 0 PP.');
      setTimeout(() => setSceneEndToast(''), 3500);
      return;
    }
    const livingChars = campaign.characters.filter((ch) => {
      const r = (ch.sheetData || {}) as Record<string, any>;
      const conds = Array.isArray(r.conditions) ? r.conditions : [];
      const isDead =
        Boolean(deathAtOf(r)) ||
        conds.some((c: any) => String(c?.name || '').toLowerCase() === 'morto');
      return !isDead;
    });
    if (livingChars.length === 0) {
      setSceneEndToast('Nenhum personagem sobrevivente elegível para receber Prestígio.');
      setTimeout(() => setSceneEndToast(''), 3500);
      return;
    }

    setIsApplyingMissionPrestige(true);
    const livingIds = new Set(livingChars.map((c) => c.id));
    const promoReadyNames: string[] = [];
    const updatedChars = campaign.characters.map((ch) => {
      if (!livingIds.has(ch.id)) return ch;
      const r = (ch.sheetData || {}) as Record<string, any>;
      const prevPP = Number(r.prestigePoints ?? 0);
      const nextPP = Math.max(0, prevPP + delta);
      const nextTier = getNextPatentEvolutionTier(r.patent);
      if (nextTier && nextPP >= nextTier.minPrestige) {
        promoReadyNames.push(`${ch.name} (${nextTier.name})`);
      }
      return {
        ...ch,
        sheetData: {
          ...r,
          prestigePoints: nextPP,
        },
      };
    });

    setCampaign({ ...campaign, characters: updatedChars });
    const patches = updatedChars
      .filter((c) => livingIds.has(c.id))
      .map((c) => ({
        characterId: c.id,
        prestigePoints: Number((c.sheetData as any)?.prestigePoints ?? 0),
      }));
    onBroadcastBatchCharacterPatch?.(patches);

    try {
      await Promise.all(
        updatedChars
          .filter((c) => livingIds.has(c.id))
          .map((c) => updateCharacter(c.id, { sheetData: c.sheetData }))
      );
      onBroadcastCharacterSync('ALL');
      // Zera o formulário: um segundo clique não repete a missão
      setMissionCaseSolved(false);
      setMissionExtraClues(0);
      setMissionInnocentDeaths(0);
      setMissionPartyDeaths(0);
      setMissionManualDelta(0);
      const promoNote =
        promoReadyNames.length > 0
          ? ` • Elegível para promoção: ${promoReadyNames.join(', ')}`
          : '';
      onLogActivity?.({
        characterName: 'Mestre',
        category: 'progression',
        summary: `Prestígio da missão aplicado (${delta >= 0 ? `+${delta}` : delta} PP para ${livingChars.length} agente(s))${promoNote}`,
        tone: delta >= 0 ? 'success' : 'warning',
      });
      setSceneEndToast(
        `Prestígio aplicado (${delta >= 0 ? `+${delta}` : delta} PP) aos agentes sobreviventes!`
      );
      setTimeout(() => setSceneEndToast(''), 4000);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsApplyingMissionPrestige(false);
    }
  }

  async function handleApplyConditionToChar(char: DMScreenCharacter, condEntry: CompendiumEntryData) {
    const rawSheet = (char.sheetData || {}) as Record<string, any>;
    const currentConditions: ActiveCondition[] = Array.isArray(rawSheet.conditions)
      ? rawSheet.conditions
      : [];

    const newCond: ActiveCondition = {
      id: Math.random().toString(36).substring(2, 9),
      name: condEntry.name,
      description: condEntry.description,
      modifiers: condEntry.modifiers || [],
    };

    const nextSheetData = {
      ...rawSheet,
      conditions: [...currentConditions, newCond],
    };

    setCampaign((prev) =>
      prev
        ? {
            ...prev,
            characters: prev.characters.map((c) =>
              c.id === char.id ? { ...c, sheetData: nextSheetData } : c
            ),
          }
        : null
    );
    setConditionPickerCharId(null);
    onBroadcastCharacterPatch?.({
      characterId: char.id,
      conditions: nextSheetData.conditions,
    });

    try {
      await updateCharacter(char.id, { sheetData: nextSheetData });
      onBroadcastCharacterSync(char.id);
    } catch (err: any) {
      alert(err.message);
    }
  }

  function makeCompendiumCondition(name: string, fallbackDescription = ''): ActiveCondition {
    const matched = compendiumEntries.find(
      (e) => e.category === 'condition' && e.name.trim().toLowerCase() === name.trim().toLowerCase()
    );
    return {
      id: `horror-cond-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: matched?.name || name,
      description: matched?.description || fallbackDescription,
      modifiers: matched?.modifiers || [],
    };
  }

  async function persistHorrorSheetChanges(
    changed: Array<{ id: string; name: string; sheetData: Record<string, any> }>,
    patches: Array<Omit<CharacterLivePatch, 'campaignId' | 'patchTimestamp'>>
  ) {
    const base = latestCampaignRef.current;
    if (!base || changed.length === 0) return;
    const byId = new Map(changed.map((c) => [c.id, c.sheetData]));
    const nextCampaign: DMScreenCampaignData = {
      ...base,
      characters: base.characters.map((c) => (byId.has(c.id) ? { ...c, sheetData: byId.get(c.id)! } : c)),
    };
    latestCampaignRef.current = nextCampaign;
    setCampaign(nextCampaign);
    onBroadcastBatchCharacterPatch?.(patches);
    await Promise.all(changed.map((c) => updateCharacter(c.id, { sheetData: c.sheetData })));
    for (const c of changed) onBroadcastCharacterSync(c.id);
  }

  async function handleApplyHorrorPresetToChars(
    targetCharacterIds: string[],
    preset: SceneTableApplyPreset,
    chosenAttribute?: keyof OrdemAttributes
  ) {
    const base = latestCampaignRef.current;
    if (!base || targetCharacterIds.length === 0) return;
    const targetSet = new Set(targetCharacterIds);
    const targets = base.characters.filter((c) => targetSet.has(c.id));

    const resolvedModifiers =
      preset.requiresAttributeChoice && chosenAttribute
        ? buildOrdemAttributeSkillBonusModifiers(chosenAttribute, preset.attributeSkillBonusPenalty ?? -2)
        : preset.modifiers || [];

    const patches: Array<Omit<CharacterLivePatch, 'campaignId' | 'patchTimestamp'>> = [];
    const changed: Array<{ id: string; name: string; sheetData: Record<string, any> }> = [];
    const notes: string[] = [];

    for (const char of targets) {
      const rawSheet = (char.sheetData || {}) as Record<string, any>;
      let nextSheet: Record<string, any> = rawSheet;
      const patch: Omit<CharacterLivePatch, 'campaignId' | 'patchTimestamp'> = { characterId: char.id };
      const rounds = rollPresetRounds(preset);
      const roundsNote = rounds ? ` (${rounds} rodada${rounds > 1 ? 's' : ''})` : '';

      if (preset.conditionName) {
        const currentConditions: ActiveCondition[] = Array.isArray(rawSheet.conditions) ? rawSheet.conditions : [];
        const base = makeCompendiumCondition(preset.conditionName, preset.summary);
        const newCond: ActiveCondition = {
          ...base,
          modifiers: base.modifiers.length > 0 ? base.modifiers : resolvedModifiers,
          ...(rounds ? { roundsLeft: rounds } : {}),
          ...(preset.thenConditionName ? { thenConditionName: preset.thenConditionName } : {}),
          ...(preset.keepsAfterScene ? {} : { endsWithScene: true }),
        };
        const nextConditions = [...currentConditions, newCond];
        nextSheet = { ...nextSheet, conditions: nextConditions };
        patch.conditions = nextConditions;
      } else if (!preset.setsHpToZero) {
        const currentEffects: SceneEffect[] = Array.isArray(rawSheet.sceneEffects) ? rawSheet.sceneEffects : [];
        const attrSuffix = chosenAttribute ? ` (${chosenAttribute.toUpperCase()})` : '';
        const newEffect: SceneEffect = {
          id: `horror-eff-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: `${preset.effectName}${attrSuffix}`,
          source: rounds ? `${rounds} rodada${rounds > 1 ? 's' : ''}` : preset.duration === 'manual' ? 'Até ser removido' : 'Cena',
          description: preset.summary,
          modifiers: resolvedModifiers,
          ...(rounds ? { roundsLeft: rounds } : {}),
        };
        const nextEffects = [...currentEffects, newEffect];
        nextSheet = { ...nextSheet, sceneEffects: nextEffects };
        patch.sceneEffects = nextEffects;
      }

      // Trauma: 1d6 → perde 1 ponto permanente (1 AGI, 2 FOR, 3 INT, 4 PRE, 5 VIG; 6 nada)
      if (preset.traumaAttributeRoll) {
        const d6 = 1 + Math.floor(Math.random() * 6);
        const attr = TRAUMA_ATTRIBUTE_BY_D6[d6];
        if (attr) {
          const attrs = { ...(nextSheet.attributes || {}) };
          attrs[attr] = Number(attrs[attr] ?? 0) - 1;
          nextSheet = { ...nextSheet, attributes: attrs };
          notes.push(`${char.name}: Trauma 1d6=${d6}, perdeu 1 ponto permanente de ${attr.toUpperCase()}`);
        } else {
          notes.push(`${char.name}: Trauma 1d6=6, nenhum atributo perdido`);
        }
      }

      if (nextSheet !== rawSheet) {
        changed.push({ id: char.id, name: char.name, sheetData: nextSheet });
        if (patch.conditions || patch.sceneEffects) patches.push(patch);
      }
      if (roundsNote && targets.length === 1) notes.push(`${preset.effectName}${roundsNote}`);
    }

    try {
      await persistHorrorSheetChanges(changed, patches);

      // Vitais passam pelo mesmo caminho dos botões do Escudo (temporários, 0 PV → morrendo, salvamento).
      for (const char of targets) {
        const latest = latestCampaignRef.current?.characters.find((c) => c.id === char.id) || char;
        const raw = (latest.sheetData || {}) as Record<string, any>;
        if (preset.setsHpToZero) {
          const pv = currentPvOf(latest.vitals);
          const temp = Number(raw.tempHp || 0);
          if (pv + temp > 0) handleQuickVitalChange(latest, 'pv', -(pv + temp));
        }
        if (preset.recoversSanPer5Nex) {
          const sceneRules = latestCampaignRef.current?.seriesRules;
          // Por patentes o NEX da ficha é só exposição: vale o NEX equivalente da patente
          const recoveryNex = isPatentEvolutionActive(raw as any, sceneRules, true)
            ? getEffectiveClassProgressionNex(raw as any, sceneRules, true)
            : Number(raw.nex ?? 0);
          const amount = Math.max(0, Math.floor(recoveryNex / 5));
          if (amount > 0) {
            if (isDeterminationPointsActive(sceneRules, true, raw as any)) {
              const bonusesForPd = calculateActiveBonuses(
                latest.system,
                getEffectiveClassProgressionNex(
                  raw as any,
                  latestCampaignRef.current?.seriesRules,
                  true
                ),
                Array.isArray(raw.abilities) ? raw.abilities : [],
                latest.inventory || [],
                Array.isArray(raw.conditions) ? raw.conditions : [],
                Array.isArray(raw.sceneEffects) ? raw.sceneEffects : [],
                raw as any,
                latestCampaignRef.current?.seriesRules,
                true
              );
              const pdSt = resolveOrdemPdState(
                raw as any,
                bonusesForPd,
                latestCampaignRef.current?.seriesRules,
                true
              );
              handleDMPdAdjust(latest, pdSt.effectivePdMax, pdSt.isMonstruoso75Plus, amount);
              notes.push(`${latest.name}: recuperou ${amount} PD`);
            } else {
              handleQuickVitalChange(latest, 'san', amount);
              notes.push(`${latest.name}: recuperou ${amount} SAN`);
            }
          }
        }
      }

      onLogActivity?.({
        characterName: targets.length === 1 ? targets[0].name : `Grupo (${targets.length})`,
        category: 'condition',
        summary: `Cena de Horror: ${preset.effectName}${
          chosenAttribute ? ` (${chosenAttribute.toUpperCase()})` : ''
        } — ${preset.summary}${notes.length ? ` • ${notes.join(' • ')}` : ''}`,
        tone: 'warning',
      });
      return notes;
    } catch (err: any) {
      alert(err.message);
      return [];
    }
  }

  /** "Próxima rodada" do Diretor: desconta efeitos de rodadas e remove os que terminaram. */
  async function handleHorrorNextRound(): Promise<string[]> {
    const base = latestCampaignRef.current;
    if (!base) return [];
    const patches: Array<Omit<CharacterLivePatch, 'campaignId' | 'patchTimestamp'>> = [];
    const changed: Array<{ id: string; name: string; sheetData: Record<string, any> }> = [];
    const notes: string[] = [];

    for (const char of base.characters) {
      const raw = (char.sheetData || {}) as Record<string, any>;
      const tick = tickHorrorRound(raw.conditions, raw.sceneEffects, (name) =>
        makeCompendiumCondition(name)
      );
      if (!tick.changed) continue;
      const nextSheet = { ...raw, conditions: tick.conditions, sceneEffects: tick.sceneEffects };
      changed.push({ id: char.id, name: char.name, sheetData: nextSheet });
      patches.push({ characterId: char.id, conditions: tick.conditions, sceneEffects: tick.sceneEffects });
      if (tick.expired.length) notes.push(`${char.name}: terminou ${tick.expired.join(', ')}`);
      if (tick.followUps.length) notes.push(`${char.name}: agora ${tick.followUps.join(', ')}`);
    }

    try {
      await persistHorrorSheetChanges(changed, patches);
      if (notes.length) {
        onLogActivity?.({
          characterName: 'Mesa',
          category: 'condition',
          summary: `Próxima rodada (Cena de Horror) • ${notes.join(' • ')}`,
          tone: 'info',
        });
      }
    } catch (err: any) {
      alert(err.message);
    }
    return notes;
  }

  const horrorTimedEffectsCount = (campaign?.characters || []).reduce((sum, c) => {
    const raw = (c.sheetData || {}) as Record<string, any>;
    return sum + (hasHorrorRoundTimers(raw.conditions, raw.sceneEffects) ? 1 : 0);
  }, 0);

  async function handleRemoveConditionFromChar(char: DMScreenCharacter, condId: string) {
    const rawSheet = (char.sheetData || {}) as Record<string, any>;
    const currentConditions: ActiveCondition[] = Array.isArray(rawSheet.conditions)
      ? rawSheet.conditions
      : [];

    const nextSheetData = {
      ...rawSheet,
      conditions: currentConditions.filter((c) => c.id !== condId),
    };

    setCampaign((prev) =>
      prev
        ? {
            ...prev,
            characters: prev.characters.map((c) =>
              c.id === char.id ? { ...c, sheetData: nextSheetData } : c
            ),
          }
        : null
    );

    onBroadcastCharacterPatch?.({
      characterId: char.id,
      conditions: nextSheetData.conditions,
    });

    try {
      await updateCharacter(char.id, { sheetData: nextSheetData });
      onBroadcastCharacterSync(char.id);
    } catch (err: any) {
      alert(err.message);
    }
  }

  function handleCustomDMRoll(e: React.FormEvent) {
    e.preventDefault();
    if (!campaign) return;
    onRollDice(
      'Mestre',
      campaign.system,
      dmRollLabel.trim() || 'Rolagem do Mestre',
      dmDiceCount,
      dmDiceSides,
      dmDiceMod,
      isSecretRoll
    );
  }

  function handleClearAllActivityLog() {
    setSessionActivityLog([]);
    localStorage.removeItem(`totalrpg_activity_${campaignId}`);
    onClearActivityLog?.();
  }

  function renderActivityCard(entry: SessionActivityLogEntry, compact = false) {
    const meta = ACTIVITY_CATEGORY_META[entry.category] || ACTIVITY_CATEGORY_META.system;
    const toneClass = ACTIVITY_TONE_CLASSES[entry.tone || 'neutral'];
    return (
      <div
        key={entry.id}
        className={`p-3 rounded-xl border flex flex-col gap-1 transition ${toneClass}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${meta.badgeClass}`}
            >
              <Icon name={meta.icon} size={14} /> {compact ? '' : meta.label}
            </span>
            <span className="font-bold text-amber-400 text-xs truncate">
              {entry.characterName}
            </span>
            {entry.actorLabel && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-300">
                {entry.actorLabel}
              </span>
            )}
            <span className="text-[10px] text-zinc-500 font-mono">{entry.timestamp}</span>
          </div>

          {entry.costText && (
            <span className="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-white shrink-0">
              {entry.costText}
            </span>
          )}
        </div>

        <p className="text-xs font-semibold text-zinc-100 leading-snug">{entry.summary}</p>

        {entry.details && (
          <p className="text-[11px] text-zinc-400 leading-snug">{entry.details}</p>
        )}
      </div>
    );
  }

  const quickFilteredActivityLog = sessionActivityLog.filter((e) => {
    if (quickActivityFilter === 'all') return true;
    if (quickActivityFilter === 'vital') return e.category === 'vital' || e.category === 'condition';
    if (quickActivityFilter === 'ability') return e.category === 'ability' || e.category === 'interlude';
    return (
      e.category === 'inventory' || e.category === 'consumable' || e.category === 'transfer'
    );
  });

  const fullFilteredActivityLog = sessionActivityLog.filter((e) => {
    if (fullLogCategoryFilter !== 'all' && e.category !== fullLogCategoryFilter) return false;
    if (fullLogCharFilter !== 'ALL' && e.characterId !== fullLogCharFilter && e.characterName !== fullLogCharFilter) {
      return false;
    }
    if (fullLogSearch.trim()) {
      const q = fullLogSearch.toLowerCase();
      const hay = `${e.characterName} ${e.summary} ${e.details || ''} ${e.costText || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="flex flex-col gap-6">
      {sceneEndToast && (
        <div role="status" className="fixed bottom-6 right-6 z-50 bg-zinc-900 border border-purple-700 text-purple-100 px-4 py-3 rounded-xl shadow-2xl text-sm font-medium flex items-center gap-2">
          <span>{sceneEndToast}</span>
        </div>
      )}

      {/* CAMADA DE POST-ITS FLUTUANTES (Sem re-disparar quando o Mestre fecha ou arrasta o seu!) */}
      <FloatingPostItsLayer
        postIts={postIts}
        characters={campaign.characters}
        isDMView={true}
        onUpdatePostIt={(updated) => {
          const previous = postIts.find((p) => p.id === updated.id);
          setPostIts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));

          const sharedIds = Array.isArray(updated.sharedWithCharacterIds)
            ? updated.sharedWithCharacterIds
            : [];
          const textChanged = previous && previous.textContent !== updated.textContent;
          if (updated.isPinned && sharedIds.length > 0 && textChanged) {
            onSharePostIt(updated, 'show');
          }
        }}
        onUpdatePostItSharing={(post, nextCharacterIds) => {
          const updated: StickyPostIt = {
            ...post,
            sharedWithCharacterIds: nextCharacterIds,
          };
          setPostIts((prev) => prev.map((p) => (p.id === post.id ? updated : p)));
          onSharePostIt(updated, nextCharacterIds.length > 0 ? 'show' : 'hide');
        }}
      />

      {/* 1. CABEÇALHO DO ESCUDO: campanha, ações de cena, permissões e blocos */}
      <section className="trpg-card trpg-card-signature p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm text-zinc-400">Escudo do mestre</p>
            <h1 className="text-3xl sm:text-4xl leading-tight">{campaign.name}</h1>
            <p className="mt-1.5 text-sm text-zinc-400 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                Código <span className="trpg-code text-zinc-100">{campaign.inviteCode}</span>
              </span>
              <span>
                <span className="trpg-num text-zinc-100 font-semibold">{campaign.characters.length}</span>{' '}
                {campaign.characters.length === 1 ? 'jogador' : 'jogadores'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {campaign.system === 'ordem-paranormal' && (
              <>
                <button
                  type="button"
                  onClick={() => setIsSeriesRulesModalOpen(true)}
                  title="Configurar Ficha de Série e Regras Opcionais desta campanha"
                  className="trpg-btn-secondary trpg-btn-sm"
                >
                  <Icon name="settings" size={15} /> Ficha de Série (
                  {countActiveSeriesRules(campaign.seriesRules, (campaign as any).allowedSources)})
                </button>
                <button
                  type="button"
                  onClick={() => setIsProgressionModalOpen(true)}
                  title="Liberar evolução de NEX para os personagens, revogar ou desfazer uma subida"
                  className="trpg-btn-secondary trpg-btn-sm"
                >
                  <Icon name="trending" size={15} /> Progressão
                </button>
                <button
                  type="button"
                  onClick={handleOpenDMInterludeModal}
                  title="Libera a cena de interlúdio para os jogadores, para todos ou um por um"
                  className="trpg-btn-secondary trpg-btn-sm"
                >
                  <Icon name="moon" size={15} /> Interlúdio
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setIsFreeEditModalOpen(true)}
              title="Libera os jogadores para mexer em tudo na ficha; ao encerrar, cada ficha volta como estava"
              className="trpg-btn-secondary trpg-btn-sm"
            >
              <Icon name="wrench" size={15} /> Edição livre
            </button>
            <button
              type="button"
              onClick={handleEndSceneForAll}
              title="Encerra a cena para todos: limpa PV temporários e efeitos que duram uma cena"
              className="trpg-btn-secondary trpg-btn-sm"
            >
              <Icon name="clapperboard" size={15} /> Encerrar cena
            </button>
          </div>
        </div>

        {/* Permissões dos jogadores */}
        <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-2 flex flex-col xl:flex-row gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={campaign.lockAllSheets}
            onClick={() => handleTogglePermission('lockAllSheets')}
            className={`shrink-0 rounded-md px-3 py-2 text-left flex items-center gap-3 border transition-colors ${
              campaign.lockAllSheets
                ? 'border-red-700 bg-red-950/60 text-red-100'
                : 'border-transparent text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <Icon name={campaign.lockAllSheets ? 'lock' : 'lock-open'} size={18} />
            <span className="leading-tight">
              <span className="block text-sm font-semibold">{campaign.lockAllSheets ? 'Fichas travadas' : 'Travar todas as fichas'}</span>
              <span className="block text-xs opacity-75">
                {campaign.lockAllSheets ? 'Ninguém edita nada' : 'Valem as permissões ao lado'}
              </span>
            </span>
          </button>
          <div className="hidden xl:block w-px bg-zinc-800" aria-hidden="true" />
          <div className="flex-1 grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-1">
            {(
              [
                { key: 'allowEditVitals', label: 'Vida e recursos', hint: 'Dano, cura e gasto' },
                { key: 'allowEditInventory', label: 'Inventário', hint: 'Pegar e equipar' },
                { key: 'allowEditAbilities', label: 'Habilidades', hint: 'Treino, poderes, rituais' },
                { key: 'allowEditAttributes', label: 'Atributos e nível', hint: 'Libere ao subir de NEX' },
                { key: 'allowTrade', label: 'Comércio', hint: 'Trocas e lojas' },
              ] as const
            ).map((perm) => {
              const on = !campaign.lockAllSheets && Boolean(campaign[perm.key]);
              return (
                <button
                  key={perm.key}
                  type="button"
                  role="switch"
                  aria-checked={on}
                  disabled={campaign.lockAllSheets}
                  onClick={() => handleTogglePermission(perm.key)}
                  title={perm.hint}
                  className={`rounded-md px-3 py-2 text-left flex items-center gap-2.5 transition-colors disabled:opacity-45 ${
                    on ? 'text-zinc-100 hover:bg-zinc-800' : 'text-zinc-500 hover:bg-zinc-800'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`relative w-8 h-[18px] shrink-0 rounded-full transition-colors ${on ? 'bg-emerald-600' : 'bg-zinc-700'}`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full bg-zinc-100 transition-transform ${
                        on ? 'translate-x-3.5' : ''
                      }`}
                    />
                  </span>
                  <span className="leading-tight min-w-0">
                    <span className="block text-sm font-medium truncate">{perm.label}</span>
                    <span className="block text-xs text-zinc-500 truncate">{perm.hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Blocos do mestre */}
        <div role="tablist" aria-label="Blocos do escudo" className="trpg-tabs -mx-1 -mb-1">
          {(
            [
              { id: 'table', icon: 'swords', label: 'Mesa', count: undefined },
              { id: 'bestiary', icon: 'ghost', label: 'Ameaças', count: threats.length },
              ...(campaign.system === 'ordem-paranormal' &&
              matchesContentSourceFilter(
                'sobrevivendo-ao-horror',
                [],
                (campaign as any).allowedSources,
                'ordem-paranormal'
              )
                ? ([
                    {
                      id: 'horror',
                      icon: 'eye',
                      label: 'Cenas de Horror',
                      count:
                        monitorDirector.horrorScene?.activeMode &&
                        monitorDirector.horrorScene.activeMode !== 'none'
                          ? 1
                          : undefined,
                    },
                  ] as const)
                : ([] as const)),
              { id: 'loot', icon: 'backpack', label: 'Itens e lojas', count: campaignItems.length + merchants.length },
              { id: 'notes', icon: 'note', label: 'Anotações', count: postIts.length },
              { id: 'monitor', icon: 'tv', label: 'Tela da TV', count: undefined },
              { id: 'activity', icon: 'activity', label: 'Registro', count: sessionActivityLog.length },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeDMTab === tab.id}
              onClick={() => setActiveDMTab(tab.id)}
              className="trpg-tab"
            >
              <Icon name={tab.icon} size={16} className={activeDMTab === tab.id ? 'text-amber-500' : ''} />
              {tab.label}
              {typeof tab.count === 'number' && tab.count > 0 && <span className="trpg-tab-count">{tab.count}</span>}
            </button>
          ))}
        </div>
      </section>

      {/* 2. CORPO PRINCIPAL */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 flex flex-col gap-6">
          {activeDMTab === 'table' && (
            <>
              <RequestInitiativeDialog
                open={initiativeDialog === 'request'}
                characters={campaign.characters}
                inCombatIds={
                  new Set(combatants.filter((c) => !c.isNPC && c.characterId).map((c) => c.characterId!))
                }
                onClose={() => setInitiativeDialog(null)}
                onConfirm={handleRequestInitiative}
              />
              <ManualInitiativeDialog
                open={initiativeDialog === 'manual'}
                characters={campaign.characters}
                currentInitiative={
                  new Map(
                    combatants
                      .filter((c) => !c.isNPC && c.characterId)
                      .map((c) => [c.characterId!, c.initiative] as [string, number])
                  )
                }
                onClose={() => setInitiativeDialog(null)}
                onConfirm={handleManualPlayersInitiative}
              />

              {/* RASTREADOR DE INICIATIVA */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col gap-4 shadow-lg">
                <div className="flex flex-wrap justify-between items-center gap-3 border-b border-zinc-800 pb-3">
                  <div>
                    <h3 className="text-base font-semibold text-zinc-100 flex items-center gap-2">
                      <span><Icon name="swords" /> Rastreador de Combate & Iniciativa</span>
                      {combatants.length > 0 && (
                        <span className="bg-amber-950 text-amber-300 border border-amber-700 px-2 py-0.5 rounded text-xs font-mono">
                          Rodada {roundNumber}
                        </span>
                      )}
                    </h3>
                    {initFeedback && (
                      <p className="text-xs text-emerald-400 font-semibold mt-1 animate-pulse">
                        {initFeedback}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setInitiativeDialog('request')}
                      className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-extrabold transition cursor-pointer shadow-lg shadow-amber-900/30"
                    >
                      <Icon name="zap" /> Pedir Iniciativa aos Jogadores
                    </button>

                    <button
                      type="button"
                      onClick={() => setInitiativeDialog('manual')}
                      className="px-3 py-2 bg-zinc-950 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      <Icon name="pencil" /> Iniciativa Manual
                    </button>

                    {isNarrativeCombatActive(campaign.seriesRules, true) && (
                      <button
                        type="button"
                        onClick={handleBuildNarrativeFixedOrder}
                        className="px-3 py-2 bg-cyan-950/70 hover:bg-cyan-800 text-cyan-200 border border-cyan-700 rounded-xl text-xs font-bold transition cursor-pointer"
                        title="Iniciativa Fixa (Combate Narrativo): bônus + 3×d20; jogadores vencem empate"
                      >
                        <Icon name="zap" /> Ordem Fixa (Narrativo)
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setActiveDMTab('bestiary')}
                      className="px-3 py-2 bg-red-950/60 hover:bg-red-900 text-red-200 border border-red-800 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      <Icon name="ghost" /> Puxar Ameaça do Bloco
                    </button>

                    {combatants.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCombatants([]);
                          setCurrentTurnIndex(0);
                          setRoundNumber(1);
                        }}
                        className="px-2.5 py-2 bg-zinc-950 hover:bg-red-950 text-zinc-400 hover:text-red-300 border border-zinc-800 rounded-xl text-xs font-semibold transition cursor-pointer"
                      >
                        Encerrar Combate
                      </button>
                    )}
                  </div>
                </div>

                {(isPlayingWithoutMapActive(campaign.seriesRules, true) ||
                  isNarrativeCombatActive(campaign.seriesRules, true)) && (
                  <details className="text-[11px] text-zinc-300 bg-zinc-950/60 border border-cyan-900/50 rounded-xl px-3 py-2">
                    <summary className="cursor-pointer font-bold text-cyan-300">
                      Referência de Zonas ({isPlayingWithoutMapActive(campaign.seriesRules, true) ? '7 Categorias — Jogando sem Mapa' : '4 Zonas Narrativas'})
                    </summary>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {(isPlayingWithoutMapActive(campaign.seriesRules, true)
                        ? SAH_DISTANCE_ZONES_7
                        : SAH_NARRATIVE_ZONES_4
                      ).map((z) => (
                        <span
                          key={z.id}
                          className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px]"
                        >
                          <strong>{z.label}</strong>: {z.rangeMeters}
                        </span>
                      ))}
                    </div>
                  </details>
                )}

                {combatants.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-4">
                    Nenhum combate em andamento. Peça iniciativa aos jogadores, digite a iniciativa manualmente ou envie criaturas pela aba Ameaças.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-[11px] text-zinc-400">
                        Ordem de Turnos (Edite os números à esquerda para reordenar manualmente)
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={handlePrevTurn}
                          className="px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded text-xs font-bold cursor-pointer"
                        >
                          <Icon name="arrow-left" size={15} /> Anterior
                        </button>
                        <button
                          type="button"
                          onClick={handleNextTurn}
                          className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded text-xs font-bold cursor-pointer"
                        >
                          Próximo turno <Icon name="arrow-left" size={15} className="rotate-180" />
                        </button>
                      </div>
                    </div>

                    {combatants.map((c, index) => {
                      const isCurrentTurn = index === currentTurnIndex;
                      const dmgParsed = c.damageFormula ? parseFormula(c.damageFormula) : null;
                      const matchedPlayer = !c.isNPC
                        ? campaign.characters.find((ch) => ch.id === c.characterId)
                        : undefined;
                      const combatantImg = c.imageUrl || matchedPlayer?.portraitUrl;

                      return (
                        <div
                          key={c.id}
                          className={`p-3 rounded-xl border flex flex-wrap justify-between items-center gap-3 transition ${
                            isCurrentTurn
                              ? 'bg-amber-950/30 border-amber-500 shadow-md shadow-amber-950/30'
                              : 'bg-zinc-950 border-zinc-800'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="number"
                              value={c.initiative}
                              onChange={(e) =>
                                handleManualInitiativeChange(c.id, Number(e.target.value))
                              }
                              className="w-14 bg-zinc-900 border border-zinc-700 rounded-lg py-1 text-center font-mono text-sm font-extrabold text-amber-400"
                            />

                            {combatantImg ? (
                              <img
                                src={combatantImg}
                                alt={c.name}
                                className="w-12 h-12 rounded-xl object-cover border border-amber-500/60 shrink-0"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-lg font-bold text-amber-400 shrink-0">
                                {c.isNPC ? <Icon name="ghost" size={18} /> : c.name.substring(0, 2).toUpperCase()}
                              </div>
                            )}

                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-sm text-white">{c.name}</span>
                                <span
                                  className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded ${
                                    c.isNPC
                                      ? 'bg-red-950 text-red-300 border border-red-800'
                                      : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                  }`}
                                >
                                  {c.isNPC ? 'Ameaça' : 'Jogador'}
                                </span>
                                {c.isNPC && c.vd !== undefined && (
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-200 border border-zinc-700">
                                    VD {c.vd}
                                  </span>
                                )}
                                {c.isNPC && c.defense !== undefined && c.defense > 0 && (
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-zinc-900 text-amber-400 border border-zinc-700">
                                    <Icon name="shield" /> DEF {c.defense}
                                  </span>
                                )}
                                {c.isNPC &&
                                  c.hpCurrent !== undefined &&
                                  c.hpMax !== undefined &&
                                  c.hpCurrent > 0 &&
                                  c.hpCurrent <= Math.floor(c.hpMax / 2) && (
                                    <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-orange-950 text-orange-300 border border-orange-700">
                                      Machucado
                                    </span>
                                  )}
                                {isCurrentTurn && (
                                  <span className="text-[10px] font-extrabold uppercase bg-amber-500 text-zinc-950 px-2 py-0.5 rounded animate-pulse">
                                    <Icon name="flame" /> Turno Atual
                                  </span>
                                )}
                              </div>
                              {c.isNPC && (c.resistances || c.vulnerabilities) && (
                                <div className="flex flex-wrap gap-2 mt-0.5 text-[10px] text-zinc-400">
                                  {c.resistances && (
                                    <span>
                                      <strong className="text-amber-400/90">RD:</strong>{' '}
                                      {c.resistances}
                                    </span>
                                  )}
                                  {c.vulnerabilities && (
                                    <span>
                                      <strong className="text-rose-400">Vuln:</strong>{' '}
                                      {c.vulnerabilities}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {c.isNPC && c.hpCurrent !== undefined && c.hpMax !== undefined && (
                              <div className="flex items-center gap-1 bg-zinc-900 px-2 py-1 rounded-lg border border-zinc-800">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateNPCHp(c.id, -5)}
                                  className="trpg-tap px-1.5 py-0.5 bg-red-950 text-red-300 rounded text-xs font-mono font-bold cursor-pointer"
                                >
                                  -5
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateNPCHp(c.id, -1)}
                                  className="trpg-tap px-1.5 py-0.5 bg-red-950 text-red-300 rounded text-xs font-mono font-bold cursor-pointer"
                                >
                                  -1
                                </button>
                                <span className="text-xs font-mono font-bold text-red-400 px-1">
                                  <Icon name="heart" /> {c.hpCurrent}/{c.hpMax}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateNPCHp(c.id, 1)}
                                  className="trpg-tap px-1.5 py-0.5 bg-emerald-950 text-emerald-300 rounded text-xs font-mono font-bold cursor-pointer"
                                >
                                  +1
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateNPCHp(c.id, 5)}
                                  className="trpg-tap px-1.5 py-0.5 bg-emerald-950 text-emerald-300 rounded text-xs font-mono font-bold cursor-pointer"
                                >
                                  +5
                                </button>
                              </div>
                            )}

                            {c.isNPC && c.attacks && c.attacks.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {c.attacks.map((atk) => {
                                  const atkDmg = parseFormula(atk.damageFormula);
                                  const extraDice = atk.extraDamage?.map((ed) => ({
                                    count: ed.count,
                                    sides: ed.sides,
                                    label: ed.label,
                                  }));
                                  return (
                                    <div
                                      key={atk.id}
                                      className="flex items-center gap-1 bg-zinc-900/90 border border-zinc-800 rounded-lg px-1.5 py-1"
                                    >
                                      <span className="text-[10px] font-bold text-zinc-300 px-1">
                                        {atk.name}
                                        {atk.multiAttack ? ` (${atk.multiAttack})` : ''}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onRollDice(
                                            c.name,
                                            campaign.system,
                                            `${atk.name}${atk.multiAttack ? ` ${atk.multiAttack}` : ''} (${c.name})`,
                                            atk.diceCount,
                                            20,
                                            atk.attackBonus,
                                            isSecretRoll
                                          )
                                        }
                                        className="px-1.5 py-0.5 bg-zinc-950 hover:bg-amber-600 text-amber-400 hover:text-white border border-zinc-700 rounded text-[11px] font-mono font-bold cursor-pointer"
                                      >
                                        <Icon name="target" /> +{atk.attackBonus}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onRollDice(
                                            c.name,
                                            campaign.system,
                                            `Dano: ${atk.name} (${c.name})`,
                                            atkDmg.count,
                                            atkDmg.sides,
                                            atkDmg.modifier,
                                            isSecretRoll,
                                            false,
                                            undefined,
                                            extraDice
                                          )
                                        }
                                        className="px-1.5 py-0.5 bg-zinc-950 hover:bg-red-700 text-red-400 hover:text-white border border-zinc-700 rounded text-[11px] font-mono font-bold cursor-pointer"
                                      >
                                        <Icon name="sangue" /> {atk.damageFormula}
                                        {atk.extraDamage?.length
                                          ? `+${atk.extraDamage.map((e) => e.formula).join('+')}`
                                          : ''}
                                      </button>
                                      {isNarrativeCombatActive(campaign.seriesRules, true) && (() => {
                                        const avgNpc = computeNarrativeAverageDamage(
                                          atk.damageFormula,
                                          parseCritMultiplierFromRange(atk.critRange),
                                          {
                                            extraDiceFormulas: atk.extraDamage?.map((e) => e.formula),
                                          }
                                        );
                                        return (
                                          <span
                                            className="px-1.5 py-0.5 rounded bg-cyan-950/60 text-cyan-200 border border-cyan-800/60 text-[10px] font-mono"
                                            title="Dano Médio (Combate Narrativo)"
                                          >
                                            Médio {avgNpc.avgNormal} / Crít {avgNpc.avgCrit}
                                          </span>
                                        );
                                      })()}
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              c.isNPC &&
                              dmgParsed && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onRollDice(
                                        c.name,
                                        campaign.system,
                                        `${c.attackName || 'Ataque'} (${c.name})`,
                                        c.attackDice || 1,
                                        20,
                                        c.attackBonus || 0,
                                        isSecretRoll
                                      )
                                    }
                                    className="px-2 py-1 bg-zinc-900 hover:bg-amber-600 text-amber-400 hover:text-white border border-zinc-700 rounded text-xs font-mono font-bold cursor-pointer"
                                  >
                                    <Icon name="target" /> +{c.attackBonus}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onRollDice(
                                        c.name,
                                        campaign.system,
                                        `Dano: ${c.attackName || c.name}`,
                                        dmgParsed.count,
                                        dmgParsed.sides,
                                        dmgParsed.modifier,
                                        isSecretRoll
                                      )
                                    }
                                    className="px-2 py-1 bg-zinc-900 hover:bg-red-700 text-red-400 hover:text-white border border-zinc-700 rounded text-xs font-mono font-bold cursor-pointer"
                                  >
                                    <Icon name="sangue" /> {c.damageFormula}
                                  </button>
                                </>
                              )
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setCombatants(combatants.filter((item) => item.id !== c.id))
                              }
                              className="text-xs text-zinc-500 hover:text-red-400 px-1.5 cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {campaign.system === 'ordem-paranormal' && campaign.seriesRules?.patentEvolution && (
                <div className="p-4 rounded-xl bg-zinc-950/85 border border-amber-500/40 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
                        <Icon name="award" size={15} /> Pontos de Prestígio por Missão (Evolução por Patentes)
                      </h4>
                      <p className="text-[11px] text-zinc-400">
                        {SAH_MISSION_PRESTIGE_EVENTS.map((ev) => `${ev.label}: ${ev.delta > 0 ? `+${ev.delta}` : ev.delta}`).join(' • ')}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs font-black font-mono">
                      Total:{' '}
                      {(() => {
                        const d = computeMissionPrestigeDelta({
                          caseSolved: missionCaseSolved,
                          extraClues: missionExtraClues,
                          innocentDeaths: missionInnocentDeaths,
                          partyDeaths: missionPartyDeaths,
                          manualDelta: missionManualDelta,
                        });
                        return `${d >= 0 ? `+${d}` : d} PP`;
                      })()}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end">
                    <label className="flex items-center gap-2 p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={missionCaseSolved}
                        onChange={(e) => setMissionCaseSolved(e.target.checked)}
                        className="accent-amber-500"
                      />
                      <span>Caso Solucionado (+10)</span>
                    </label>
                    <label className="block text-[11px] text-zinc-300">
                      <span className="block font-semibold mb-1">Pistas Extras (+2, máx. 3)</span>
                      <input
                        type="number"
                        min={0}
                        max={3}
                        value={missionExtraClues}
                        onChange={(e) =>
                          setMissionExtraClues(Math.max(0, Math.min(3, Math.trunc(Number(e.target.value) || 0))))
                        }
                        className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-white font-mono"
                      />
                    </label>
                    <label className="block text-[11px] text-zinc-300">
                      <span className="block font-semibold mb-1">Inocentes Mortos (−2)</span>
                      <input
                        type="number"
                        min={0}
                        value={missionInnocentDeaths}
                        onChange={(e) =>
                          setMissionInnocentDeaths(Math.max(0, Math.trunc(Number(e.target.value) || 0)))
                        }
                        className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-white font-mono"
                      />
                    </label>
                    <label className="block text-[11px] text-zinc-300">
                      <span className="block font-semibold mb-1">Baixas na Equipe (−5)</span>
                      <input
                        type="number"
                        min={0}
                        value={missionPartyDeaths}
                        onChange={(e) =>
                          setMissionPartyDeaths(Math.max(0, Math.trunc(Number(e.target.value) || 0)))
                        }
                        className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-white font-mono"
                      />
                    </label>
                    <label className="block text-[11px] text-zinc-300">
                      <span className="block font-semibold mb-1">Ajuste Extra (±PP)</span>
                      <input
                        type="number"
                        value={missionManualDelta}
                        onChange={(e) =>
                          setMissionManualDelta(Math.trunc(Number(e.target.value) || 0))
                        }
                        className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-white font-mono"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-zinc-400">
                      Perder Prestígio nunca rebaixa a patente atual (SaH p. 109).
                    </span>
                    <button
                      type="button"
                      disabled={
                        isApplyingMissionPrestige ||
                        computeMissionPrestigeDelta({
                          caseSolved: missionCaseSolved,
                          extraClues: missionExtraClues,
                          innocentDeaths: missionInnocentDeaths,
                          partyDeaths: missionPartyDeaths,
                          manualDelta: missionManualDelta,
                        }) === 0
                      }
                      onClick={handleApplyMissionPrestige}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-zinc-950 text-xs font-extrabold cursor-pointer"
                    >
                      {isApplyingMissionPrestige ? 'Aplicando...' : 'Aplicar Prestígio à Equipe'}
                    </button>
                  </div>
                </div>
              )}

              {/* CARTÕES TÁTICOS DOS JOGADORES */}
              <h3 className="text-base font-semibold text-zinc-100">
                <Icon name="shield" /> Grupo de Personagens na Mesa ({campaign.characters.length})
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {campaign.characters.map((char) => {
                  const raw = (char.sheetData || {}) as Record<string, any>;
                  const abilities: CharacterAbility[] = Array.isArray(raw.abilities)
                    ? raw.abilities
                    : [];
                  const conditions: ActiveCondition[] = Array.isArray(raw.conditions)
                    ? raw.conditions
                    : [];
                  const levelOrNex =
                    char.system === 'ordem-paranormal'
                      ? getEffectiveClassProgressionNex(raw as any, campaign.seriesRules, true)
                      : Number(raw.level ?? 1);

                  const bonuses = calculateActiveBonuses(
                    char.system,
                    levelOrNex,
                    abilities,
                    char.inventory || [],
                    conditions,
                    Array.isArray(raw.sceneEffects) ? raw.sceneEffects : [],
                    char.system === 'ordem-paranormal' ? (raw as any) : undefined,
                    char.system === 'ordem-paranormal' ? campaign.seriesRules : undefined,
                    true
                  );
                  const pdActiveCard =
                    char.system === 'ordem-paranormal' &&
                    isDeterminationPointsActive(campaign.seriesRules, true, raw as any);
                  const pdCardState = pdActiveCard
                    ? resolveOrdemPdState(raw as any, bonuses, campaign.seriesRules, true)
                    : null;
                  const debInjActiveCard =
                    char.system === 'ordem-paranormal' &&
                    Boolean(campaign.seriesRules?.debilitatingInjuries);
                  const injuriesActiveCard =
                    char.system === 'ordem-paranormal' &&
                    Boolean(campaign.seriesRules?.injuries);
                  const debInjuriesCard: OrdemDebilitatingInjury[] = Array.isArray(
                    raw.debilitatingInjuries
                  )
                    ? raw.debilitatingInjuries
                    : [];
                  const permLesoesCard: OrdemPermanentLesao[] = Array.isArray(
                    raw.permanentLesoes
                  )
                    ? raw.permanentLesoes
                    : [];

                  const agiOrDes =
                    char.system === 'ordem-paranormal'
                      ? Number(raw.attributes?.agi ?? 1) + (bonuses.attributes['agi'] || 0)
                      : Number(raw.attributes?.destreza ?? 1) +
                        (bonuses.attributes['destreza'] || 0);
                  const totalDefense = 10 + agiOrDes + bonuses.defense;

                  const strengthVal =
                    char.system === 'ordem-paranormal'
                      ? Number(raw.attributes?.for ?? 1) + (bonuses.attributes['for'] || 0)
                      : Number(raw.attributes?.forca ?? 1) + (bonuses.attributes['forca'] || 0);
                  const maxLoad =
                    (char.system === 'ordem-paranormal'
                      ? Math.max(2, strengthVal * 5)
                      : 10 + Math.max(0, strengthVal * 2)) + bonuses.loadLimit;
                  const currentLoad = (char.inventory || []).reduce(
                    (acc, i) => acc + i.slots * i.quantity,
                    0
                  );

                  return (
                    <div
                      key={char.id}
                      className="trpg-card p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="flex flex-col gap-3">
                        <div className="flex flex-col gap-3">
                          <div className="flex items-center gap-3.5 min-w-0">
                            {char.portraitUrl ? (
                              <img
                                src={char.portraitUrl}
                                alt={char.name}
                                className="w-16 h-16 rounded-lg object-cover border border-zinc-700 shrink-0 bg-zinc-950"
                              />
                            ) : (
                              <div className="w-16 h-16 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-center text-2xl trpg-display text-zinc-300 shrink-0">
                                {char.name.substring(0, 2).toUpperCase()}
                              </div>
                            )}

                            <div className="min-w-0">
                              <h4 className="text-xl trpg-display text-zinc-100 leading-tight truncate">
                                {char.name}
                              </h4>
                              <span className="text-xs text-zinc-500 block truncate">@{char.owner.username}</span>
                              <span className="text-xs text-zinc-400 block truncate">
                                {char.system === 'ordem-paranormal'
                                  ? `${raw.characterClass || 'Combatente'} • NEX ${levelOrNex}%`
                                  : `${raw.race || 'Humano'} ${raw.characterClass || 'Guerreiro'} • Nv ${levelOrNex}`}
                              </span>
                            </div>
                          </div>

                          <dl className="flex items-center gap-4 text-sm">
                            <div className="flex items-center gap-1.5">
                              <dt className="text-zinc-500 flex items-center gap-1">
                                <Icon name="shield" size={14} /> Defesa
                              </dt>
                              <dd className="trpg-num font-semibold text-zinc-100">{totalDefense}</dd>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <dt className="text-zinc-500 flex items-center gap-1">
                                <Icon name="backpack" size={14} /> Carga
                              </dt>
                              <dd className={`trpg-num font-semibold ${currentLoad > maxLoad ? 'text-red-300' : 'text-zinc-100'}`}>
                                {currentLoad}/{maxLoad}
                              </dd>
                            </div>
                          </dl>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          {conditions.map((cond) => (
                            <span
                              key={cond.id}
                              className="px-2 py-0.5 bg-red-950/80 border border-red-700 text-red-200 rounded-full text-[11px] font-bold flex items-center gap-1"
                            >
                              <Icon name="sangue" /> {cond.name}
                              <button
                                type="button"
                                onClick={() => handleRemoveConditionFromChar(char, cond.id)}
                                className="text-red-400 hover:text-white ml-1 cursor-pointer"
                              >
                                ✕
                              </button>
                            </span>
                          ))}

                          <button
                            type="button"
                            onClick={() =>
                              setConditionPickerCharId(
                                conditionPickerCharId === char.id ? null : char.id
                              )
                            }
                            className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-full text-[10px] font-bold transition cursor-pointer"
                          >
                            + Condição
                          </button>
                        </div>

                        {char.system === 'ordem-paranormal' &&
                          (hasDyingCondition(conditions) || deathAtOf(raw)) && (
                            <div className="flex flex-wrap items-center gap-2">
                              <DyingTracker
                                max={getDyingTurnsToDie(raw.abilities)}
                                turns={dyingTurnsOf(raw)}
                                dead={Boolean(deathAtOf(raw))}
                                onSetTurns={(n) => {
                                  updateDyingState(char.id, {
                                    dyingTurns: n,
                                    ...(n >= getDyingTurnsToDie(raw.abilities) ? { deathAt: Date.now() } : {}),
                                    ...(n === 2 && injuriesActiveCard && !raw.lesaoCheckedInScene
                                      ? { lesaoCheckPending: true }
                                      : {}),
                                  });
                                }}
                              />
                              {deathAtOf(raw) ? (
                                <button
                                  type="button"
                                  className="trpg-btn-quiet trpg-btn-sm"
                                  onClick={() => handleUndoDeath(char)}
                                >
                                  <Icon name="undo" size={14} /> Desfazer morte
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="trpg-btn-secondary trpg-btn-sm"
                                  onClick={() => handleStabilizeCharacter(char)}
                                  title="Medicina DT 20 (+5 por vez já estabilizado na cena) ou efeito específico"
                                >
                                  <Icon name="heart-pulse" size={14} /> Estabilizar
                                </button>
                              )}
                            </div>
                          )}

                        {conditionPickerCharId === char.id && (
                          <div className="bg-zinc-950 border border-red-900/60 p-2.5 rounded-xl flex flex-wrap gap-1.5 mt-1">
                            {compendiumConditions.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => handleApplyConditionToChar(char, c)}
                                className="px-2 py-1 bg-red-950/60 hover:bg-red-800 text-red-200 border border-red-800 rounded text-[11px] font-semibold cursor-pointer"
                              >
                                + {c.name}
                              </button>
                            ))}
                          </div>
                        )}

                        {char.system === 'ordem-paranormal' &&
                          Boolean(deathAtOf(raw)) &&
                          isResoluteInspirationActive(campaign.seriesRules, true) && (
                            <ResoluteInspirationPanel
                              compact
                              roundKey={combatants.length > 0 ? roundNumber : null}
                              deadCharacterName={char.name}
                              allies={campaign.characters
                                .filter((c) => c.id !== char.id && !deathAtOf(c.sheetData || {}))
                                .map((c) => ({ id: c.id, name: c.name }))}
                              pdActive={pdActiveCard}
                              onApplyToAlly={(allyId, entry, rollVal, healNums) =>
                                handleApplyResoluteFromDM(char.name, allyId, entry, rollVal, healNums)
                              }
                            />
                          )}
                      </div>

                      <div className="flex flex-col gap-2.5 bg-zinc-950 p-3.5 rounded-xl border border-zinc-800/80">
                        {(pdActiveCard
                          ? char.vitals.filter((bar) => bar.id === 'pv')
                          : char.vitals
                        ).map((bar) => {
                          const effectiveMax = Math.max(1, bar.max + (bonuses.vitalMax[bar.id] || 0));
                          const pct = Math.max(0, Math.min(100, (bar.current / effectiveMax) * 100));

                          const tempAmount =
                            bar.id === 'pv'
                              ? Number(raw.tempHp || 0)
                              : bar.id === 'pe'
                              ? Number(raw.tempPe || 0)
                              : 0;
                          const tempMax =
                            bar.id === 'pv'
                              ? Number(raw.tempHpMax || 0)
                              : bar.id === 'pe'
                              ? Number(raw.tempPeMax || 0)
                              : 0;

                          return (
                            <div key={bar.id} className="flex flex-col gap-1">
                              <div className="flex flex-wrap justify-between items-center gap-x-2 gap-y-1 text-xs">
                                <span className="font-bold text-zinc-300 flex items-center gap-1.5">
                                  <span>{bar.label}</span>
                                </span>
                                <div className="flex items-center gap-1.5 ml-auto">
                                  <button
                                    type="button"
                                    onClick={() => handleQuickVitalChange(char, bar.id, -5)}
                                    className="trpg-tap px-1.5 py-0.5 bg-red-950 hover:bg-red-800 text-red-300 rounded text-xs font-mono font-bold cursor-pointer"
                                  >
                                    -5
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleQuickVitalChange(char, bar.id, -1)}
                                    className="trpg-tap px-1.5 py-0.5 bg-red-950 hover:bg-red-800 text-red-300 rounded text-xs font-mono font-bold cursor-pointer"
                                  >
                                    -1
                                  </button>
                                  <span className="font-mono font-extrabold text-white min-w-[54px] text-center">
                                    {bar.current}/{effectiveMax}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleQuickVitalChange(char, bar.id, 1)}
                                    className="trpg-tap px-1.5 py-0.5 bg-emerald-950 hover:bg-emerald-800 text-emerald-300 rounded text-xs font-mono font-bold cursor-pointer"
                                  >
                                    +1
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleQuickVitalChange(char, bar.id, 5)}
                                    className="trpg-tap px-1.5 py-0.5 bg-emerald-950 hover:bg-emerald-800 text-emerald-300 rounded text-xs font-mono font-bold cursor-pointer"
                                  >
                                    +5
                                  </button>
                                </div>
                              </div>

                              <div className="w-full h-2.5 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
                                <div
                                  className="h-full transition-all duration-200 ease-out"
                                  style={{ width: `${pct}%`, backgroundColor: bar.id === 'pv' ? 'var(--trpg-pv)' : bar.id === 'san' ? 'var(--trpg-san)' : bar.id === 'pe' ? 'var(--trpg-pe)' : bar.color }}
                                />
                              </div>

                              {(bar.id === 'pv' || bar.id === 'pe') && (
                                <TempVitalBar
                                  current={tempAmount}
                                  max={tempMax}
                                  barId={bar.id}
                                  size="sm"
                                />
                              )}
                            </div>
                          );
                        })}

                        {pdActiveCard && pdCardState && (
                          <div className="flex flex-col gap-1.5 pt-1 border-t border-zinc-800/70">
                            <div className="flex justify-between items-center text-xs gap-1 flex-wrap">
                              <span className="font-bold text-zinc-200 flex items-center gap-1.5">
                                <span>PD (Determinação)</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                                    pdCardState.isEnlouquecendo
                                      ? 'bg-red-950 text-red-200 border border-red-700'
                                      : pdCardState.isPerturbado
                                      ? 'bg-amber-950 text-amber-200 border border-amber-700'
                                      : 'bg-emerald-950/70 text-emerald-300 border border-emerald-800'
                                  }`}
                                >
                                  {pdCardState.isEnlouquecendo
                                    ? 'Enlouquecendo'
                                    : pdCardState.isPerturbado
                                    ? 'Perturbado'
                                    : 'Determinado'}
                                </span>
                              </span>
                              <div className="flex items-center gap-1">
                                {[-5, -1].map((d) => (
                                  <button
                                    key={d}
                                    type="button"
                                    onClick={() =>
                                      handleDMPdAdjust(
                                        char,
                                        pdCardState.effectivePdMax,
                                        pdCardState.isMonstruoso75Plus,
                                        d
                                      )
                                    }
                                    title="Gastar PD"
                                    className="trpg-tap px-1.5 py-0.5 bg-amber-950/70 hover:bg-amber-800 text-amber-200 rounded text-xs font-mono font-bold cursor-pointer"
                                  >
                                    {d}
                                  </button>
                                ))}
                                <span className="font-mono font-extrabold text-white min-w-[54px] text-center">
                                  {pdCardState.pdCurrent}/{pdCardState.effectivePdMax}
                                </span>
                                {[1, 5].map((d) => (
                                  <button
                                    key={d}
                                    type="button"
                                    onClick={() =>
                                      handleDMPdAdjust(
                                        char,
                                        pdCardState.effectivePdMax,
                                        pdCardState.isMonstruoso75Plus,
                                        d
                                      )
                                    }
                                    title="Recuperar PD"
                                    className="trpg-tap px-1.5 py-0.5 bg-emerald-950 hover:bg-emerald-800 text-emerald-300 rounded text-xs font-mono font-bold cursor-pointer"
                                  >
                                    +{d}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="w-full h-2.5 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
                              <div
                                className="h-full transition-all duration-200 ease-out"
                                style={{
                                  width: `${Math.max(
                                    0,
                                    Math.min(
                                      100,
                                      (pdCardState.pdCurrent / Math.max(1, pdCardState.effectivePdMax)) *
                                        100
                                    )
                                  )}%`,
                                  backgroundColor: 'var(--trpg-pe)',
                                }}
                              />
                            </div>

                            <TempVitalBar
                              current={pdCardState.tempPd}
                              max={pdCardState.tempPdMax}
                              barId="pe"
                              size="sm"
                            />

                            <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
                              <span className="text-[10px] font-bold text-purple-300">
                                Dano Mental:
                              </span>
                              <div className="flex items-center gap-1">
                                {[1, 2, 5].map((dmg) => (
                                  <button
                                    key={dmg}
                                    type="button"
                                    onClick={() =>
                                      handleDMPdMentalDamage(
                                        char,
                                        pdCardState.effectivePdMax,
                                        {
                                          isMonstruoso75Plus: pdCardState.isMonstruoso75Plus,
                                          isMonstruoso99: pdCardState.isMonstruoso99,
                                        },
                                        dmg
                                      )
                                    }
                                    className="px-1.5 py-0.5 bg-purple-950/80 hover:bg-purple-800 text-purple-200 border border-purple-800/70 rounded text-[10px] font-mono font-bold cursor-pointer"
                                  >
                                    -{dmg}
                                  </button>
                                ))}
                                {pdCardState.isEnlouquecendo && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      mutateDMSheetWithSync(char, (r) => ({
                                        nextSheet: {
                                          ...r,
                                          pdMentalState:
                                            pdCardState.isMonstruoso75Plus ||
                                            isPdBelowHalf(pdCardState.pdCurrent, pdCardState.effectivePdMax)
                                              ? 'perturbado'
                                              : 'sao',
                                        },
                                        patch: {
                                          pdMentalState:
                                            pdCardState.isMonstruoso75Plus ||
                                            isPdBelowHalf(pdCardState.pdCurrent, pdCardState.effectivePdMax)
                                              ? 'perturbado'
                                              : 'sao',
                                        },
                                        log: {
                                          category: 'condition',
                                          summary: 'Acalmado pelo Mestre (saiu de Enlouquecendo)',
                                          tone: 'success',
                                        },
                                      }))
                                    }
                                    className="px-1.5 py-0.5 bg-emerald-950 hover:bg-emerald-800 text-emerald-200 border border-emerald-700 rounded text-[10px] font-bold cursor-pointer"
                                  >
                                    Acalmar
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {(debInjActiveCard || injuriesActiveCard) && (
                        <div className="flex flex-col gap-1.5 bg-zinc-950/70 p-2.5 rounded-xl border border-zinc-800/80 text-[11px]">
                          {debInjActiveCard && (
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="font-bold text-red-300">
                                Ferim. Debilitantes ({debInjuriesCard.length}):
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDMAddDebInjury(char)}
                                title="Aplicar Dano Massivo manualmente (sorteia 1d6 na tabela)"
                                className="px-2 py-0.5 rounded bg-red-950/70 hover:bg-red-800 text-red-200 border border-red-800/70 text-[10px] font-bold cursor-pointer"
                              >
                                + Dano Massivo (1d6)
                              </button>
                              {debInjuriesCard.length > 0 && (
                                <div className="w-full flex flex-wrap gap-1 mt-0.5">
                                  {debInjuriesCard.map((inj) => (
                                    <span
                                      key={inj.id}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-950/60 border border-red-800/70 text-[10px] text-red-200 font-semibold"
                                    >
                                      {INJURY_ATTRIBUTE_LABELS[inj.attribute]} (-1d20)
                                      <button
                                        type="button"
                                        onClick={() =>
                                          mutateDMSheetWithSync(char, (r) => {
                                            const nextList = debInjuriesCard.map((x) =>
                                              x.id === inj.id
                                                ? { ...x, treatedInInterlude: !x.treatedInInterlude }
                                                : x
                                            );
                                            return {
                                              nextSheet: { ...r, debilitatingInjuries: nextList },
                                              patch: { debilitatingInjuries: nextList },
                                            };
                                          })
                                        }
                                        className={`cursor-pointer ${
                                          inj.treatedInInterlude
                                            ? 'text-emerald-300 font-bold'
                                            : 'text-zinc-400 hover:text-emerald-300'
                                        }`}
                                        title="Marcar/desmarcar tratado com Medicina DT 20"
                                      >
                                        ✓
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          mutateDMSheetWithSync(char, (r) => {
                                            const nextList = debInjuriesCard.filter(
                                              (x) => x.id !== inj.id
                                            );
                                            return {
                                              nextSheet: { ...r, debilitatingInjuries: nextList },
                                              patch: { debilitatingInjuries: nextList },
                                            };
                                          })
                                        }
                                        className="text-red-300 hover:text-white cursor-pointer"
                                        title="Remover ferimento"
                                      >
                                        ×
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {injuriesActiveCard && (
                            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-zinc-800/70 first:border-t-0 first:pt-0">
                              <span className="font-bold text-amber-300">
                                Lesões ({permLesoesCard.length})
                                {raw.lesaoCheckPending ? ' • Teste Vigor DT 10 pendente!' : ':'}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDMRollLesao(
                                      char,
                                      Number(raw.attributes?.vig ?? 1) +
                                        (bonuses.attributes['vig'] || 0) +
                                        bonuses.skillDiceAll +
                                        (bonuses.skillDice['vig'] || 0)
                                    )
                                  }
                                  className="px-2 py-0.5 rounded bg-amber-950/70 hover:bg-amber-800 text-amber-200 border border-amber-700/70 text-[10px] font-bold cursor-pointer"
                                >
                                  Teste de Lesão (Vigor DT 10)
                                </button>
                                {raw.lesaoCheckPending && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      mutateDMSheetWithSync(char, (r) => ({
                                        nextSheet: {
                                          ...r,
                                          lesaoCheckPending: false,
                                          lesaoCheckedInScene: true,
                                        },
                                        patch: {
                                          lesaoCheckPending: false,
                                          lesaoCheckedInScene: true,
                                        },
                                      }))
                                    }
                                    className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 text-[10px] cursor-pointer"
                                  >
                                    Dispensar
                                  </button>
                                )}
                              </div>
                              {permLesoesCard.length > 0 && (
                                <div className="w-full flex flex-wrap gap-1 mt-0.5">
                                  {permLesoesCard.map((l) => (
                                    <span
                                      key={l.id}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-950/60 border border-amber-700/70 text-[10px] text-amber-200 font-semibold"
                                    >
                                      -1 {INJURY_ATTRIBUTE_LABELS[l.attribute]}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          mutateDMSheetWithSync(char, (r) => {
                                            const nextList = permLesoesCard.filter(
                                              (x) => x.id !== l.id
                                            );
                                            return {
                                              nextSheet: { ...r, permanentLesoes: nextList },
                                              patch: { permanentLesoes: nextList },
                                            };
                                          })
                                        }
                                        className="text-amber-300 hover:text-white cursor-pointer"
                                        title="Remover lesão"
                                      >
                                        ×
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onInspectCharacter(char.id)}
                          className="flex-1 py-2 bg-zinc-800 hover:bg-amber-600 text-zinc-200 hover:text-white rounded-xl text-xs font-bold transition cursor-pointer"
                        >
                          <Icon name="search" /> Inspecionar / Editar Ficha Completa
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (
                              !window.confirm(
                                `Remover "${char.name}" desta campanha? A ficha voltará intacta para o Cofre de @${char.owner.username}.`
                              )
                            )
                              return;
                            try {
                              await removeCharacterFromCampaign(campaign.id, char.id);
                              onBroadcastCharacterSync(char.id);
                              loadScreenData(true);
                            } catch (err: any) {
                              alert(err.message);
                            }
                          }}
                          className="px-3 py-2 bg-zinc-950 hover:bg-red-950 text-zinc-500 hover:text-red-300 border border-zinc-800 rounded-xl text-xs font-bold transition cursor-pointer"
                          title="Remover personagem desta campanha (Devolve ao Cofre)"
                        >
                          <Icon name="logout" /> Remover
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {activeDMTab === 'bestiary' && (
            <BestiaryManager
              system={campaign.system}
              campaignId={campaign.id}
              campaignBestiaryImages={campaign.bestiaryImages}
              isAdmin={isAdmin}
              allowedSources={(campaign as any).allowedSources}
              characters={campaign.characters}
              threats={threats}
              compendiumEntries={compendiumEntries}
              isSecretRoll={isSecretRoll}
              partyTotalNex={partyTotalNex}
              activeProjectionId={monitorDirector.activeProjection?.id}
              determinationPoints={isDeterminationPointsActive(campaign.seriesRules, true)}
              onUpdateThreats={setThreats}
              onRefreshCompendium={async () => {
                const comp = await fetchCompendium(campaign.system);
                setCompendiumEntries(comp.entries);
              }}
              onToggleProjection={handleToggleProjection}
              onRollDice={onRollDice}
              onSendThreatToCombatManual={handleSendThreatToCombatManual}
              onSendThreatBatchToCombat={handleSendThreatBatchToCombat}
            />
          )}

          {activeDMTab === 'horror' && campaign.system === 'ordem-paranormal' && (
            <HorrorSceneDirector
              scene={monitorDirector.horrorScene}
              characters={campaign.characters}
              onChangeScene={(nextHorrorScene) =>
                setMonitorDirector((prev) => ({
                  ...prev,
                  horrorScene: nextHorrorScene,
                }))
              }
              onApplyPresetToCharacters={handleApplyHorrorPresetToChars}
              onNextRound={handleHorrorNextRound}
              timedEffectsCount={horrorTimedEffectsCount}
              determinationPoints={isDeterminationPointsActive(campaign.seriesRules, true)}
            />
          )}

          {activeDMTab === 'loot' && (
            <LootAndMerchantsManager
              system={campaign.system}
              allowedSources={(campaign as any).allowedSources}
              characters={campaign.characters}
              compendiumEntries={compendiumEntries}
              campaignItems={campaignItems}
              merchants={merchants}
              activeProjectionId={monitorDirector.activeProjection?.id}
              activeMerchantOnMonitorId={monitorDirector.activeMerchantId}
              onUpdateCampaignItems={setCampaignItems}
              onUpdateMerchants={setMerchants}
              onToggleProjection={handleToggleProjection}
              onToggleMerchantOnMonitor={(merchantId) =>
                setMonitorDirector((prev) => ({
                  ...prev,
                  activeMerchantId: prev.activeMerchantId === merchantId ? null : merchantId,
                }))
              }
              onDeliverItemToCharacter={handleDeliverItemToCharacter}
            />
          )}

          {activeDMTab === 'notes' && (
            <NotesAndPostItsManager
              typedNotes={dmNotes}
              onUpdateTypedNotes={setDmNotes}
              postIts={postIts}
              characters={campaign.characters}
              onUpdatePostIts={setPostIts}
              onBroadcastPostIt={onSharePostIt}
            />
          )}

          {activeDMTab === 'monitor' && (
            <MonitorDirectorPanel
              campaignId={campaign.id}
              director={monitorDirector}
              merchants={merchants}
              onChangeDirector={setMonitorDirector}
              onResetMonitor={handleResetSecondMonitor}
            />
          )}

          {activeDMTab === 'activity' && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col gap-4 shadow-lg">
              <div className="flex flex-wrap justify-between items-center gap-3 border-b border-zinc-800 pb-3">
                <div>
                  <h3 className="text-base font-semibold text-zinc-100">
                    <Icon name="note" /> Log Geral de Atividades da Mesa
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Histórico completo de habilidades, rituais, trocas, equipamentos, consumíveis e variações vitais em tempo real.
                  </p>
                </div>

                {sessionActivityLog.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllActivityLog}
                    className="px-3 py-1.5 bg-zinc-950 hover:bg-red-950 text-zinc-400 hover:text-red-300 border border-zinc-800 rounded-xl text-xs font-bold transition cursor-pointer"
                  >
                    <Icon name="trash" /> Limpar Log da Sessão
                  </button>
                )}
              </div>

              {/* Resumo rápido de contadores */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
                  <span className="block text-[10px] uppercase text-zinc-500 font-bold">Total de Eventos</span>
                  <span className="text-lg font-mono font-extrabold text-white">{sessionActivityLog.length}</span>
                </div>
                <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
                  <span className="block text-[10px] uppercase text-zinc-500 font-bold"><Icon name="heart" /> Vitais / Condições</span>
                  <span className="text-lg font-mono font-extrabold text-red-400">
                    {sessionActivityLog.filter((e) => e.category === 'vital' || e.category === 'condition').length}
                  </span>
                </div>
                <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
                  <span className="block text-[10px] uppercase text-zinc-500 font-bold"><Icon name="sparkles" /> Poderes / Rituais</span>
                  <span className="text-lg font-mono font-extrabold text-purple-400">
                    {sessionActivityLog.filter((e) => e.category === 'ability' || e.category === 'interlude').length}
                  </span>
                </div>
                <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
                  <span className="block text-[10px] uppercase text-zinc-500 font-bold"><Icon name="backpack" /> Itens & Trocas</span>
                  <span className="text-lg font-mono font-extrabold text-amber-400">
                    {
                      sessionActivityLog.filter(
                        (e) =>
                          e.category === 'inventory' ||
                          e.category === 'consumable' ||
                          e.category === 'transfer'
                      ).length
                    }
                  </span>
                </div>
              </div>

              {/* Barra de busca, filtro de personagem e categorias */}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={fullLogSearch}
                  onChange={(e) => setFullLogSearch(e.target.value)}
                  placeholder="Buscar no log por item, ritual, poder, dano..."
                  className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
                <select
                  value={fullLogCharFilter}
                  onChange={(e) => setFullLogCharFilter(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 font-semibold"
                >
                  <option value="ALL">Todos os Personagens</option>
                  {campaign.characters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.name}
                    </option>
                  ))}
                  <option value="Mestre">Mestre</option>
                  <option value="Mesa">Mesa</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setFullLogCategoryFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    fullLogCategoryFilter === 'all'
                      ? 'bg-cyan-600 text-white border-cyan-400'
                      : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
                  }`}
                >
                  Tudo ({sessionActivityLog.length})
                </button>
                {(Object.keys(ACTIVITY_CATEGORY_META) as SessionActivityCategory[]).map((cat) => {
                  const meta = ACTIVITY_CATEGORY_META[cat];
                  const count = sessionActivityLog.filter((e) => e.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setFullLogCategoryFilter(cat)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        fullLogCategoryFilter === cat
                          ? 'bg-cyan-600 text-white border-cyan-400'
                          : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
                      }`}
                    >
                      <Icon name={meta.icon} size={14} /> {meta.label} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="max-h-[580px] overflow-y-auto flex flex-col gap-2 pr-1">
                {fullFilteredActivityLog.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-10">
                    Nenhuma atividade registrada com os filtros selecionados.
                  </p>
                ) : (
                  fullFilteredActivityLog.map((entry) => renderActivityCard(entry, false))
                )}
              </div>
            </div>
          )}
        </div>

        {/* COLUNA DIREITA FIXA: DADOS DO MESTRE + LOG */}
        <div className="lg:col-span-4 flex flex-col gap-5 sticky top-6">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-semibold text-zinc-100">
                <Icon name="d20" /> Dados do Mestre
              </h3>

              <button
                type="button"
                onClick={() => setIsSecretRoll(!isSecretRoll)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  isSecretRoll
                    ? 'bg-purple-950/80 border-purple-500 text-purple-200'
                    : 'bg-zinc-950 border-zinc-700 text-zinc-400'
                }`}
              >
                {isSecretRoll ? 'Modo Secreto (Oculto)' : 'Modo Público'}
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {[
                { label: '1d20', c: 1, s: 20 },
                { label: '2d20', c: 2, s: 20 },
                { label: '3d20', c: 3, s: 20 },
                { label: '1d100', c: 1, s: 100 },
                { label: '1d6', c: 1, s: 6 },
                { label: '2d6', c: 2, s: 6 },
                { label: '1d8', c: 1, s: 8 },
                { label: '1d10', c: 1, s: 10 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onRollDice(
                      'Mestre',
                      campaign.system,
                      `Rolagem Rápida (${preset.label})`,
                      preset.c,
                      preset.s,
                      0,
                      isSecretRoll
                    )
                  }
                  className="py-1.5 bg-zinc-950 hover:bg-amber-600 text-zinc-300 hover:text-white border border-zinc-800 rounded-lg text-xs font-mono font-bold transition cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleCustomDMRoll} className="flex flex-col gap-2 pt-2 border-t border-zinc-800">
              <input
                type="text"
                value={dmRollLabel}
                onChange={(e) => setDmRollLabel(e.target.value)}
                placeholder="Motivo (Ex: Teste de Percepção)"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
              />
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] text-zinc-500">Qtd Dados</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={dmDiceCount}
                    onChange={(e) => setDmDiceCount(Number(e.target.value))}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-zinc-500">Faces (d)</label>
                  <select
                    value={dmDiceSides}
                    onChange={(e) => setDmDiceSides(Number(e.target.value))}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-xs font-mono text-white"
                  >
                    <option value={4}>d4</option>
                    <option value={6}>d6</option>
                    <option value={8}>d8</option>
                    <option value={10}>d10</option>
                    <option value={12}>d12</option>
                    <option value={20}>d20</option>
                    <option value={100}>d100</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-zinc-500">Bônus (+/-)</label>
                  <input
                    type="number"
                    value={dmDiceMod}
                    onChange={(e) => setDmDiceMod(Number(e.target.value))}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-xs font-mono text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                className={`w-full py-2 rounded-lg text-xs font-bold transition cursor-pointer mt-1 ${
                  isSecretRoll
                    ? 'bg-purple-700 hover:bg-purple-600 text-white'
                    : 'bg-amber-600 hover:bg-amber-500 text-white'
                }`}
              >
                {isSecretRoll ? 'Rolar em Segredo' : 'Rolar na Mesa'}
              </button>
            </form>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col h-[500px]">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRightPanelFeedTab('activity')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border transition cursor-pointer ${
                    rightPanelFeedTab === 'activity'
                      ? 'bg-cyan-600 text-white border-cyan-400'
                      : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
                  }`}
                >
                  <Icon name="note" /> Atividades ({sessionActivityLog.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelFeedTab('rolls')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border transition cursor-pointer ${
                    rightPanelFeedTab === 'rolls'
                      ? 'bg-amber-600 text-white border-amber-400'
                      : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
                  }`}
                >
                  <Icon name="d20" /> Rolagens ({rollHistory.length})
                </button>
              </div>

              <div className="flex items-center gap-2">
                {rightPanelFeedTab === 'activity' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveDMTab('activity')}
                      className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                    >
                      Expandir
                    </button>
                    {sessionActivityLog.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearAllActivityLog}
                        className="text-xs text-zinc-500 hover:text-zinc-300 cursor-pointer"
                      >
                        Limpar
                      </button>
                    )}
                  </>
                )}
                {rightPanelFeedTab === 'rolls' && rollHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearRolls}
                    className="text-xs text-zinc-500 hover:text-zinc-300 cursor-pointer"
                  >
                    Limpar
                  </button>
                )}
              </div>
            </div>

            {rightPanelFeedTab === 'activity' ? (
              <>
                <div className="flex flex-wrap gap-1 mb-2.5">
                  {[
                    { id: 'all' as const, label: 'Tudo' },
                    { id: 'vital' as const, label: 'Vitais' },
                    { id: 'ability' as const, label: 'Poderes/Rituais' },
                    { id: 'items' as const, label: 'Itens & Trocas' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setQuickActivityFilter(f.id)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                        quickActivityFilter === f.id
                          ? 'bg-cyan-950 text-cyan-200 border-cyan-500/70'
                          : 'bg-zinc-950 text-zinc-500 border-zinc-800 hover:text-zinc-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
                  {quickFilteredActivityLog.length === 0 ? (
                    <p className="text-xs text-zinc-500 text-center my-auto px-4">
                      Nenhuma atividade registrada nesta sessão ainda. Equipar itens, usar poderes/rituais, consumir suprimentos e alterar barras vitais aparecerão aqui em tempo real.
                    </p>
                  ) : (
                    quickFilteredActivityLog.map((entry) => renderActivityCard(entry, true))
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto flex flex-col gap-2.5 pr-1">
                {rollHistory.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center my-auto px-4">
                    Nenhuma rolagem feita na sessão ainda.
                  </p>
                ) : (
                  rollHistory.map((roll) => (
                    <div
                      key={roll.id}
                      className={`p-3 rounded-xl border flex justify-between items-center gap-2 ${
                        roll.isSecret
                          ? 'bg-purple-950/20 border-purple-800/60'
                          : 'bg-zinc-950 border-zinc-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-amber-400 text-xs">{roll.characterName}</span>
                          {roll.isSecret && (
                            <span className="text-[9px] font-mono uppercase bg-purple-950 text-purple-300 border border-purple-700 px-1.5 py-0.5 rounded">
                              <Icon name="conhecimento" /> Secreta
                            </span>
                          )}
                          <span className="text-[10px] text-zinc-500">{roll.timestamp}</span>
                        </div>
                        <p className="text-xs font-semibold text-zinc-200 mt-0.5">{roll.label}</p>
                        <p className="text-[11px] font-mono text-zinc-500 mt-0.5">
                          {roll.formula} → [{roll.rolls.join(', ')}]
                        </p>
                      </div>

                      <div className="text-2xl font-extrabold font-mono text-white bg-zinc-900 px-3 py-1.5 rounded-lg border border-zinc-700">
                        {roll.total}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODAL DO MESTRE: LIBERAR CENA DE INTERLÚDIO */}
      {isDMInterludeModalOpen && campaign.system === 'ordem-paranormal' && (
        <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-indigo-500/60 rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4">
            <div className="flex justify-between items-start gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-indigo-400">
                  <Icon name="crown" /> Controle do Mestre • Ordem Paranormal
                </span>
                <h3 className="text-lg font-black text-white">Liberar Cena de Interlúdio</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Defina o tipo de descanso do abrigo para todos ou individualmente. A ficha de cada jogador liberará as escolhas automaticamente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDMInterludeModalOpen(false)}
                className="text-zinc-400 hover:text-white text-sm font-bold px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modo: Todos vs Individual */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDmInterludeMode('all')}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold border cursor-pointer transition ${
                  dmInterludeMode === 'all'
                    ? 'bg-indigo-600 text-white border-indigo-400'
                    : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
                }`}
              >
                <Icon name="users" /> Mesmo Descanso para Todos
              </button>
              <button
                type="button"
                onClick={() => setDmInterludeMode('individual')}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold border cursor-pointer transition ${
                  dmInterludeMode === 'individual'
                    ? 'bg-indigo-600 text-white border-indigo-400'
                    : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
                }`}
              >
                <Icon name="user" /> Individual por Personagem
              </button>
            </div>

            {dmInterludeMode === 'all' ? (
              <div className="space-y-2 p-3 rounded-xl bg-zinc-950 border border-zinc-800">
                <label className="block text-xs font-bold uppercase text-zinc-400">
                  Condição de Conforto do Abrigo
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { mult: 0.5 as const, label: 'Precário (0,5x)' },
                    { mult: 1 as const, label: 'Normal (1x)' },
                    { mult: 2 as const, label: 'Confortável (2x)' },
                    { mult: 3 as const, label: 'Luxuoso (3x)' },
                  ].map((c) => (
                    <button
                      key={c.mult}
                      type="button"
                      onClick={() => setDmInterludeGlobalComfort(c.mult)}
                      className={`py-2 px-2 rounded-lg text-xs font-bold border cursor-pointer ${
                        dmInterludeGlobalComfort === c.mult
                          ? 'bg-indigo-600 text-white border-indigo-400'
                          : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2 p-3 rounded-xl bg-zinc-950 border border-zinc-800 max-h-72 overflow-y-auto">
                {campaign.characters.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-4">
                    Nenhum personagem vinculado a esta campanha.
                  </p>
                ) : (
                  campaign.characters.map((ch) => {
                    const hasPending = Boolean((ch.sheetData as any)?.pendingInterlude);
                    const val = dmInterludePerCharComfort[ch.id] ?? 1;
                    return (
                      <div
                        key={ch.id}
                        className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-zinc-900 border border-zinc-800"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-bold text-white truncate">
                            {ch.name}
                          </span>
                          {hasPending && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-700">
                              <Icon name="moon" /> Pendente
                            </span>
                          )}
                        </div>
                        <select
                          value={val}
                          onChange={(e) =>
                            setDmInterludePerCharComfort((prev) => ({
                              ...prev,
                              [ch.id]: Number(e.target.value) as 0 | 0.5 | 1 | 2 | 3,
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-xs text-white"
                        >
                          <option value={0}>Não liberar</option>
                          <option value={0.5}>Precário (0,5x)</option>
                          <option value={1}>Normal (1x)</option>
                          <option value={2}>Confortável (2x)</option>
                          <option value={3}>Luxuoso (3x)</option>
                        </select>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={handleCancelAllPendingInterludes}
                className="px-3 py-2 rounded-lg bg-red-950/70 hover:bg-red-800 text-red-200 border border-red-700/70 text-xs font-bold cursor-pointer"
              >
                <Icon name="x-circle" /> Recolher Interlúdios Pendentes
              </button>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setIsDMInterludeModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-zinc-800 text-zinc-300 text-xs font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleReleaseInterludeForPlayers}
                  className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black cursor-pointer"
                >
                  <Icon name="moon" /> Liberar Interlúdio
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <FreeEditDialog
        open={isFreeEditModalOpen}
        onClose={() => setIsFreeEditModalOpen(false)}
        campaignId={campaign.id}
        characters={campaign.characters}
      />

      {campaign.system === 'ordem-paranormal' && (
        <ProgressionGrantsDialog
          open={isProgressionModalOpen}
          onClose={() => setIsProgressionModalOpen(false)}
          campaignId={campaign.id}
          characters={campaign.characters}
          seriesRules={campaign.seriesRules}
          onLog={(characterName, summary) =>
            onLogActivity?.({
              characterName,
              actorLabel: 'Mestre',
              category: 'system',
              summary,
              tone: 'info',
            })
          }
        />
      )}

      {campaign.system === 'ordem-paranormal' && (
        <SeriesRulesDialog
          open={isSeriesRulesModalOpen}
          onClose={() => setIsSeriesRulesModalOpen(false)}
          campaignName={campaign.name}
          initialRules={campaign.seriesRules}
          allowedSources={(campaign as any).allowedSources}
          isSaving={isSavingSeriesRules}
          onSave={async (nextRules) => {
            setIsSavingSeriesRules(true);
            try {
              const updated = await updateCampaignSeriesRules(campaign.id, nextRules);
              const mergedRules = updated.seriesRules ?? nextRules;
              setCampaign((prev) => (prev ? { ...prev, seriesRules: mergedRules } : prev));
              onBroadcastPermissions({
                lockAllSheets: campaign.lockAllSheets,
                allowEditVitals: campaign.allowEditVitals,
                allowEditInventory: campaign.allowEditInventory,
                allowEditAbilities: campaign.allowEditAbilities,
                allowEditAttributes: campaign.allowEditAttributes,
                allowTrade: campaign.allowTrade,
                allowedSources: (campaign as any).allowedSources ?? null,
                seriesRules: mergedRules,
              });
              onLogActivity?.({
                characterName: 'Mestre',
                actorLabel: 'Mestre',
                category: 'system',
                summary: `Atualizou a Ficha de Série (${countActiveSeriesRules(
                  mergedRules,
                  (campaign as any).allowedSources
                )} regra(s) ativa(s))`,
                tone: 'info',
              });
            } catch (err: any) {
              alert(err.message);
            } finally {
              setIsSavingSeriesRules(false);
            }
          }}
        />
      )}
    </div>
  );
}