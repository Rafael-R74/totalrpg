import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/authMiddleware';
import { createDefaultOrdemSheet, createDefaultT20Sheet, VitalBar } from '@totalrpg/shared';
import { PLAYER_CAMPAIGN_SELECT, toPlayerCombatState } from '../campaignPrivacy';
import { refreshCampaignRoom } from '../campaignRooms';
import { diffAndLogCharacterUpdate } from '../activityLogService';
import { asJson, planProgressionSave } from '../progressionService';
import { endFreeEdit, readFreeEditIds } from '../freeEditService';
import {
  extractCleanIpFromRequest,
  recordAdminEvent,
  summarizeUserAgent,
} from '../adminTelemetryService';

export const charactersRouter = Router();

charactersRouter.use(authMiddleware as any);

// Listar todos os personagens do usuário logado
charactersRouter.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    const characters = await prisma.character.findMany({
      where: { ownerId: req.userId },
      include: {
        campaign: {
          select: { id: true, name: true, allowedSources: true, seriesRules: true } as any,
        },
      },
      orderBy: { name: 'asc' },
    });

    return res.json(characters);
  } catch (error) {
    console.error('Erro ao listar personagens:', error);
    return res.status(500).json({ error: 'Erro ao listar personagens.' });
  }
});

// Buscar dados completos de um personagem específico
charactersRouter.get('/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;

    if (!id || typeof id !== 'string') {
      return res.status(400).json({ error: 'ID do personagem inválido.' });
    }

    const character = await prisma.character.findUnique({
      where: { id },
      include: {
        campaign: { select: { ...PLAYER_CAMPAIGN_SELECT, combatState: true } },
      },
    });

    if (!character) {
      return res.status(404).json({ error: 'Personagem não encontrado.' });
    }

    const isOwner = character.ownerId === req.userId;
    const isDM = character.campaign?.dmId === req.userId;
    let isCampaignMember = false;
    if (!isOwner && !isDM && character.campaignId) {
      const teammateCount = await prisma.character.count({
        where: { campaignId: character.campaignId, ownerId: req.userId },
      });
      isCampaignMember = teammateCount > 0;
    }

    let isPlatformAdmin = false;
    if (!isOwner && !isDM && !isCampaignMember && req.userId) {
      const requester = await prisma.user.findUnique({
        where: { id: req.userId },
        select: { isAdmin: true },
      });
      isPlatformAdmin = Boolean(requester?.isAdmin);
    }

    if (!isOwner && !isDM && !isCampaignMember && !isPlatformAdmin) {
      return res.status(403).json({ error: 'Sem permissão para visualizar esta ficha.' });
    }

    return res.json({
      ...character,
      campaign: character.campaign && {
        ...character.campaign,
        combatState: toPlayerCombatState(character.campaign.combatState),
      },
    });
  } catch (error) {
    console.error('Erro ao buscar personagem:', error);
    return res.status(500).json({ error: 'Erro ao carregar dados do personagem.' });
  }
});

// Criar um novo personagem com a ficha inicial do sistema (ou vinda do Wizard)
charactersRouter.post('/', async (req: AuthenticatedRequest, res) => {
  try {
    const {
      name,
      system,
      portraitUrl,
      customVitals,
      customSheetData,
      initialInventory,
      initialAttacks,
    } = req.body;

    if (!name || !system) {
      return res.status(400).json({ error: 'Nome e sistema são obrigatórios.' });
    }

    let vitals: VitalBar[] = [];
    let sheetData: Record<string, any> = {};

    if (system === 'ordem-paranormal') {
      const generated = createDefaultOrdemSheet();
      vitals = generated.vitals;
      sheetData = generated.sheetData;
    } else if (system === 'tormenta20') {
      const generated = createDefaultT20Sheet();
      vitals = generated.vitals;
      sheetData = generated.sheetData;
    } else {
      vitals = [{ id: 'det', label: 'Determinação', current: 3, max: 3, color: '#d97706' }];
      sheetData = {};
    }

    if (Array.isArray(customVitals) && customVitals.length > 0) {
      vitals = customVitals;
    }
    if (customSheetData && typeof customSheetData === 'object') {
      sheetData = { ...sheetData, ...customSheetData };
    }

    const newCharacter = await prisma.character.create({
      data: {
        name,
        system,
        portraitUrl: portraitUrl || '',
        ownerId: req.userId!,
        campaignId: null,
        vitals: vitals as unknown as Prisma.InputJsonValue,
        sheetData: sheetData as unknown as Prisma.InputJsonValue,
        inventory: (Array.isArray(initialInventory) ? initialInventory : []) as unknown as Prisma.InputJsonValue,
        attacks: (Array.isArray(initialAttacks) ? initialAttacks : []) as unknown as Prisma.InputJsonValue,
      },
    });

    const classLabel = String(sheetData.className || sheetData.class || '');
    const nexLabel = typeof sheetData.nex === 'number' ? ` • NEX ${sheetData.nex}%` : '';
    recordAdminEvent({
      category: 'character',
      userId: req.userId,
      username: req.username,
      summary: `@${req.username || 'usuário'} criou o personagem "${newCharacter.name}"`,
      details: `Sistema: ${system}${classLabel ? ` • ${classLabel}` : ''}${nexLabel}`,
      ip: extractCleanIpFromRequest(req),
      device: summarizeUserAgent(req.headers['user-agent']),
      tone: 'success',
    });

    return res.status(201).json(newCharacter);
  } catch (error) {
    console.error('Erro ao criar personagem:', error);
    return res.status(500).json({ error: 'Erro ao criar personagem.' });
  }
});

