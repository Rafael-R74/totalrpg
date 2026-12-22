import { Router } from 'express';
import { prisma } from '../prisma';
import { Prisma } from '@prisma/client';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/authMiddleware';
import {
  SceneEffect,
  getEffectiveAllowedSources,
  isAcceptableImageUrl,
  isPatentEvolutionActive,
  normalizeOrdemSeriesRules,
  applyProgressionUndo,
  freeEditTransferRule,
  validateCharacterSourcesForCampaign,
} from '@totalrpg/shared';
import { PLAYER_CAMPAIGN_SELECT } from '../campaignPrivacy';
import { refreshCampaignRoom } from '../campaignRooms';
import {
  asJson,
  grantAfterRefund,
  readGrants,
  readHistory,
  summarizeHistory,
  withoutCharacter,
} from '../progressionService';
import {
  endFreeEdit,
  leaveFreeEditBeforeMove,
  readFreeEditIds,
  readFreeEditSnapshots,
  restoreAllFreeEdit,
  startFreeEdit,
} from '../freeEditService';
import {
  clearCampaignActivityLog,
  getCampaignActivityLog,
  recordCampaignActivity,
  syncCampaignActivityLogFromClient,
} from '../activityLogService';
import {
  extractCleanIpFromRequest,
  recordAdminEvent,
  summarizeUserAgent,
} from '../adminTelemetryService';

export const campaignsRouter = Router();

campaignsRouter.use(authMiddleware as any);

