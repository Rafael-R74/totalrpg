import type { OrdemSeriesRules } from './seriesRules';
import { getEffectiveExperienceLevel, isSeparateNexAndLevelActive } from './sahSeriesRulesMechanics';
import { isPatentEvolutionActive } from './sahPatentEvolution';

/**
 * Liberação de progressão pelo mestre (Ordem Paranormal em aventura).
 * O mestre concede um saldo de subidas com teto; cada subida guiada gasta 1.
 * Toda subida de um passo fica num histórico (só do mestre) para poder ser desfeita.
 */
export type ProgressionMode = 'nex' | 'level' | 'survivorStage' | 'none';

export interface ProgressionGrant {
  /** Subidas que ainda pode fazer */
  remaining: number;
  /** Valor máximo que pode alcançar (NEX %, Nível ou Estágio, conforme o modo) */
  cap: number;
  grantedAt: string;
  /** Modo em que a liberação foi dada; se a mesa mudar de modo, ela deixa de valer */
  mode?: ProgressionMode;
  /** 'refund': recriada pelo desfazer (não é uma liberação nova do mestre) */
  source?: 'refund';
}

/** A liberação mudou porque o mestre liberou (de novo), e não por gasto ou devolução: o jogador é avisado. */
export function isNewMasterGrant(prev: ProgressionGrant | null | undefined, next: ProgressionGrant | null | undefined): boolean {
  if (!next || next.remaining <= 0 || next.source === 'refund') return false;
  return !prev || prev.grantedAt !== next.grantedAt;
}

/** Chave: characterId */
export type ProgressionGrantsMap = Record<string, ProgressionGrant>;

export interface ProgressionStep {
  mode: ProgressionMode;
  from: number;
  to: number;
}

export interface ProgressionHistoryEntry extends ProgressionStep {
  at: string;
  /** A subida gastou uma liberação (desfazer devolve o saldo) */
  consumed: boolean;
  /** Campos de sheetData que a subida mudou */
  changedKeys: string[];
  /** Valor antes da subida (só os campos que existiam) */
  before: Record<string, unknown>;
  /** Valor depois da subida (só os campos que existem) */
  after: Record<string, unknown>;
  /** Máximo anterior de cada barra de vital que mudou */
  vitalsMax: Record<string, number>;
}

/**
 * Campos de estado de jogo que podem entrar no mesmo save da evolução (fila de saves),
 * mas não fazem parte dela: desfazer não mexe neles.
 */
export const PROGRESSION_UNDO_IGNORED_KEYS = [
  'tempHp', 'tempHpMax', 'tempPe', 'tempPeMax', 'pdCurrent', 'tempPd', 'tempPdMax', 'pdMentalState',
  'debilitatingInjuries', 'permanentLesoes', 'lesaoCheckPending', 'lesaoCheckedInScene',
  'interludeMedicineUsedKey', 'complexCastProgress', 'nonLethalMadnessEffect', 'narrativeActionComplexity',
  'sceneEffects', 'activeConditions', 'pendingInterlude', 'interludeBonusDice', 'cicatrizadoUsedInSession',
  'pendingCraftProject', 'personalProfile', 'preparedRituals', 'progressionRev',
];

/** Chave: characterId; o último registro é a subida mais recente */
export type ProgressionHistoryMap = Record<string, ProgressionHistoryEntry[]>;

export const PROGRESSION_HISTORY_LIMIT = 10;

type SheetLike = Record<string, any>;
type RulesLike = Partial<OrdemSeriesRules> | null | undefined;
interface VitalLike {
  id: string;
  current: number;
  max: number;
  [k: string]: unknown;
}
interface CharacterStateLike {
  sheetData: SheetLike;
  vitals: VitalLike[];
}

