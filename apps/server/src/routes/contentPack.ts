import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { getPacksDir } from '../config';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/authMiddleware';
import {
  getLoadedContentPackState,
  isValidContentPack,
  saveImportedContentPack,
} from '../contentPackService';
import { resetOrdemCompendiumSync } from './compendium';
import {
  extractCleanIpFromRequest,
  recordAdminEvent,
  summarizeUserAgent,
} from '../adminTelemetryService';

export const contentPackRouter = Router();

/**
 * Fonte dos Sigilos de Conhecimento (efeito "Sinais do Outro Lado" da TV).
 * Fica na pasta de packs, fora do Git, e só é entregue a quem está logado.
 */
const SIGIL_FONT_RELATIVE = path.join('sigilos_de_conhecimento', 'SigilosDeConhecimento.ttf');

contentPackRouter.get('/sigil-font', authMiddleware as any, (_req, res) => {
  const fontPath = path.join(getPacksDir(), SIGIL_FONT_RELATIVE);
  if (!fs.existsSync(fontPath)) {
    return res.status(404).json({ error: 'Fonte dos sigilos não encontrada na pasta de packs.' });
  }
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.type('font/ttf');
  return res.sendFile(fontPath);
});

// Traz o texto do livro: só para quem está logado
contentPackRouter.get('/', authMiddleware as any, (_req, res) => {
  return res.json(getLoadedContentPackState());
});

contentPackRouter.post('/import', authMiddleware as any, async (req: AuthenticatedRequest, res) => {
  try {
    const currentUser = req.userId
      ? await prisma.user.findUnique({
          where: { id: req.userId },
          select: { isAdmin: true },
        })
      : null;

    if (!currentUser?.isAdmin) {
      return res.status(403).json({
        error: 'Apenas administradores podem importar Content Packs no servidor.',
      });
    }

    if (!isValidContentPack(req.body)) {
      return res.status(400).json({
        error:
          'Arquivo JSON inválido: inclua ao menos uma seção válida de Content Pack (rituals, compendium, origins, etc.).',
      });
    }

    const stats = saveImportedContentPack(req.body);
    resetOrdemCompendiumSync();

    recordAdminEvent({
      category: 'system',
      userId: req.userId,
      username: req.username,
      summary: `Content Pack local importado por @${req.username || 'admin'}`,
      details: `${stats?.totalApplied ?? 0} descrições aplicadas`,
      ip: extractCleanIpFromRequest(req),
      device: summarizeUserAgent(req.headers['user-agent']),
      tone: 'purple',
    });

    return res.json({
      message: 'Content Pack importado e aplicado com sucesso!',
      stats,
    });
  } catch (error) {
    console.error('Erro ao importar Content Pack:', error);
    return res.status(500).json({ error: 'Erro ao salvar Content Pack local.' });
  }
});