// ABA DM: LISTAR MINHAS AVENTURAS COMO MESTRE
campaignsRouter.get('/dm', async (req: AuthenticatedRequest, res) => {
  try {
    const campaigns = await prisma.campaign.findMany({
      where: { dmId: req.userId },
      include: {
       
        characters: {
          select: { id: true, name: true, portraitUrl: true, owner: { select: { username: true } } }
        },
        invites: {
          include: { user: { select: { id: true, username: true } } }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return res.json(campaigns);
  } catch (error) {
    console.error('Erro ao buscar campanhas de DM:', error);
    return res.status(500).json({ error: 'Erro ao buscar campanhas.' });
  }
});

// ABA DM: CRIAR UMA NOVA AVENTURA
campaignsRouter.post('/', async (req: AuthenticatedRequest, res) => {
  try {
    const { name, description, system, requiredNex, requiredPatent, allowedSources, seriesRules } =
      req.body;

    if (!name || !system) {
      return res.status(400).json({ error: 'Nome e sistema são obrigatórios.' });
    }

    const inviteCode = `TR-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const parsedReqNex =
      typeof requiredNex === 'number' && !Number.isNaN(requiredNex)
        ? requiredNex
        : null;
    const parsedReqPatent =
      typeof requiredPatent === 'string' && requiredPatent.trim()
        ? requiredPatent.trim()
        : null;
    const effectiveSources = getEffectiveAllowedSources(allowedSources, system);
    const effectiveSeriesRules =
      system === 'ordem-paranormal'
        ? normalizeOrdemSeriesRules(seriesRules, effectiveSources)
        : null;

    const newCampaign = await prisma.campaign.create({
      data: {
        name,
        description: description || '',
        system,
        inviteCode,
        requiredNex: system === 'ordem-paranormal' ? parsedReqNex : null,
        requiredPatent: system === 'ordem-paranormal' ? parsedReqPatent : null,
        allowedSources: effectiveSources.length > 0 ? (effectiveSources as Prisma.InputJsonValue) : Prisma.JsonNull,
        seriesRules: effectiveSeriesRules
          ? (effectiveSeriesRules as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        dmId: req.userId!
      } as any
    });

    recordAdminEvent({
      category: 'campaign',
      userId: req.userId,
      username: req.username,
      summary: `@${req.username || 'mestre'} criou a campanha "${newCampaign.name}"`,
      details: `Sistema: ${system} • Código: ${newCampaign.inviteCode}`,
      ip: extractCleanIpFromRequest(req),
      device: summarizeUserAgent(req.headers['user-agent']),
      tone: 'success',
    });

    return res.status(201).json(newCampaign);
  } catch (error) {
    console.error('Erro ao criar campanha:', error);
    return res.status(500).json({ error: 'Erro ao criar campanha.' });
  }
});

// ABA JOGADOR: LISTAR AVENTURAS EM QUE PARTICIPO COMO JOGADOR
campaignsRouter.get('/player', async (req: AuthenticatedRequest, res) => {
  try {
   
    const campaigns = await prisma.campaign.findMany({
      where: {
        characters: {
          some: { ownerId: req.userId }
        }
      },
      select: {
        ...PLAYER_CAMPAIGN_SELECT,
        dm: { select: { username: true } },
        characters: {
          where: { ownerId: req.userId } 
        }
      }
    });

    return res.json(campaigns);
  } catch (error) {
    console.error('Erro ao buscar campanhas do jogador:', error);
    return res.status(500).json({ error: 'Erro ao buscar campanhas.' });
  }
});

// ABA JOGADOR: LISTAR CONVITES PENDENTES RECEBIDOS
campaignsRouter.get('/invites', async (req: AuthenticatedRequest, res) => {
  try {
    const invites = await prisma.campaignInvite.findMany({
      where: {
        userId: req.userId,
        status: 'PENDING'
      },
      include: {
        campaign: {
          select: { ...PLAYER_CAMPAIGN_SELECT, dm: { select: { username: true } } }
        }
      }
    });

    return res.json(invites);
  } catch (error) {
    console.error('Erro ao buscar convites:', error);
    return res.status(500).json({ error: 'Erro ao buscar convites.' });
  }
});

// Convidar jogador para uma campanha
campaignsRouter.post('/:campaignId/invite', async (req: AuthenticatedRequest, res) => {
  try {
    const { campaignId } = req.params;
    const { targetUsername, requiredNex, requiredPatent } = req.body;

    if (!campaignId || typeof campaignId !== 'string') {
      return res.status(400).json({ error: 'ID da campanha inválido.' });
    }

    if (!targetUsername || typeof targetUsername !== 'string') {
      return res.status(400).json({ error: 'Nome de usuário inválido.' });
    }

    const campaign = await prisma.campaign.findUnique({ 
      where: { id: campaignId } 
    });

    if (!campaign || campaign.dmId !== req.userId) {
      return res.status(403).json({ error: 'Apenas o Mestre pode convidar jogadores.' });
    }

    const targetUser = await prisma.user.findUnique({ 
      where: { username: targetUsername } 
    });

    if (!targetUser) {
      return res.status(404).json({ error: 'Jogador não encontrado.' });
    }

    const parsedReqNex =
      campaign.system === 'ordem-paranormal' &&
      typeof requiredNex === 'number' &&
      !Number.isNaN(requiredNex)
        ? requiredNex
        : null;
    const parsedReqPatent =
      campaign.system === 'ordem-paranormal' &&
      typeof requiredPatent === 'string' &&
      requiredPatent.trim()
        ? requiredPatent.trim()
        : null;

    const existingInvite = await prisma.campaignInvite.findUnique({
      where: {
        campaignId_userId: { campaignId, userId: targetUser.id },
      },
    });

    const invite = existingInvite
      ? existingInvite.status === 'PENDING'
        ? await prisma.campaignInvite.update({
            where: { id: existingInvite.id },
            data: {
              requiredNex: parsedReqNex,
              requiredPatent: parsedReqPatent,
            },
          })
        : await prisma.campaignInvite.update({
            where: { id: existingInvite.id },
            data: {
              status: 'PENDING',
              requiredNex: parsedReqNex,
              requiredPatent: parsedReqPatent,
            },
          })
      : await prisma.campaignInvite.create({
          data: {
            campaignId,
            userId: targetUser.id,
            status: 'PENDING',
            requiredNex: parsedReqNex,
            requiredPatent: parsedReqPatent,
          },
        });

    return res.status(201).json({
      message: existingInvite
        ? 'Convite atualizado com sucesso!'
        : 'Convite enviado com sucesso!',
      invite,
    });
  } catch (error: any) {
    return res.status(500).json({ error: 'Erro ao enviar convite.' });
  }
});

function validateOrdemCharacterRequirements(
  character: { system: string; sheetData: any },
  expectedNex?: number | null,
  expectedPatent?: string | null,
  seriesRules?: any
): string | null {
  if (character.system !== 'ordem-paranormal') return null;
  const charRaw = (character.sheetData || {}) as Record<string, any>;
  const charNex = Number(charRaw.nex ?? 5);
  const charPatent = String(charRaw.patent || 'Recruta');

  // Evolução por Patentes: o NEX da ficha é só exposição e não mede progressão
  const nexMatters = !isPatentEvolutionActive(charRaw as any, seriesRules, true);
  if (nexMatters && typeof expectedNex === 'number' && charNex !== expectedNex) {
    return `O Mestre exige um personagem com NEX ${expectedNex}% para este convite (o personagem escolhido está em NEX ${charNex}%).`;
  }
  if (
    expectedPatent &&
    charPatent.trim().toLowerCase() !== expectedPatent.trim().toLowerCase()
  ) {
    return `O Mestre exige um personagem com patente "${expectedPatent}" para este convite (o personagem escolhido possui patente "${charPatent}").`;
  }
  return null;
}

// Aceitar convite pendente vinculando um personagem do cofre
campaignsRouter.post('/invites/:inviteId/accept', async (req: AuthenticatedRequest, res) => {
  try {
    const { inviteId } = req.params;
    const { characterId } = req.body;

    if (!inviteId || typeof inviteId !== 'string') {
      return res.status(400).json({ error: 'ID do convite inválido.' });
    }

    if (!characterId || typeof characterId !== 'string') {
      return res.status(400).json({ error: 'Selecione um personagem para entrar na aventura.' });
    }

    const invite = await prisma.campaignInvite.findUnique({
      where: { id: inviteId },
      include: { campaign: true },
    });

    if (!invite || invite.userId !== req.userId) {
      return res.status(404).json({ error: 'Convite não encontrado.' });
    }

    const character = await prisma.character.findUnique({
      where: { id: characterId },
    });

    if (!character || character.ownerId !== req.userId) {
      return res.status(403).json({ error: 'Este personagem não pertence a você.' });
    }

    if (character.system !== invite.campaign.system) {
      return res.status(400).json({
        error: `Esta campanha exige um personagem do sistema ${invite.campaign.system}.`,
      });
    }

    const expectedNex = invite.requiredNex ?? invite.campaign.requiredNex;
    const expectedPatent = invite.requiredPatent ?? invite.campaign.requiredPatent;
    const reqError = validateOrdemCharacterRequirements(
      character,
      expectedNex,
      expectedPatent,
      (invite.campaign as any).seriesRules
    );
    if (reqError) {
      return res.status(400).json({ error: reqError });
    }

    const sourceCheck = validateCharacterSourcesForCampaign(
      {
        system: character.system,
        sheetData: character.sheetData as Record<string, any>,
        inventory: Array.isArray(character.inventory) ? (character.inventory as any[]) : [],
      },
      (invite.campaign as any).allowedSources
    );
    if (!sourceCheck.ok) {
      return res.status(400).json({ error: sourceCheck.errorMessage });
    }

    // Se o personagem estava no modo de edição livre de outra mesa, a ficha volta à cópia antes de mudar
    const leftFreeEdit = await leaveFreeEditBeforeMove(prisma, characterId, invite.campaignId);
    if (leftFreeEdit) {
      req.app.get('io')?.to(leftFreeEdit.campaignId).emit('campaign:freeEditUpdated', {
        campaignId: leftFreeEdit.campaignId,
        freeEditCharacterIds: leftFreeEdit.ids,
      });
    }

    // Executa o vínculo do personagem e a confirmação do convite em uma única transação
    await prisma.$transaction([
      prisma.character.update({
        where: { id: characterId },
        data: { campaignId: invite.campaignId },
      }),
      prisma.campaignInvite.update({
        where: { id: inviteId },
        data: { status: 'ACCEPTED' },
      }),
    ]);
    // Se veio de outra mesa, sai da sala dela
    await refreshCampaignRoom(req.app.get('io'), character.campaignId);

    recordCampaignActivity(req.app.get('io'), {
      campaignId: invite.campaignId,
      characterId: character.id,
      characterName: character.name,
      category: 'system',
      summary: 'Entrou na campanha aceitando o convite do Mestre',
      tone: 'success',
    });

    return res.json({ message: 'Você entrou na aventura com sucesso!' });
  } catch (error) {
    console.error('Erro ao aceitar convite:', error);
    return res.status(500).json({ error: 'Erro interno ao aceitar convite.' });
  }
});

// Regras de criação de personagem da mesa dona do código (só o que o convite direto já mostra)
campaignsRouter.get('/by-code/:inviteCode', async (req: AuthenticatedRequest, res) => {
  try {
    const { inviteCode } = req.params;
    if (!inviteCode || typeof inviteCode !== 'string') {
      return res.status(400).json({ error: 'Informe o código da campanha.' });
    }

    const campaign = await prisma.campaign.findUnique({
      where: { inviteCode: inviteCode.trim().toUpperCase() },
      select: {
        id: true,
        name: true,
        system: true,
        requiredNex: true,
        requiredPatent: true,
        allowedSources: true,
        seriesRules: true,
      },
    });
    if (!campaign) {
      return res.status(404).json({ error: 'Nenhuma campanha encontrada com este código.' });
    }

    // Um convite direto pode exigir NEX e patente próprios (mesma regra da entrada por código)
    const invite = await prisma.campaignInvite.findUnique({
      where: { campaignId_userId: { campaignId: campaign.id, userId: req.userId! } },
      select: { requiredNex: true, requiredPatent: true },
    });

    return res.json({
      ...campaign,
      requiredNex: invite?.requiredNex ?? campaign.requiredNex,
      requiredPatent: invite?.requiredPatent ?? campaign.requiredPatent,
    });
  } catch (error) {
    console.error('Erro ao buscar campanha pelo código:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar a campanha.' });
  }
});

// Entrar em uma campanha usando o código de convite
campaignsRouter.post('/join-code', async (req: AuthenticatedRequest, res) => {
  try {
    const { inviteCode, characterId } = req.body;

    if (!inviteCode || typeof inviteCode !== 'string' || !characterId || typeof characterId !== 'string') {
      return res.status(400).json({ error: 'Informe o código da campanha e selecione um personagem.' });
    }

    const campaign = await prisma.campaign.findUnique({
      where: { inviteCode: inviteCode.trim().toUpperCase() },
    });

    if (!campaign) {
      return res.status(404).json({ error: 'Nenhuma campanha encontrada com este código.' });
    }

    if (campaign.dmId === req.userId) {
      return res.status(400).json({ error: 'Você já é o Mestre desta aventura.' });
    }

    const character = await prisma.character.findUnique({
      where: { id: characterId },
    });

    if (!character || character.ownerId !== req.userId) {
      return res.status(403).json({ error: 'Personagem inválido.' });
    }

    if (character.system !== campaign.system) {
      return res.status(400).json({
        error: `A campanha "${campaign.name}" usa o sistema ${campaign.system.toUpperCase()}, mas o personagem escolhido é de ${character.system.toUpperCase()}.`,
      });
    }

    const existingInvite = await prisma.campaignInvite.findUnique({
      where: {
        campaignId_userId: { campaignId: campaign.id, userId: req.userId! },
      },
    });
    const expectedNex = existingInvite?.requiredNex ?? campaign.requiredNex;
    const expectedPatent = existingInvite?.requiredPatent ?? campaign.requiredPatent;
    const reqError = validateOrdemCharacterRequirements(
      character,
      expectedNex,
      expectedPatent,
      (campaign as any).seriesRules
    );
    if (reqError) {
      return res.status(400).json({ error: reqError });
    }

    const sourceCheck = validateCharacterSourcesForCampaign(
      {
        system: character.system,
        sheetData: character.sheetData as Record<string, any>,
        inventory: Array.isArray(character.inventory) ? (character.inventory as any[]) : [],
      },
      (campaign as any).allowedSources
    );
    if (!sourceCheck.ok) {
      return res.status(400).json({ error: sourceCheck.errorMessage });
    }

    const leftFreeEdit = await leaveFreeEditBeforeMove(prisma, characterId, campaign.id);
    if (leftFreeEdit) {
      req.app.get('io')?.to(leftFreeEdit.campaignId).emit('campaign:freeEditUpdated', {
        campaignId: leftFreeEdit.campaignId,
        freeEditCharacterIds: leftFreeEdit.ids,
      });
    }

    await prisma.character.update({
      where: { id: characterId },
      data: { campaignId: campaign.id },
    });
    // Se veio de outra mesa, sai da sala dela
    await refreshCampaignRoom(req.app.get('io'), character.campaignId);

    // Caso houvesse um convite pendente para esta mesma campanha, marca como aceito
    await prisma.campaignInvite.updateMany({
      where: { campaignId: campaign.id, userId: req.userId },
      data: { status: 'ACCEPTED' },
    });

    recordCampaignActivity(req.app.get('io'), {
      campaignId: campaign.id,
      characterId: character.id,
      characterName: character.name,
      category: 'system',
      summary: 'Entrou na campanha usando o código de convite',
      tone: 'success',
    });

    recordAdminEvent({
      category: 'campaign',
      userId: req.userId,
      username: req.username,
      summary: `@${req.username || 'jogador'} entrou na campanha "${campaign.name}" com "${character.name}"`,
      details: `Código: ${campaign.inviteCode}`,
      ip: extractCleanIpFromRequest(req),
      device: summarizeUserAgent(req.headers['user-agent']),
      tone: 'info',
    });

    return res.json({ message: `Personagem vinculado à campanha ${campaign.name}!` });
  } catch (error) {
    console.error('Erro ao entrar por código:', error);
    return res.status(500).json({ error: 'Erro interno ao vincular personagem.' });
  }
});

// Recusar e remover um convite pendente
campaignsRouter.delete('/invites/:inviteId', async (req: AuthenticatedRequest, res) => {
  try {
    const { inviteId } = req.params;

    if (!inviteId || typeof inviteId !== 'string') {
      return res.status(400).json({ error: 'ID do convite inválido.' });
    }

    const invite = await prisma.campaignInvite.findUnique({
      where: { id: inviteId },
    });

    if (!invite || invite.userId !== req.userId) {
      return res.status(404).json({ error: 'Convite não encontrado.' });
    }

    await prisma.campaignInvite.delete({
      where: { id: inviteId },
    });

    return res.json({ message: 'Convite recusado.' });
  } catch (error) {
    console.error('Erro ao recusar convite:', error);
    return res.status(500).json({ error: 'Erro interno ao recusar convite.' });
  }
});

// Leitura leve e segura do placar público/individual de Cena de Horror para a ficha do jogador
campaignsRouter.get('/:campaignId/horror-scene', async (req: AuthenticatedRequest, res) => {
  try {
    const { campaignId } = req.params;
    if (!campaignId || typeof campaignId !== 'string') {
      return res.status(400).json({ error: 'ID da campanha inválido.' });
    }

    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
      select: {
        id: true,
        dmId: true,
        combatState: true,
        characters: {
          where: { ownerId: req.userId },
          select: { id: true },
        },
      },
    });

    if (!campaign) {
      return res.status(404).json({ error: 'Campanha não encontrada.' });
    }

    const isDm = campaign.dmId === req.userId;
    const ownedCharIds = new Set(campaign.characters.map((c) => c.id));
    if (!isDm && ownedCharIds.size === 0) {
      return res.status(403).json({ error: 'Sem acesso a esta campanha.' });
    }

    const rawCombat =
      campaign.combatState && typeof campaign.combatState === 'object'
        ? (campaign.combatState as Record<string, any>)
        : {};
    const rawScene = rawCombat?.director?.horrorScene;
    if (!rawScene || typeof rawScene !== 'object' || rawScene.activeMode === 'none') {
      return res.json({ horrorScene: null });
    }

    if (isDm) {
      return res.json({ horrorScene: rawScene });
    }

    const filterPerChar = <T,>(rec: Record<string, T> | undefined): Record<string, T> => {
      if (!rec || typeof rec !== 'object') return {};
      const out: Record<string, T> = {};
      for (const [charId, val] of Object.entries(rec)) {
        if (ownedCharIds.has(charId)) out[charId] = val;
      }
      return out;
    };

    const safeScene = {
      ...rawScene,
      chase: rawScene.chase
        ? {
            ...rawScene.chase,
            perCharacter: filterPerChar(rawScene.chase.perCharacter),
          }
        : undefined,
      stealth: rawScene.stealth
        ? {
            ...rawScene.stealth,
            perCharacter: filterPerChar(rawScene.stealth.perCharacter),
          }
        : undefined,
    };

    return res.json({ horrorScene: safeScene });
  } catch (error) {
    console.error('Erro ao buscar cena de horror ativa:', error);
    return res.status(500).json({ error: 'Erro ao carregar placar da cena.' });
  }
});

// Carregar todos os dados da campanha e fichas completas para o Escudo do Mestre
campaignsRouter.get('/:campaignId/dm-screen', async (req: AuthenticatedRequest, res) => {
  try {
    const { campaignId } = req.params;

    if (!campaignId || typeof campaignId !== 'string') {
      return res.status(400).json({ error: 'ID da campanha inválido.' });
    }

    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
      include: {
        characters: {
          include: {
            owner: {
              select: { id: true, username: true },
            },
          },
          orderBy: { name: 'asc' },
        },
        invites: {
          where: { status: 'PENDING' },
          include: {
            user: { select: { id: true, username: true } },
          },
        },
      },
    });

    if (!campaign) {
      return res.status(404).json({ error: 'Campanha não encontrada.' });
    }

    if (campaign.dmId !== req.userId) {
      return res.status(403).json({ error: 'Acesso restrito ao Mestre desta aventura.' });
    }

    const rawCombat = (
      campaign.combatState && typeof campaign.combatState === 'object'
        ? campaign.combatState
        : {}
    ) as Record<string, any>;
    const mergedLog = getCampaignActivityLog(
      campaignId,
      Array.isArray(rawCombat.activityLog) ? rawCombat.activityLog : []
    );

    return res.json({
      ...campaign,
      combatState: {
        ...rawCombat,
        activityLog: mergedLog,
      },
    });
  } catch (error) {
    console.error('Erro ao carregar Escudo do Mestre:', error);
    return res.status(500).json({ error: 'Erro ao carregar dados do Escudo do Mestre.' });
  }
});

// Atualizar as Travas de Edição de Ficha da campanha
campaignsRouter.put('/:campaignId/permissions', async (req: AuthenticatedRequest, res) => {
  try {
    const { campaignId } = req.params;

    if (!campaignId || typeof campaignId !== 'string') {
      return res.status(400).json({ error: 'ID da campanha inválido.' });
    }

    const existing = await prisma.campaign.findUnique({
      where: { id: campaignId },
    });

    if (!existing || existing.dmId !== req.userId) {
      return res.status(403).json({ error: 'Apenas o Mestre pode alterar as travas da mesa.' });
    }

    const {
      lockAllSheets,
      allowEditVitals,
      allowEditInventory,
      allowEditAbilities,
      allowEditAttributes,
      allowTrade,
      allowedSources,
      seriesRules,
    } = req.body;

    const nextAllowedSources =
      allowedSources !== undefined
        ? (getEffectiveAllowedSources(allowedSources, existing.system as any) as Prisma.InputJsonValue)
        : ((existing as any).allowedSources as Prisma.InputJsonValue | undefined);

    const shouldUpdateSeriesRules =
      existing.system === 'ordem-paranormal' &&
      (seriesRules !== undefined || allowedSources !== undefined);
    const nextSeriesRules = shouldUpdateSeriesRules
      ? (normalizeOrdemSeriesRules(
          seriesRules !== undefined ? seriesRules : ((existing as any).seriesRules as any),
          nextAllowedSources
        ) as unknown as Prisma.InputJsonValue)
      : undefined;

    const updated = await prisma.campaign.update({
      where: { id: campaignId },
      data: {
        lockAllSheets: lockAllSheets ?? existing.lockAllSheets,
        allowEditVitals: allowEditVitals ?? existing.allowEditVitals,
        allowEditInventory: allowEditInventory ?? existing.allowEditInventory,
        allowEditAbilities: allowEditAbilities ?? existing.allowEditAbilities,
        allowEditAttributes: allowEditAttributes ?? existing.allowEditAttributes,
        allowTrade: allowTrade ?? existing.allowTrade,
        ...(allowedSources !== undefined ? { allowedSources: nextAllowedSources } : {}),
        ...(nextSeriesRules !== undefined ? { seriesRules: nextSeriesRules } : {}),
      } as any,
    });

    req.app.get('io')?.to(campaignId).emit('campaign:permissionsUpdated', {
      lockAllSheets: updated.lockAllSheets,
      allowEditVitals: updated.allowEditVitals,
      allowEditInventory: updated.allowEditInventory,
      allowEditAbilities: updated.allowEditAbilities,
      allowEditAttributes: updated.allowEditAttributes,
      allowTrade: updated.allowTrade,
      allowedSources: ((updated as any).allowedSources as string[] | null) ?? null,
      seriesRules: ((updated as any).seriesRules as any) ?? null,
    });

    return res.json(updated);
  } catch (error) {
    console.error('Erro ao atualizar travas da campanha:', error);
    return res.status(500).json({ error: 'Erro ao atualizar permissões da mesa.' });
  }
});

// Liberação de progressão: o mestre lê as liberações e o histórico de subidas
campaignsRouter.get('/:campaignId/progression', async (req: AuthenticatedRequest, res) => {
  try {
    const { campaignId } = req.params;
    const campaign = await prisma.campaign.findUnique({ where: { id: String(campaignId) } });
    if (!campaign || campaign.dmId !== req.userId) {
      return res.status(403).json({ error: 'Apenas o Mestre pode ver a progressão da mesa.' });
    }
    return res.json({
      progressionGrants: readGrants(campaign.progressionGrants),
      progressionHistory: summarizeHistory(readHistory(campaign.progressionHistory)),
    });
  } catch (error) {
    console.error('Erro ao ler progressão da campanha:', error);
    return res.status(500).json({ error: 'Erro ao ler a progressão da mesa.' });
  }
});

// Liberação de progressão: o mestre concede ou revoga (substitui o mapa inteiro)
campaignsRouter.put('/:campaignId/progression-grants', async (req: AuthenticatedRequest, res) => {
  try {
    const { campaignId } = req.params;
    const campaign = await prisma.campaign.findUnique({
      where: { id: String(campaignId) },
      include: { characters: { select: { id: true } } },
    });
    if (!campaign || campaign.dmId !== req.userId) {
      return res.status(403).json({ error: 'Apenas o Mestre pode liberar a evolução.' });
    }
    // Só muda os personagens enviados (o resto do mapa é relido aqui, para não desfazer um consumo recente)
    const memberIds = new Set(campaign.characters.map((c) => c.id));
    const rawChanges = req.body?.changes;
    if (!rawChanges || typeof rawChanges !== 'object' || Array.isArray(rawChanges)) {
      return res.status(400).json({ error: 'Informe as mudanças de liberação.' });
    }
    const toSet = readGrants(
      Object.fromEntries(Object.entries(rawChanges).filter(([, v]) => v !== null))
    );
    const toRemove = Object.entries(rawChanges)
      .filter(([, v]) => v === null)
      .map(([charId]) => charId);
    const grants = await prisma.$transaction(async (tx) => {
      const fresh = await tx.campaign.findUnique({ where: { id: campaign.id } });
      const next = readGrants(fresh?.progressionGrants);
      for (const charId of toRemove) delete next[charId];
      for (const [charId, grant] of Object.entries(toSet)) {
        if (memberIds.has(charId)) next[charId] = grant;
      }
      await tx.campaign.update({ where: { id: campaign.id }, data: { progressionGrants: asJson(next) } });
      return next;
    });
    req.app.get('io')?.to(campaign.id).emit('campaign:progressionGrantsUpdated', {
      campaignId: campaign.id,
      progressionGrants: grants,
    });
    return res.json({ progressionGrants: grants });
  } catch (error) {
    console.error('Erro ao salvar liberações de progressão:', error);
    return res.status(500).json({ error: 'Erro ao salvar a liberação de evolução.' });
  }
});

// Liberação de progressão: o mestre desfaz a última subida de um personagem
campaignsRouter.post('/:campaignId/progression/:characterId/undo', async (req: AuthenticatedRequest, res) => {
  try {
    const campaignId = String(req.params.campaignId);
    const characterId = String(req.params.characterId);
    const result = await prisma.$transaction(async (tx) => {
      const campaign = await tx.campaign.findUnique({ where: { id: campaignId } });
      if (!campaign || campaign.dmId !== req.userId) {
        return { ok: false as const, status: 403, error: 'Apenas o Mestre pode desfazer uma subida.' };
      }
      const character = await tx.character.findUnique({ where: { id: characterId } });
      if (!character || character.campaignId !== campaignId) {
        return { ok: false as const, status: 404, error: 'Personagem não encontrado nesta mesa.' };
      }
      if (readFreeEditIds(campaign.freeEditCharacterIds).includes(characterId)) {
        return {
          ok: false as const,
          status: 409,
          error: 'Este personagem está no modo de edição livre. Encerre o modo antes de desfazer uma subida.',
        };
      }
      const history = readHistory(campaign.progressionHistory);
      const list = history[characterId] || [];
      const entry = list[list.length - 1];
      if (!entry) return { ok: false as const, status: 409, error: 'Não há subida registrada para desfazer.' };

      const undone = applyProgressionUndo(
        { sheetData: (character.sheetData as any) || {}, vitals: Array.isArray(character.vitals) ? (character.vitals as any) : [] },
        entry,
        campaign.seriesRules as any,
        { force: req.body?.force === true }
      );
      if (undone.status === 'error') return { ok: false as const, status: 409, error: undone.error };
      if (undone.status === 'conflict') {
        return {
          ok: false as const,
          status: 409,
          error: 'Alguns campos mudaram depois dessa subida.',
          conflicts: undone.conflicts,
        };
      }
      // Fichas abertas antes do desfazer ficam desatualizadas: o próximo save delas é recusado e recarrega
      undone.sheetData.progressionRev = Number((character.sheetData as any)?.progressionRev ?? 0) + 1;

      const grants = readGrants(campaign.progressionGrants);
      if (entry.consumed) grants[characterId] = grantAfterRefund(grants[characterId], entry);
      const nextHistory = { ...history };
      if (list.length > 1) nextHistory[characterId] = list.slice(0, -1);
      else delete nextHistory[characterId];

      await tx.character.update({
        where: { id: characterId },
        data: { sheetData: asJson(undone.sheetData), vitals: asJson(undone.vitals) },
      });
      await tx.campaign.update({
        where: { id: campaignId },
        data: { progressionGrants: asJson(grants), progressionHistory: asJson(nextHistory) },
      });
      return {
        ok: true as const,
        grants,
        history: nextHistory,
        entry,
        characterName: character.name,
        overwritten: undone.overwritten,
      };
    });

    if (!result.ok) {
      return res
        .status(result.status)
        .json({ error: result.error, ...('conflicts' in result ? { conflicts: result.conflicts } : {}) });
    }

    const io = req.app.get('io');
    io?.to(campaignId).emit('character:updated', { characterId });
    io?.to(campaignId).emit('campaign:progressionGrantsUpdated', { campaignId, progressionGrants: result.grants });
    return res.json({
      progressionGrants: result.grants,
      progressionHistory: summarizeHistory(result.history),
      overwritten: result.overwritten,
    });
  } catch (error) {
    console.error('Erro ao desfazer subida:', error);
    return res.status(500).json({ error: 'Erro ao desfazer a subida.' });
  }
});

// Modo de edição livre: o mestre vê quem está no modo e quando a cópia foi guardada
campaignsRouter.get('/:campaignId/free-edit', async (req: AuthenticatedRequest, res) => {
  try {
    const campaign = await prisma.campaign.findUnique({ where: { id: String(req.params.campaignId) } });
    if (!campaign || campaign.dmId !== req.userId) {
      return res.status(403).json({ error: 'Apenas o Mestre pode ver o modo de edição livre.' });
    }
    let snapshots = readFreeEditSnapshots(campaign.freeEditSnapshots);
    let ids = readFreeEditIds(campaign.freeEditCharacterIds);
    // Personagem que saiu da mesa por outro caminho (ex.: excluído pelo admin) não fica preso no modo
    const members = await prisma.character.findMany({ where: { campaignId: campaign.id }, select: { id: true } });
    const memberIds = new Set(members.map((m) => m.id));
    const orphans = ids.filter((id) => !memberIds.has(id));
    if (orphans.length) {
      const pruned = await prisma.$transaction((tx) =>
        endFreeEdit(tx, campaign.id, Object.fromEntries(orphans.map((id) => [id, 'keep' as const])))
      );
      ids = pruned?.ids ?? ids.filter((id) => memberIds.has(id));
      snapshots = Object.fromEntries(Object.entries(snapshots).filter(([id]) => ids.includes(id)));
    }
    return res.json({
      freeEditCharacterIds: ids,
      takenAt: Object.fromEntries(ids.map((id) => [id, snapshots[id]?.takenAt ?? null])),
    });
  } catch (error) {
    console.error('Erro ao ler o modo de edição livre:', error);
    return res.status(500).json({ error: 'Erro ao ler o modo de edição livre.' });
  }
});

// Modo de edição livre: inicia ou inclui personagens (guarda a cópia de cada ficha)
campaignsRouter.post('/:campaignId/free-edit', async (req: AuthenticatedRequest, res) => {
  try {
    const campaignId = String(req.params.campaignId);
    const characterIds = req.body?.characterIds;
    if (!Array.isArray(characterIds) || characterIds.some((id) => typeof id !== 'string')) {
      return res.status(400).json({ error: 'Informe os personagens.' });
    }
    const result = await prisma.$transaction(async (tx) => {
      const campaign = await tx.campaign.findUnique({ where: { id: campaignId } });
      if (!campaign || campaign.dmId !== req.userId) return null;
      return startFreeEdit(tx, campaignId, characterIds);
    });
    if (!result) return res.status(403).json({ error: 'Apenas o Mestre pode iniciar o modo de edição livre.' });

    const io = req.app.get('io');
    io?.to(campaignId).emit('campaign:freeEditUpdated', { campaignId, freeEditCharacterIds: result.ids });
    for (const c of result.added) {
      recordCampaignActivity(io, {
        campaignId,
        characterId: c.id,
        characterName: c.name,
        actorLabel: 'Mestre',
        category: 'system',
        summary: 'Entrou no modo de edição livre',
        tone: 'info',
      });
    }
    return res.json({ freeEditCharacterIds: result.ids });
  } catch (error) {
    console.error('Erro ao iniciar o modo de edição livre:', error);
    return res.status(500).json({ error: 'Erro ao iniciar o modo de edição livre.' });
  }
});

// Modo de edição livre: encerra para os personagens enviados, restaurando ou mantendo cada ficha
campaignsRouter.post('/:campaignId/free-edit/end', async (req: AuthenticatedRequest, res) => {
  try {
    const campaignId = String(req.params.campaignId);
    const raw = req.body?.characters;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return res.status(400).json({ error: 'Informe os personagens.' });
    }
    const decisions = Object.fromEntries(
      Object.entries(raw).map(([id, d]) => [id, d === 'keep' ? ('keep' as const) : ('restore' as const)])
    );
    const result = await prisma.$transaction(async (tx) => {
      const campaign = await tx.campaign.findUnique({ where: { id: campaignId } });
      if (!campaign || campaign.dmId !== req.userId) return null;
      return endFreeEdit(tx, campaignId, decisions);
    });
    if (!result) return res.status(403).json({ error: 'Apenas o Mestre pode encerrar o modo de edição livre.' });

    const io = req.app.get('io');
    io?.to(campaignId).emit('campaign:freeEditUpdated', { campaignId, freeEditCharacterIds: result.ids });
    for (const c of result.restored) {
      io?.to(campaignId).emit('character:updated', { characterId: c.id });
    }
    for (const [list, summary] of [
      [result.restored, 'Saiu do modo de edição livre: ficha restaurada'],
      [result.kept, 'Saiu do modo de edição livre: ficha mantida'],
    ] as const) {
      for (const c of list) {
        recordCampaignActivity(io, {
          campaignId,
          characterId: c.id,
          characterName: c.name,
          actorLabel: 'Mestre',
          category: 'system',
          summary,
          tone: 'info',
        });
      }
    }
    return res.json({
      freeEditCharacterIds: result.ids,
      restored: result.restored.map((c) => c.id),
      kept: result.kept.map((c) => c.id),
    });
  } catch (error) {
    console.error('Erro ao encerrar o modo de edição livre:', error);
    return res.status(500).json({ error: 'Erro ao encerrar o modo de edição livre.' });
  }
});

// Salvar dados dos blocos do Escudo do Mestre no banco SQLite (Etapa 4D)
campaignsRouter.put('/:campaignId/dm-data', async (req: AuthenticatedRequest, res) => {
  try {
    const { campaignId } = req.params;

    if (!campaignId || typeof campaignId !== 'string') {
      return res.status(400).json({ error: 'ID da campanha inválido.' });
    }

    const existing = await prisma.campaign.findUnique({
      where: { id: campaignId },
    });

    if (!existing || existing.dmId !== req.userId) {
      return res.status(403).json({ error: 'Apenas o Mestre pode salvar dados desta campanha.' });
    }

    const { dmNotes, combatState, threats, campaignItems, merchants, postIts } = req.body;

    if (combatState && typeof combatState === 'object' && 'activityLog' in combatState) {
      const logs = (combatState as Record<string, unknown>).activityLog;
      if (Array.isArray(logs) && logs.length === 0) {
        clearCampaignActivityLog(campaignId);
      } else {
        syncCampaignActivityLogFromClient(campaignId, logs);
      }
    }

    const updated = await prisma.campaign.update({
      where: { id: campaignId },
      data: {
        dmNotes: dmNotes !== undefined ? String(dmNotes) : existing.dmNotes,
        combatState:
          combatState !== undefined
            ? (combatState as Prisma.InputJsonValue)
            : (existing.combatState as Prisma.InputJsonValue),
        threats:
          threats !== undefined
            ? (threats as Prisma.InputJsonValue)
            : (existing.threats as Prisma.InputJsonValue),
        campaignItems:
          campaignItems !== undefined
            ? (campaignItems as Prisma.InputJsonValue)
            : (existing.campaignItems as Prisma.InputJsonValue),
        merchants:
          merchants !== undefined
            ? (merchants as Prisma.InputJsonValue)
            : (existing.merchants as Prisma.InputJsonValue),
        postIts:
          postIts !== undefined
            ? (postIts as Prisma.InputJsonValue)
            : (existing.postIts as Prisma.InputJsonValue),
      },
    });

    return res.json(updated);
  } catch (error) {
    console.error('Erro ao salvar dados do Escudo do Mestre:', error);
    return res.status(500).json({ error: 'Erro ao salvar dados da campanha no banco.' });
  }
});

// Imagem de uma criatura do Bestiário só nesta mesa (sobrepõe a imagem padrão do admin). Apenas o Mestre.
campaignsRouter.put('/:campaignId/bestiary-images/:templateId', async (req: AuthenticatedRequest, res) => {
  try {
    const campaignId = String(req.params.campaignId || '');
    const templateId = String(req.params.templateId || '').trim();
    if (!campaignId || !templateId || templateId.length > 200) {
      return res.status(400).json({ error: 'Campanha ou criatura inválida.' });
    }

    const existing = await prisma.campaign.findUnique({
      where: { id: campaignId },
      select: { dmId: true, bestiaryImages: true },
    });
    if (!existing || existing.dmId !== req.userId) {
      return res.status(403).json({ error: 'Apenas o Mestre pode alterar as imagens desta mesa.' });
    }

    const rawUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    if (rawUrl && !isAcceptableImageUrl(rawUrl)) {
      return res.status(400).json({ error: 'Endereço de imagem inválido.' });
    }

    const current =
      existing.bestiaryImages && typeof existing.bestiaryImages === 'object' && !Array.isArray(existing.bestiaryImages)
        ? { ...(existing.bestiaryImages as Record<string, string>) }
        : {};
    if (rawUrl) current[templateId] = rawUrl;
    else delete current[templateId];

    await prisma.campaign.update({
      where: { id: campaignId },
      data: { bestiaryImages: current as Prisma.InputJsonValue },
    });
    return res.json({ ok: true, templateId, imageUrl: rawUrl || null, bestiaryImages: current });
  } catch (error) {
    console.error('Erro ao salvar imagem da criatura na mesa:', error);
    return res.status(500).json({ error: 'Erro ao salvar imagem da criatura nesta mesa.' });
  }
});

// 1. Listar aliados da mesma campanha disponíveis para receber itens (Etapa 4E)
/** Só diz se o personagem morreu; o resto da ficha não sai daqui. */
function isDeadSheet(sheetData: unknown): boolean {
  try {
    const raw = typeof sheetData === 'string' ? JSON.parse(sheetData) : sheetData;
    return Boolean((raw as { deathAt?: number } | null)?.deathAt);
  } catch {
    return false;
  }
}

campaignsRouter.get('/:campaignId/trade-targets', async (req: AuthenticatedRequest, res) => {
  try {
    const { campaignId } = req.params;

    if (!campaignId || typeof campaignId !== 'string') {
      return res.status(400).json({ error: 'ID da campanha inválido.' });
    }

    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
      include: {
        characters: {
          select: {
            id: true,
            name: true,
            ownerId: true,
            owner: { select: { username: true } },
            sheetData: true,
          },
          orderBy: { name: 'asc' },
        },
      },
    });

    if (!campaign) {
      return res.status(404).json({ error: 'Campanha não encontrada.' });
    }

    return res.json({
      allowTrade: campaign.allowTrade && !campaign.lockAllSheets,
      characters: campaign.characters.map(({ sheetData, ...rest }) => ({
        ...rest,
        isDead: isDeadSheet(sheetData),
      })),
    });
  } catch (error) {
    console.error('Erro ao buscar aliados para troca:', error);
    return res.status(500).json({ error: 'Erro ao carregar aliados da mesa.' });
  }
});

// 2. Transferência de itens
campaignsRouter.post('/:campaignId/transfer-item', async (req: AuthenticatedRequest, res) => {
  try {
    const { campaignId } = req.params;
    const { fromCharacterId, toCharacterId, itemId, quantity } = req.body;

    if (
      !campaignId ||
      typeof campaignId !== 'string' ||
      !fromCharacterId ||
      typeof fromCharacterId !== 'string' ||
      !toCharacterId ||
      typeof toCharacterId !== 'string' ||
      !itemId ||
      typeof itemId !== 'string'
    ) {
      return res.status(400).json({ error: 'Dados incompletos para a transferência do item.' });
    }
    if (!campaignId || !fromCharacterId || !toCharacterId || !itemId) {
      return res.status(400).json({ error: 'Dados incompletos para a transferência do item.' });
    }

    if (fromCharacterId === toCharacterId) {
      return res.status(400).json({ error: 'Selecione um aliado diferente para receber o item.' });
    }

    const campaign = await prisma.campaign.findUnique({
      where: { id: campaignId },
    });

    if (!campaign) {
      return res.status(404).json({ error: 'Campanha não encontrada.' });
    }

    const isDM = campaign.dmId === req.userId;

    // Modo de edição livre: a restauração duplicaria ou sumiria com um item trocado com quem está fora
    const transferRule = freeEditTransferRule(
      readFreeEditIds(campaign.freeEditCharacterIds),
      fromCharacterId,
      toCharacterId
    );
    if (transferRule === 'blocked') {
      return res.status(403).json({
        error: 'Só dá para trocar itens entre personagens que estão no mesmo modo (edição livre ou jogo normal).',
      });
    }

    // Trava de Segurança no Servidor: Verifica se o Mestre liberou as trocas na mesa
    if (!isDM && transferRule !== 'free' && (campaign.lockAllSheets || !campaign.allowTrade)) {
      return res.status(403).json({
        error: 'O Mestre bloqueou a passagem de itens entre jogadores neste momento.',
      });
    }

    const [senderChar, receiverChar] = await Promise.all([
      prisma.character.findUnique({ where: { id: fromCharacterId } }),
      prisma.character.findUnique({ where: { id: toCharacterId } }),
    ]);

    if (!senderChar || !receiverChar) {
      return res.status(404).json({ error: 'Personagem remetente ou destinatário não encontrado.' });
    }

    if (senderChar.campaignId !== campaignId || receiverChar.campaignId !== campaignId) {
      return res.status(400).json({ error: 'Ambos os personagens devem pertencer à mesma campanha.' });
    }

    if (!isDM && senderChar.ownerId !== req.userId) {
      return res.status(403).json({ error: 'Você só pode passar itens da sua própria ficha.' });
    }

    const senderInventory = Array.isArray(senderChar.inventory) ? (senderChar.inventory as any[]) : [];
    const senderAttacks = Array.isArray(senderChar.attacks) ? (senderChar.attacks as any[]) : [];

    const itemToTransfer = senderInventory.find((i) => i.id === itemId);
    if (!itemToTransfer) {
      return res.status(404).json({ error: 'Item não encontrado na sua mochila.' });
    }

    const availableQty = Number(itemToTransfer.quantity) || 1;
    const transferQty = Math.max(1, Math.min(Number(quantity) || 1, availableQty));
    const remainingQty = availableQty - transferQty;

    // 1. Atualiza o inventário do Remetente (Subtrai da pilha ou remove o item se zerar)
    let nextSenderInventory: any[];
    if (remainingQty > 0) {
      nextSenderInventory = senderInventory.map((i) =>
        i.id === itemId ? { ...i, quantity: remainingQty } : i
      );
    } else {
      nextSenderInventory = senderInventory.filter((i) => i.id !== itemId);
    }

    // Verifica se este item tem um ataque de arma vinculado
    const matchingAttack = senderAttacks.find(
      (atk) => String(atk?.name ?? '').toLowerCase().trim() === String(itemToTransfer.name).toLowerCase().trim()
    );

    // Só remove o ataque do remetente se ele entregou TODAS as unidades daquela arma
    const nextSenderAttacks =
      matchingAttack && remainingQty === 0
        ? senderAttacks.filter((atk) => atk.id !== matchingAttack.id)
        : senderAttacks;

    // 2. Monta o pacote que o Destinatário vai receber
    const transferredItemPayload = {
      ...itemToTransfer,
      id: Math.random().toString(36).substring(2, 9),
      quantity: transferQty,
      isEquipped: false,
    };

    const receiverInventory = Array.isArray(receiverChar.inventory)
      ? (receiverChar.inventory as any[])
      : [];
    const receiverAttacks = Array.isArray(receiverChar.attacks)
      ? (receiverChar.attacks as any[])
      : [];

    // Verifica se o destinatário já tem esse mesmo item para somar na pilha dele!
    const existingReceiverIdx = receiverInventory.findIndex(
      (i) =>
        String(i.name).toLowerCase().trim() === String(itemToTransfer.name).toLowerCase().trim() &&
        Number(i.slots) === Number(itemToTransfer.slots)
    );

    let nextReceiverInventory: any[];
    if (existingReceiverIdx >= 0) {
      nextReceiverInventory = receiverInventory.map((i, idx) =>
        idx === existingReceiverIdx
          ? { ...i, quantity: (Number(i.quantity) || 1) + transferQty }
          : i
      );
    } else {
      nextReceiverInventory = [...receiverInventory, transferredItemPayload];
    }

    // Se for uma arma e o destinatário ainda não tiver o botão de ataque dela, adiciona o ataque!
    const receiverAlreadyHasAttack =
      matchingAttack &&
      receiverAttacks.some(
        (a) => a.name.toLowerCase().trim() === String(matchingAttack.name).toLowerCase().trim()
      );

    const transferredAttackPayload = matchingAttack
      ? { ...matchingAttack, id: Math.random().toString(36).substring(2, 9) }
      : undefined;

    const nextReceiverAttacks =
      transferredAttackPayload && !receiverAlreadyHasAttack
        ? [...receiverAttacks, transferredAttackPayload]
        : receiverAttacks;

    // 3. Executa a gravação nos dois personagens em uma única transação atômica no SQLite
    // Relê dentro da transação: o modo de edição livre ou as mochilas podem ter mudado desde a leitura
    const sameJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    const written = await prisma.$transaction(async (tx) => {
      const [freshCampaign, freshSender, freshReceiver] = await Promise.all([
        tx.campaign.findUnique({ where: { id: campaignId }, select: { freeEditCharacterIds: true } }),
        tx.character.findUnique({ where: { id: senderChar.id } }),
        tx.character.findUnique({ where: { id: receiverChar.id } }),
      ]);
      const freshRule = freeEditTransferRule(
        readFreeEditIds(freshCampaign?.freeEditCharacterIds),
        fromCharacterId,
        toCharacterId
      );
      if (
        freshRule !== transferRule ||
        !freshSender ||
        !freshReceiver ||
        freshSender.campaignId !== campaignId ||
        freshReceiver.campaignId !== campaignId ||
        !sameJson(freshSender.inventory, senderChar.inventory) ||
        !sameJson(freshSender.attacks, senderChar.attacks) ||
        !sameJson(freshReceiver.inventory, receiverChar.inventory) ||
        !sameJson(freshReceiver.attacks, receiverChar.attacks)
      ) {
        return null;
      }
      const sender = await tx.character.update({
        where: { id: senderChar.id },
        data: {
          inventory: nextSenderInventory as Prisma.InputJsonValue,
          attacks: nextSenderAttacks as Prisma.InputJsonValue,
        },
      });
      await tx.character.update({
        where: { id: receiverChar.id },
        data: {
          inventory: nextReceiverInventory as Prisma.InputJsonValue,
          attacks: nextReceiverAttacks as Prisma.InputJsonValue,
        },
      });
      return sender;
    });
    if (!written) {
      return res.status(409).json({ error: 'As fichas mudaram durante a troca. Tente de novo.' });
    }
    const updatedSender = written;

    recordCampaignActivity(req.app.get('io'), {
      campaignId,
      characterId: senderChar.id,
      characterName: senderChar.name,
      category: 'transfer',
      summary: `Passou ${transferQty}x ${itemToTransfer.name} para ${receiverChar.name}`,
      costText: `${transferQty}x`,
      tone: 'info',
    });

    return res.json({
      message: `${transferQty}x ${itemToTransfer.name} entregue para ${receiverChar.name}!`,
      updatedSender,
      transferredItem: transferredItemPayload,
      transferredAttack: transferredAttackPayload,
    });
  } catch (error) {
    console.error('Erro na transferência de item:', error);
    return res.status(500).json({ error: 'Erro interno ao transferir item.' });
  }
});

// 3. Aplicar ou remover Efeito de Cena a personagens selecionados da campanha (ex.: Discurso Motivador)
campaignsRouter.post('/:campaignId/apply-scene-effect', async (req: AuthenticatedRequest, res) => {
  try {
    const campaignId = req.params.campaignId;
    const { targetCharacterIds, effect, removeEffectId } = req.body;

    if (!campaignId || typeof campaignId !== 'string' || !Array.isArray(targetCharacterIds) || targetCharacterIds.length === 0) {
      return res.status(400).json({ error: 'Parâmetros inválidos para aplicar efeito de cena.' });
    }

    const effectIdToTarget = removeEffectId || effect?.id;

    // Lê e grava na mesma transação: uma restauração do modo de edição livre no meio não é sobrescrita
    const { characters, updatedIds } = await prisma.$transaction(async (tx) => {
    const characters = await tx.character.findMany({
      where: {
        id: { in: targetCharacterIds },
        campaignId,
      },
      select: {
        id: true,
        name: true,
        sheetData: true,
      },
    });

    const updatedIds: string[] = [];
    for (const char of characters) {
      const rawSheet = (char.sheetData || {}) as Record<string, any>;
      const currentEffects: SceneEffect[] = Array.isArray(rawSheet.sceneEffects)
        ? rawSheet.sceneEffects
        : [];

      let nextEffects = currentEffects.filter((e) => e.id !== effectIdToTarget);

      if (effect && !removeEffectId) {
        nextEffects.push(effect);
      }

      const nextSheetData = {
        ...rawSheet,
        sceneEffects: nextEffects,
      };

      await tx.character.update({
        where: { id: char.id },
        data: { sheetData: nextSheetData as any },
      });

      updatedIds.push(char.id);
    }
    return { characters, updatedIds };
    });

    if (characters.length === 0) {
      return res.status(404).json({ error: 'Nenhum personagem válido encontrado na campanha.' });
    }

    const io = req.app.get('io');
    if (io) {
      for (const charId of updatedIds) {
        io.to(campaignId).emit('character:updated', { characterId: charId });
      }
      const namesList = characters.map((c) => c.name).join(', ');
      if (removeEffectId) {
        recordCampaignActivity(io, {
          campaignId,
          characterName: '👑 Mesa',
          category: 'condition',
          summary: `Encerrou efeito em cena (${removeEffectId}) de: ${namesList}`,
          tone: 'neutral',
        });
      } else if (effect?.name) {
        recordCampaignActivity(io, {
          campaignId,
          characterName: '👑 Mesa',
          category: 'ability',
          summary: `Aplicou efeito de cena "${effect.name}" em: ${namesList}`,
          details: effect.description,
          tone: 'purple',
        });
      }
    }

    return res.json({ success: true, updatedCount: updatedIds.length, updatedIds });
  } catch (error) {
    console.error('Erro ao aplicar efeito de cena na campanha:', error);
    return res.status(500).json({ error: 'Erro interno ao sincronizar efeitos da cena.' });
  }
});

// 1. Remover ou desvincular um personagem da campanha (Devolve a ficha intacta para o Cofre do jogador)
campaignsRouter.put('/:campaignId/remove-character/:characterId', async (req: AuthenticatedRequest, res) => {
  try {
    const { campaignId, characterId } = req.params;

    if (
      !campaignId ||
      typeof campaignId !== 'string' ||
      !characterId ||
      typeof characterId !== 'string'
    ) {
      return res.status(400).json({ error: 'Parâmetros inválidos.' });
    }

    const [campaign, character] = await Promise.all([
      prisma.campaign.findUnique({ where: { id: campaignId } }),
      prisma.character.findUnique({ where: { id: characterId } }),
    ]);

    if (!campaign || !character) {
      return res.status(404).json({ error: 'Campanha ou personagem não encontrado.' });
    }

    const isDM = campaign.dmId === req.userId;
    const isOwner = character.ownerId === req.userId;

    if (!isDM && !isOwner) {
      return res.status(403).json({ error: 'Sem permissão para remover este personagem da mesa.' });
    }

    // No modo de edição livre, a ficha volta à cópia antes de sair da mesa
    const leftFreeEdit = await prisma.$transaction(async (tx) => {
      const ended = await leaveFreeEditBeforeMove(tx, characterId, null);
      await tx.character.update({ where: { id: characterId }, data: { campaignId: null } });
      return ended;
    });
    if (leftFreeEdit) {
      const io = req.app.get('io');
      io?.to(campaignId).emit('campaign:freeEditUpdated', { campaignId, freeEditCharacterIds: leftFreeEdit.ids });
      io?.to(campaignId).emit('character:updated', { characterId });
      recordCampaignActivity(io, {
        campaignId,
        characterId,
        characterName: character.name,
        category: 'system',
        summary: 'Saiu do modo de edição livre ao deixar a mesa: ficha restaurada',
        tone: 'info',
      });
    }
    // Liberação e histórico de subidas não seguem o personagem para fora da mesa
    await prisma.campaign.update({
      where: { id: campaignId },
      data: {
        progressionGrants: asJson(withoutCharacter(readGrants(campaign.progressionGrants), characterId)),
        progressionHistory: asJson(withoutCharacter(readHistory(campaign.progressionHistory), characterId)),
      },
    });

    recordCampaignActivity(req.app.get('io'), {
      campaignId,
      characterId: character.id,
      characterName: character.name,
      actorLabel: isDM ? '👑 Mestre' : undefined,
      category: 'system',
      summary: 'Personagem removido/desvinculado da campanha (devolvido ao Cofre)',
      tone: 'warning',
    });

    await refreshCampaignRoom(req.app.get('io'), campaignId);

    return res.json({ message: 'Personagem devolvido ao Cofre com sucesso.' });
  } catch (error) {
    console.error('Erro ao remover personagem da campanha:', error);
    return res.status(500).json({ error: 'Erro ao desvincular personagem da mesa.' });
  }
});

// 2. Excluir uma campanha inteira (Desvinculando os personagens antes para preservá-los no Cofre!)
campaignsRouter.delete('/:campaignId', async (req: AuthenticatedRequest, res) => {
  try {
    const { campaignId } = req.params;

    if (!campaignId || typeof campaignId !== 'string') {
      return res.status(400).json({ error: 'ID da campanha inválido.' });
    }

    const existing = await prisma.campaign.findUnique({
      where: { id: campaignId },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Campanha não encontrada.' });
    }

    if (existing.dmId !== req.userId) {
      return res.status(403).json({ error: 'Apenas o Mestre pode excluir esta campanha.' });
    }

    // Fichas no modo de edição livre voltam à cópia antes de irem para o Cofre
    await prisma.$transaction(async (tx) => {
      await restoreAllFreeEdit(tx, campaignId);
    });

    await prisma.$transaction([
      prisma.character.updateMany({
        where: { campaignId },
        data: { campaignId: null },
      }),
      prisma.campaignInvite.deleteMany({
        where: { campaignId },
      }),
      prisma.campaign.delete({
        where: { id: campaignId },
      }),
    ]);

    recordAdminEvent({
      category: 'campaign',
      userId: req.userId,
      username: req.username,
      summary: `@${req.username || 'mestre'} encerrou e excluiu a campanha "${existing.name}"`,
      ip: extractCleanIpFromRequest(req),
      device: summarizeUserAgent(req.headers['user-agent']),
      tone: 'warning',
    });

    await refreshCampaignRoom(req.app.get('io'), campaignId);

    return res.json({ message: 'Campanha encerrada e excluída com sucesso.' });
  } catch (error) {
    console.error('Erro ao excluir campanha:', error);
    return res.status(500).json({ error: 'Erro interno ao excluir campanha.' });
  }
});