export function getProgressionMode(sheet: SheetLike | null | undefined, seriesRules: RulesLike, isInCampaign: boolean): ProgressionMode {
  const cls = sheet?.characterClass;
  if (cls === 'sobrevivente') return 'survivorStage';
  if (cls === 'mundano') return 'none';
  if (isPatentEvolutionActive(sheet as any, seriesRules, isInCampaign)) return 'none';
  if (isSeparateNexAndLevelActive(sheet as any, seriesRules, isInCampaign)) return 'level';
  return 'nex';
}

export function getProgressionValue(sheet: SheetLike, mode: ProgressionMode, seriesRules: RulesLike, isInCampaign: boolean): number {
  if (mode === 'survivorStage') return Math.max(1, Math.trunc(Number(sheet?.survivorStage) || 1));
  if (mode === 'level') return getEffectiveExperienceLevel(sheet as any, seriesRules, isInCampaign);
  return Math.max(0, Math.trunc(Number(sheet?.nex) || 0));
}

export function getProgressionMax(mode: ProgressionMode): number {
  if (mode === 'nex') return 99;
  if (mode === 'level') return 20;
  if (mode === 'survivorStage') return 5;
  return 0;
}

export function getNextProgressionValue(current: number, mode: ProgressionMode): number | null {
  if (mode === 'none') return null;
  const max = getProgressionMax(mode);
  if (current >= max) return null;
  if (mode === 'nex') {
    if (current >= 95) return 99;
    // NEX fora da grade de 5 (ex.: 13% por exposição) sobe para o próximo múltiplo de 5
    return Math.min(99, Math.floor(current / 5) * 5 + 5);
  }
  return current + 1;
}

export function countStepsBetween(from: number, to: number, mode: ProgressionMode): number {
  let steps = 0;
  let cur = from;
  while (true) {
    const next = getNextProgressionValue(cur, mode);
    if (next === null || next > to) return steps;
    cur = next;
    steps += 1;
  }
}

export function capFromSteps(current: number, steps: number, mode: ProgressionMode): number {
  let cur = current;
  for (let i = 0; i < steps; i++) {
    const next = getNextProgressionValue(cur, mode);
    if (next === null) break;
    cur = next;
  }
  return cur;
}

export function getProgressionLabel(value: number, mode: ProgressionMode): string {
  if (mode === 'level') return `Nível ${value}`;
  if (mode === 'survivorStage') return `Estágio ${value}`;
  return `NEX ${value}%`;
}

/** A liberação vale para o modo atual da ficha (liberações antigas, sem modo, valem). */
export function grantMatchesMode(grant: ProgressionGrant | null | undefined, mode: ProgressionMode): boolean {
  return Boolean(grant) && (!grant!.mode || grant!.mode === mode);
}

export function canUseProgressionGrant(grant: ProgressionGrant | null | undefined, mode: ProgressionMode, current: number): boolean {
  if (!grant || grant.remaining <= 0 || !grantMatchesMode(grant, mode)) return false;
  const next = getNextProgressionValue(current, mode);
  return next !== null && next <= grant.cap;
}

/**
 * No modo Nível, uma ficha sem `level` deduz o nível do NEX: o NEX subir (exposição, Chef +3%)
 * não é subida de nível. O assistente sempre grava `level`.
 */
function hasExplicitLevel(sheet: SheetLike): boolean {
  const lv = Number(sheet?.level);
  return Number.isFinite(lv) && lv >= 1;
}

/** A subida de exatamente um passo entre duas fichas (mesmo modo), ou null. Sempre em campanha. */
export function detectProgressionStep(prevSheet: SheetLike, nextSheet: SheetLike, seriesRules: RulesLike): ProgressionStep | null {
  const mode = getProgressionMode(prevSheet, seriesRules, true);
  if (mode === 'none' || getProgressionMode(nextSheet, seriesRules, true) !== mode) return null;
  if (mode === 'level' && !hasExplicitLevel(nextSheet)) return null;
  const from = getProgressionValue(prevSheet, mode, seriesRules, true);
  const to = getProgressionValue(nextSheet, mode, seriesRules, true);
  return to === getNextProgressionValue(from, mode) ? { mode, from, to } : null;
}

