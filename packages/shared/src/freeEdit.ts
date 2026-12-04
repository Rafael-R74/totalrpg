/**
 * Modo de edição livre: o mestre guarda uma cópia das fichas, os jogadores mexem em tudo e,
 * ao encerrar, cada ficha volta à cópia (ou fica como está, se o mestre escolher manter).
 */

/** Os seis campos que formam a ficha inteira de um personagem. */
export interface FreeEditSnapshot {
  takenAt: string;
  name: string;
  portraitUrl: string | null;
  vitals: any;
  sheetData: any;
  inventory: any;
  attacks: any;
}

export type FreeEditSnapshotsMap = Record<string, FreeEditSnapshot>;

export type FreeEditDecision = 'restore' | 'keep';

type CharacterFields = Omit<FreeEditSnapshot, 'takenAt'>;

const clone = <T>(value: T): T => (value === undefined ? value : JSON.parse(JSON.stringify(value)));

export function readFreeEditIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((id): id is string => typeof id === 'string' && id.length > 0))];
}

export function takeFreeEditSnapshot(character: CharacterFields, takenAt: string): FreeEditSnapshot {
  return {
    takenAt,
    name: character.name,
    portraitUrl: character.portraitUrl ?? null,
    vitals: clone(character.vitals ?? null),
    sheetData: clone(character.sheetData ?? {}),
    inventory: clone(character.inventory ?? []),
    attacks: clone(character.attacks ?? []),
  };
}

const revOf = (sheet: any) => {
  const rev = Number(sheet?.progressionRev ?? 0);
  return Number.isFinite(rev) ? rev : 0;
};

/**
 * Dados para gravar de volta. O progressionRev sobe acima do atual: uma ficha aberta durante o modo
 * que tentar salvar o estado de teste é recusada (STALE_SHEET) e recarrega.
 */
export function buildFreeEditRestore(snapshot: FreeEditSnapshot, currentSheetData: unknown): CharacterFields {
  const sheetData = { ...(clone(snapshot.sheetData) || {}) };
  sheetData.progressionRev = Math.max(revOf(currentSheetData), revOf(snapshot.sheetData)) + 1;
  return {
    name: snapshot.name,
    portraitUrl: snapshot.portraitUrl,
    vitals: clone(snapshot.vitals),
    sheetData,
    inventory: clone(snapshot.inventory),
    attacks: clone(snapshot.attacks),
  };
}

/**
 * Troca de item com o modo ativo. Entre um personagem no modo e um fora dele a restauração duplicaria
 * ou sumiria com o item, então é bloqueada. Entre dois no modo é livre (os dois voltam).
 */
export function freeEditTransferRule(ids: string[], fromId: string, toId: string): 'normal' | 'free' | 'blocked' {
  const from = ids.includes(fromId);
  const to = ids.includes(toId);
  if (from && to) return 'free';
  if (from || to) return 'blocked';
  return 'normal';
}