// Atualizar dados da ficha do personagem (Vitais, Atributos, Perícias, Inventário)
charactersRouter.put('/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const { name, portraitUrl, vitals, sheetData, inventory, attacks } = req.body;

    if (!id || typeof id !== 'string') {
      return res.status(400).json({ error: 'ID do personagem inválido.' });
    }

    const existingChar = await prisma.character.findUnique({
      where: { id },
      include: { campaign: true },
    });

    if (!existingChar) {
      return res.status(404).json({ error: 'Personagem não encontrado.' });
    }

    const isOwner = existingChar.ownerId === req.userId;
    const isDM = existingChar.campaign?.dmId === req.userId;

    if (!isOwner && !isDM) {
      return res.status(403).json({ error: 'Sem permissão para editar esta ficha.' });
    }

    // Ficha aberta antes de o Mestre desfazer uma subida ou encerrar o modo de edição livre: recusa antes
    // da trava, para o jogador recarregar a ficha certa em vez de ficar com o estado antigo na tela
    if (
      sheetData !== undefined &&
      Number(sheetData?.progressionRev ?? 0) < Number((existingChar.sheetData as any)?.progressionRev ?? 0)
    ) {
      return res.status(409).json({
        error: 'O Mestre alterou esta ficha (evolução desfeita ou fim do modo de edição livre). Ela foi recarregada; refaça a última ação.',
        code: 'STALE_SHEET',
      });
    }

    // Modo de edição livre: o jogador edita tudo; a ficha volta à cópia quando o mestre encerrar
    const inFreeEdit = readFreeEditIds(existingChar.campaign?.freeEditCharacterIds).includes(id);

    // Se for o jogador editando, verifica se a Trava Mestra está ativa
    if (!isDM && !inFreeEdit && existingChar.campaign?.lockAllSheets) {
      return res
        .status(403)
        .json({ error: 'O Mestre bloqueou temporariamente a edição das fichas.', code: 'SHEETS_LOCKED' });
    }

    // Lê de novo dentro da transação: dois saves seguidos não gastam a mesma liberação duas vezes
    const txResult = await prisma.$transaction(async (tx) => {
      const fresh = await tx.character.findUnique({ where: { id }, include: { campaign: true } });
      if (!fresh) return { ok: false as const, error: 'Personagem não encontrado.', status: 404, code: 'NOT_FOUND' };

      // Ficha aberta antes de o Mestre desfazer uma subida: o save traria a evolução de volta
      const storedRev = Number((fresh.sheetData as any)?.progressionRev ?? 0);
      if (sheetData !== undefined && Number(sheetData?.progressionRev ?? 0) < storedRev) {
        return {
          ok: false as const,
          error: 'O Mestre alterou esta ficha (evolução desfeita ou fim do modo de edição livre). Ela foi recarregada; refaça a última ação.',
          status: 409,
          code: 'STALE_SHEET',
        };
      }

      const nextVitals = vitals ?? fresh.vitals;
      const nextSheet = sheetData ?? fresh.sheetData;
      // No modo de edição livre a subida não gasta liberação nem entra no histórico de desfazer
      const freshInFreeEdit = readFreeEditIds(fresh.campaign?.freeEditCharacterIds).includes(id);
      const progression =
        fresh.campaign && sheetData !== undefined && !freshInFreeEdit
          ? planProgressionSave({
              campaign: fresh.campaign as any,
              characterId: id,
              isDM,
              prev: { sheetData: fresh.sheetData, vitals: fresh.vitals },
              next: { sheetData: nextSheet, vitals: nextVitals },
            })
          : ({ kind: 'skip' } as const);
      if (progression.kind === 'reject') {
        return { ok: false as const, error: progression.reason, status: 403, code: 'PROGRESSION_DENIED' };
      }

      const saved = await tx.character.update({
        where: { id },
        data: {
          name: name ?? fresh.name,
          portraitUrl: portraitUrl !== undefined ? String(portraitUrl) : fresh.portraitUrl,
          vitals: nextVitals as Prisma.InputJsonValue,
          sheetData: nextSheet as Prisma.InputJsonValue,
          inventory: (inventory ?? fresh.inventory) as Prisma.InputJsonValue,
          attacks: (attacks ?? fresh.attacks) as Prisma.InputJsonValue,
        },
      });
      if (progression.kind === 'record' && fresh.campaignId) {
        await tx.campaign.update({
          where: { id: fresh.campaignId },
          data: {
            progressionGrants: asJson(progression.grants),
            progressionHistory: asJson(progression.history),
          },
        });
      }
      return { ok: true as const, saved, before: fresh, grants: progression.kind === 'record' && progression.grantsChanged ? progression.grants : null };
    });

    if (!txResult.ok) {
      return res.status(txResult.status).json({ error: txResult.error, code: txResult.code });
    }
    const updated = txResult.saved;
    if (txResult.grants && existingChar.campaignId) {
      req.app.get('io')?.to(existingChar.campaignId).emit('campaign:progressionGrantsUpdated', {
        campaignId: existingChar.campaignId,
        progressionGrants: txResult.grants,
      });
    }

    if (existingChar.campaignId) {
      diffAndLogCharacterUpdate({
        io: req.app.get('io'),
        campaignId: existingChar.campaignId,
        // A ficha relida na transação: dois saves seguidos não registram a mesma subida duas vezes
        existingChar: txResult.before,
        updatedChar: updated,
        actorIsDM: Boolean(isDM && !isOwner),
      });
    }

    return res.json(updated);
  } catch (error) {
    console.error('Erro ao atualizar personagem:', error);
    return res.status(500).json({ error: 'Erro ao salvar alterações da ficha.' });
  }
});

