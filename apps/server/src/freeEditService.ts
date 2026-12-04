import { Prisma } from '@prisma/client';
import {
  buildFreeEditRestore,
  readFreeEditIds,
  takeFreeEditSnapshot,
  type FreeEditDecision,
  type FreeEditSnapshot,
  type FreeEditSnapshotsMap,
} from '@totalrpg/shared';
import { asJson } from './progressionService';

/**
 * Modo de edição livre: leitura e gravação transacional das cópias das fichas.
 * Regras puras em @totalrpg/shared/freeEdit.
 */

export { readFreeEditIds };

export function readFreeEditSnapshots(raw: unknown): FreeEditSnapshotsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: FreeEditSnapshotsMap = {};
  for (const [id, snap] of Object.entries(raw as Record<string, any>)) {
    if (snap && typeof snap === 'object' && typeof snap.name === 'string') out[id] = snap as FreeEditSnapshot;
  }
  return out;
}

type Tx = Prisma.TransactionClient;

/** Guarda a cópia de quem ainda não está no modo. Quem já está mantém a cópia original. */
export async function startFreeEdit(tx: Tx, campaignId: string, characterIds: string[]) {
  const campaign = await tx.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) return null;
  const ids = readFreeEditIds(campaign.freeEditCharacterIds);
  const snapshots = readFreeEditSnapshots(campaign.freeEditSnapshots);
  const wanted = [...new Set(characterIds)].filter((id) => !ids.includes(id));
  const characters = wanted.length
    ? await tx.character.findMany({ where: { id: { in: wanted }, campaignId } })
    : [];
  const takenAt = new Date().toISOString();
  const added: Array<{ id: string; name: string }> = [];
  for (const c of characters) {
    snapshots[c.id] = takeFreeEditSnapshot(c as any, takenAt);
    ids.push(c.id);
    added.push({ id: c.id, name: c.name });
  }
  if (added.length) {
    await tx.campaign.update({
      where: { id: campaignId },
      data: { freeEditCharacterIds: asJson(ids), freeEditSnapshots: asJson(snapshots) },
    });
  }
  return { ids, added };
}

/**
 * Tira os personagens do modo. `restore` grava a cópia de volta; `keep` só descarta a cópia.
 * Personagem que não está mais na mesa (ou sem cópia) só sai da lista.
 */
export async function endFreeEdit(tx: Tx, campaignId: string, decisions: Record<string, FreeEditDecision>) {
  const campaign = await tx.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) return null;
  const ids = readFreeEditIds(campaign.freeEditCharacterIds);
  const snapshots = readFreeEditSnapshots(campaign.freeEditSnapshots);
  const restored: Array<{ id: string; name: string }> = [];
  const kept: Array<{ id: string; name: string }> = [];
  for (const [id, decision] of Object.entries(decisions)) {
    if (!ids.includes(id)) continue;
    const snap = snapshots[id];
    const character = await tx.character.findUnique({ where: { id } });
    if (snap && character && decision === 'restore') {
      const data = buildFreeEditRestore(snap, character.sheetData);
      await tx.character.update({
        where: { id },
        data: {
          name: data.name,
          portraitUrl: data.portraitUrl,
          vitals: asJson(data.vitals),
          sheetData: asJson(data.sheetData),
          inventory: asJson(data.inventory),
          attacks: asJson(data.attacks),
        },
      });
      restored.push({ id, name: data.name });
    } else if (character) {
      kept.push({ id, name: character.name });
    }
    delete snapshots[id];
    ids.splice(ids.indexOf(id), 1);
  }
  await tx.campaign.update({
    where: { id: campaignId },
    data: {
      freeEditCharacterIds: ids.length ? asJson(ids) : Prisma.DbNull,
      freeEditSnapshots: ids.length ? asJson(snapshots) : Prisma.DbNull,
    },
  });
  return { ids, restored, kept };
}

/** Restaura todos de uma vez (antes de a campanha sumir). */
export async function restoreAllFreeEdit(tx: Tx, campaignId: string) {
  const campaign = await tx.campaign.findUnique({ where: { id: campaignId } });
  const ids = readFreeEditIds(campaign?.freeEditCharacterIds);
  if (!ids.length) return [];
  const result = await endFreeEdit(
    tx,
    campaignId,
    Object.fromEntries(ids.map((id) => [id, 'restore' as const]))
  );
  return result?.restored ?? [];
}
