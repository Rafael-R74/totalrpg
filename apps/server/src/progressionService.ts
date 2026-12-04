import { Prisma } from '@prisma/client';
import {
  PROGRESSION_HISTORY_LIMIT,
  buildProgressionHistoryEntry,
  detectProgressionStep,
  evaluateProgressionSave,
  type ProgressionGrant,
  type ProgressionGrantsMap,
  type ProgressionHistoryEntry,
  type ProgressionHistoryMap,
} from '@totalrpg/shared';

/**
 * Liberação de progressão pelo mestre (Ordem Paranormal em aventura).
 * Regras puras em @totalrpg/shared/progressionGrants; aqui só leitura/normalização dos JSON da campanha.
 */

export function readGrants(raw: unknown): ProgressionGrantsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: ProgressionGrantsMap = {};
  for (const [id, g] of Object.entries(raw as Record<string, any>)) {
    const remaining = Math.trunc(Number(g?.remaining));
    const cap = Math.trunc(Number(g?.cap));
    if (!Number.isFinite(remaining) || remaining <= 0 || !Number.isFinite(cap)) continue;
    out[id] = {
      remaining: Math.min(99, remaining),
      cap: Math.max(0, Math.min(99, cap)),
      grantedAt: typeof g?.grantedAt === 'string' ? g.grantedAt : new Date().toISOString(),
      ...(PROGRESSION_MODES.includes(g?.mode) ? { mode: g.mode } : {}),
      ...(g?.source === 'refund' ? { source: 'refund' as const } : {}),
    };
  }
  return out;
}

const PROGRESSION_MODES = ['nex', 'level', 'survivorStage'];

/** Remove o personagem das liberações e do histórico (saiu da mesa). */
export function withoutCharacter<T extends Record<string, unknown>>(map: T, characterId: string): T {
  const next = { ...map };
  delete next[characterId];
  return next;
}

export function readHistory(raw: unknown): ProgressionHistoryMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: ProgressionHistoryMap = {};
  for (const [id, list] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(list) && list.length > 0) out[id] = list as ProgressionHistoryEntry[];
  }
  return out;
}

/** Histórico sem os dados de restauração (para listar na tela do mestre). */
export function summarizeHistory(history: ProgressionHistoryMap) {
  const out: Record<string, Array<Pick<ProgressionHistoryEntry, 'mode' | 'from' | 'to' | 'at' | 'consumed'>>> = {};
  for (const [id, list] of Object.entries(history)) {
    out[id] = list.map(({ mode, from, to, at, consumed }) => ({ mode, from, to, at, consumed }));
  }
  return out;
}

export function pushHistory(history: ProgressionHistoryMap, characterId: string, entry: ProgressionHistoryEntry): ProgressionHistoryMap {
  const list = [...(history[characterId] || []), entry].slice(-PROGRESSION_HISTORY_LIMIT);
  return { ...history, [characterId]: list };
}

export function grantAfterRefund(current: ProgressionGrant | undefined, entry: ProgressionHistoryEntry): ProgressionGrant {
  const sameMode = current && (!current.mode || current.mode === entry.mode);
  return {
    remaining: (sameMode ? current!.remaining : 0) + 1,
    cap: Math.max(sameMode ? current!.cap : entry.to, entry.to),
    grantedAt: sameMode ? current!.grantedAt : new Date().toISOString(),
    mode: entry.mode,
    // Devolução não é liberação nova: o jogador não recebe o aviso "O Mestre liberou"
    ...(sameMode ? (current!.source ? { source: current!.source } : {}) : { source: 'refund' as const }),
  };
}

type CampaignRow = {
  id: string;
  system: string;
  allowEditAttributes: boolean;
  seriesRules: unknown;
  progressionGrants: unknown;
  progressionHistory: unknown;
};

export type ProgressionSaveOutcome =
  | { kind: 'skip' }
  | { kind: 'reject'; reason: string }
  | { kind: 'record'; grants: ProgressionGrantsMap; history: ProgressionHistoryMap; grantsChanged: boolean };

/**
 * Decide o que o save de uma ficha faz com a progressão:
 * - jogador sem edição livre: precisa de liberação (consome 1);
 * - qualquer subida de um passo fica no histórico (para o mestre desfazer).
 */
export function planProgressionSave(args: {
  campaign: CampaignRow;
  characterId: string;
  isDM: boolean;
  prev: { sheetData: any; vitals: any };
  next: { sheetData: any; vitals: any };
}): ProgressionSaveOutcome {
  const { campaign, characterId, isDM, prev, next } = args;
  if (campaign.system !== 'ordem-paranormal') return { kind: 'skip' };
  const seriesRules = campaign.seriesRules as any;
  const grants = readGrants(campaign.progressionGrants);
  let consumed = false;

  if (!isDM && !campaign.allowEditAttributes) {
    const verdict = evaluateProgressionSave({
      prevSheet: prev.sheetData || {},
      nextSheet: next.sheetData || {},
      seriesRules,
      grant: grants[characterId],
    });
    if (verdict.kind === 'reject') return verdict;
    if (verdict.kind === 'unchanged') return { kind: 'skip' };
    consumed = true;
  }

  const step = detectProgressionStep(prev.sheetData || {}, next.sheetData || {}, seriesRules);
  if (!step) return { kind: 'skip' };

  const nextGrants = { ...grants };
  if (consumed) {
    const g = grants[characterId];
    if (g.remaining <= 1) delete nextGrants[characterId];
    else nextGrants[characterId] = { ...g, remaining: g.remaining - 1 };
  }
  const entry = buildProgressionHistoryEntry(
    { sheetData: prev.sheetData || {}, vitals: Array.isArray(prev.vitals) ? prev.vitals : [] },
    { sheetData: next.sheetData || {}, vitals: Array.isArray(next.vitals) ? next.vitals : [] },
    step,
    consumed,
    new Date().toISOString()
  );
  return {
    kind: 'record',
    grants: nextGrants,
    history: pushHistory(readHistory(campaign.progressionHistory), characterId, entry),
    grantsChanged: consumed,
  };
}

export const asJson = (v: unknown) => v as Prisma.InputJsonValue;