export type ProgressionSaveVerdict =
  | { kind: 'unchanged' }
  | { kind: 'consume'; step: ProgressionStep }
  | { kind: 'reject'; reason: string };

/**
 * Para jogador sem edição livre de atributos: decide se o save mexe na progressão e se a liberação cobre.
 */
export function evaluateProgressionSave(args: {
  prevSheet: SheetLike;
  nextSheet: SheetLike;
  seriesRules: RulesLike;
  grant: ProgressionGrant | null | undefined;
}): ProgressionSaveVerdict {
  const { prevSheet, nextSheet, seriesRules, grant } = args;
  const prevMode = getProgressionMode(prevSheet, seriesRules, true);
  const nextMode = getProgressionMode(nextSheet, seriesRules, true);
  const from = getProgressionValue(prevSheet, prevMode, seriesRules, true);
  const to = getProgressionValue(nextSheet, nextMode, seriesRules, true);

  if (prevMode !== nextMode) {
    const prevNex = Number(prevSheet?.nex ?? 0);
    const nextNex = Number(nextSheet?.nex ?? 0);
    if (from === to && prevNex === nextNex) return { kind: 'unchanged' };
    return { kind: 'reject', reason: 'Essa mudança de progressão precisa de liberação de edição de atributos pelo Mestre.' };
  }
  if (prevMode === 'none' || to <= from) return { kind: 'unchanged' };
  if (prevMode === 'level' && !hasExplicitLevel(nextSheet)) return { kind: 'unchanged' };

  const step = detectProgressionStep(prevSheet, nextSheet, seriesRules);
  if (!step) return { kind: 'reject', reason: 'Só é possível subir um passo de progressão por vez.' };
  if (!grant || grant.remaining <= 0 || !grantMatchesMode(grant, prevMode)) {
    return { kind: 'reject', reason: 'O Mestre não liberou a evolução deste personagem.' };
  }
  if (to > grant.cap) {
    return { kind: 'reject', reason: `A liberação do Mestre vai só até ${getProgressionLabel(grant.cap, prevMode)}.` };
  }
  return { kind: 'consume', step };
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isIdArray = (v: unknown): v is Array<{ id: string }> =>
  Array.isArray(v) && v.every((x) => isPlainObject(x) && typeof x.id === 'string');

export function buildProgressionHistoryEntry(
  prev: CharacterStateLike,
  next: CharacterStateLike,
  step: ProgressionStep,
  consumed: boolean,
  at: string
): ProgressionHistoryEntry {
  const changedKeys: string[] = [];
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  const prevSheet = prev.sheetData || {};
  const nextSheet = next.sheetData || {};
  for (const key of new Set([...Object.keys(prevSheet), ...Object.keys(nextSheet)])) {
    if (PROGRESSION_UNDO_IGNORED_KEYS.includes(key)) continue;
    if (sameJson(prevSheet[key], nextSheet[key]) && key in prevSheet === key in nextSheet) continue;
    changedKeys.push(key);
    if (key in prevSheet) before[key] = prevSheet[key];
    if (key in nextSheet) after[key] = nextSheet[key];
  }
  const vitalsMax: Record<string, number> = {};
  for (const bar of prev.vitals || []) {
    const afterBar = (next.vitals || []).find((v) => v.id === bar.id);
    if (afterBar && afterBar.max !== bar.max) vitalsMax[bar.id] = bar.max;
  }
  return { ...step, at, consumed, changedKeys, before, after, vitalsMax };
}

type FieldUndo = { value: unknown; remove: boolean; conflict: boolean };

/**
 * Desfaz um campo comparando com o que a subida deixou:
 * - igual ao "depois": volta ao "antes";
 * - lista de itens com id: tira o que a subida pôs, devolve o que tirou e volta itens que ela mudou
 *   (se não mudaram de novo); o resto do que veio depois fica;
 * - objeto: o mesmo, campo a campo;
 * - mudou de outro jeito depois da subida: conflito.
 */
function undoField(cur: unknown, hasCur: boolean, b: unknown, hasB: boolean, a: unknown, hasA: boolean): FieldUndo {
  if (hasCur === hasA && sameJson(cur, a)) return { value: b, remove: !hasB, conflict: false };
  if (isIdArray(cur) && isIdArray(a) && (isIdArray(b) || !hasB)) {
    const beforeList = hasB ? (b as Array<{ id: string }>) : [];
    const beforeById = new Map(beforeList.map((x) => [x.id, x]));
    const afterById = new Map(a.map((x) => [x.id, x]));
    let conflict = false;
    const kept = cur
      .filter((item) => beforeById.has(item.id) || !afterById.has(item.id))
      .map((item) => {
        const bItem = beforeById.get(item.id);
        const aItem = afterById.get(item.id);
        if (!bItem || !aItem || sameJson(bItem, aItem)) return item;
        if (sameJson(item, aItem)) return bItem;
        conflict = true;
        return item;
      });
    const curIds = new Set(cur.map((x) => x.id));
    for (const bItem of beforeList) {
      if (!afterById.has(bItem.id) && !curIds.has(bItem.id)) kept.push(bItem as any);
    }
    return { value: kept, remove: false, conflict };
  }
  if (isPlainObject(cur) && isPlainObject(a) && (isPlainObject(b) || !hasB)) {
    const bObj = (hasB ? b : {}) as Record<string, unknown>;
    const out: Record<string, unknown> = { ...cur };
    let conflict = false;
    for (const sub of new Set([...Object.keys(bObj), ...Object.keys(a)])) {
      if (sub in bObj === sub in a && sameJson(bObj[sub], a[sub])) continue;
      const r = undoField(cur[sub], sub in cur, bObj[sub], sub in bObj, a[sub], sub in a);
      if (r.conflict) conflict = true;
      if (r.remove) delete out[sub];
      else out[sub] = r.value;
    }
    return { value: out, remove: false, conflict };
  }
  return { value: cur, remove: !hasCur, conflict: true };
}

export type ProgressionUndoResult =
  | { status: 'done'; sheetData: SheetLike; vitals: VitalLike[]; overwritten: string[] }
  | { status: 'conflict'; conflicts: string[] }
  | { status: 'error'; error: string };

export function applyProgressionUndo(
  current: CharacterStateLike,
  entry: ProgressionHistoryEntry,
  seriesRules: RulesLike,
  options: { force?: boolean } = {}
): ProgressionUndoResult {
  const mode = getProgressionMode(current.sheetData, seriesRules, true);
  if (mode !== entry.mode || getProgressionValue(current.sheetData, mode, seriesRules, true) !== entry.to) {
    return { status: 'error', error: 'A ficha mudou desde essa subida; não dá para desfazer automaticamente.' };
  }
  const cur = current.sheetData || {};
  const sheetData: SheetLike = { ...cur };
  const conflicts: string[] = [];
  for (const key of entry.changedKeys || []) {
    const hasB = key in entry.before;
    const r = undoField(cur[key], key in cur, entry.before[key], hasB, entry.after[key], key in entry.after);
    if (r.conflict) {
      conflicts.push(key);
      // Com force, o campo volta inteiro ao que era antes da subida
      if (hasB) sheetData[key] = entry.before[key];
      else delete sheetData[key];
      continue;
    }
    if (r.remove) delete sheetData[key];
    else sheetData[key] = r.value;
  }
  if (conflicts.length > 0 && !options.force) return { status: 'conflict', conflicts };

  const vitals = (current.vitals || []).map((bar) => {
    const prevMax = entry.vitalsMax[bar.id];
    if (prevMax === undefined) return bar;
    // O máximo volta; o valor atual só é limitado a ele (desfazer nunca derruba o personagem)
    return { ...bar, max: prevMax, current: Math.min(bar.current, prevMax) };
  });
  return { status: 'done', sheetData, vitals, overwritten: conflicts };
}