// Excluir permanentemente um personagem (Apenas pelo próprio dono)
charactersRouter.delete('/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const characterId = req.params.id;
    if (!characterId || typeof characterId !== 'string') {
      return res.status(400).json({ error: 'ID do personagem inválido.' });
    }

    const existing = await prisma.character.findUnique({
      where: { id: characterId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Personagem não encontrado.' });
    }

    if (existing.ownerId !== req.userId) {
      return res.status(403).json({ error: 'Apenas o dono pode excluir este personagem.' });
    }

    // Sai do modo de edição livre (descarta a cópia) antes de sumir
    const leftFreeEdit = await prisma.$transaction(async (tx) => {
      let ended: Awaited<ReturnType<typeof endFreeEdit>> = null;
      if (existing.campaignId) {
        const campaign = await tx.campaign.findUnique({ where: { id: existing.campaignId } });
        if (readFreeEditIds(campaign?.freeEditCharacterIds).includes(characterId)) {
          ended = await endFreeEdit(tx, existing.campaignId, { [characterId]: 'keep' });
        }
      }
      await tx.character.delete({ where: { id: characterId } });
      return ended;
    });
    if (leftFreeEdit && existing.campaignId) {
      req.app.get('io')?.to(existing.campaignId).emit('campaign:freeEditUpdated', {
        campaignId: existing.campaignId,
        freeEditCharacterIds: leftFreeEdit.ids,
      });
    }

    recordAdminEvent({
      category: 'character',
      userId: req.userId,
      username: req.username,
      summary: `@${req.username || 'usuário'} excluiu o personagem "${existing.name}"`,
      details: `Sistema: ${existing.system}`,
      ip: extractCleanIpFromRequest(req),
      device: summarizeUserAgent(req.headers['user-agent']),
      tone: 'warning',
    });

    await refreshCampaignRoom(req.app.get('io'), existing.campaignId);

    return res.json({ message: 'Personagem excluído com sucesso.' });
  } catch (error) {
    console.error('Erro ao excluir personagem:', error);
    return res.status(500).json({ error: 'Erro ao excluir personagem.' });
  }
});