import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/authMiddleware';
import { IS_PRODUCTION } from '../config';
import {
  ORDEM_COMPENDIUM_ENTRIES,
  ORDEM_RENAMED_POWERS,
  ORDEM_SKILLS_METADATA,
  isAcceptableImageUrl,
  isContentPackLoaded,
} from '@totalrpg/shared';

export const compendiumRouter = Router();

compendiumRouter.use(authMiddleware as any);

let ordemSeedPromise: Promise<void> | null = null;
let ordemSyncedOnce = false;

export function resetOrdemCompendiumSync(): void {
  ordemSyncedOnce = false;
  ordemSeedPromise = null;
}

async function ensureOrdemCompendiumSynchronized(): Promise<void> {
  if (ordemSyncedOnce) return;
  if (ordemSeedPromise) return ordemSeedPromise;
  ordemSeedPromise = (async () => {
    try {
      const hasPack = isContentPackLoaded();
      // Poderes reclassificados como gerais (SaH): renomeia a entrada antiga em vez de duplicar
      for (const [oldName, newName] of Object.entries(ORDEM_RENAMED_POWERS)) {
        const hasNew = await prisma.compendiumEntry.findFirst({
          where: { system: 'ordem-paranormal', name: newName },
          select: { id: true },
        });
        if (!hasNew) {
          await prisma.compendiumEntry.updateMany({
            where: { system: 'ordem-paranormal', name: oldName },
            data: { name: newName },
          });
        }
      }
      const existingOrdemEntries = await prisma.compendiumEntry.findMany({
        where: { system: 'ordem-paranormal' },
        select: { id: true, name: true },
      });
      const existingByName = new Map(
        existingOrdemEntries.map((e) => [e.name.toLowerCase().trim(), e.id])
      );

      for (const item of ORDEM_COMPENDIUM_ENTRIES) {
        const key = item.name.toLowerCase().trim();
        const existingId = existingByName.get(key);
        if (!existingId) {
          await prisma.compendiumEntry.create({
            data: {
              system: item.system,
              category: item.category,
              name: item.name,
              description: item.description,
              cost: item.cost,
              modifiers: (item.modifiers || []) as unknown as Prisma.InputJsonValue,
              metadata: (item.metadata || {}) as unknown as Prisma.InputJsonValue,
            },
          });
        } else if (
          item.category === 'spell' ||
          item.category === 'power' ||
          item.category === 'paranormal_power'
        ) {
          await prisma.compendiumEntry.update({
            where: { id: existingId },
            data: {
              category: item.category,
              ...(hasPack ? { description: item.description } : {}),
              cost: item.cost,
              modifiers: (item.modifiers || []) as unknown as Prisma.InputJsonValue,
              metadata: (item.metadata || {}) as unknown as Prisma.InputJsonValue,
            },
          });
        } else if (item.category === 'origin') {
          await prisma.compendiumEntry.update({
            where: { id: existingId },
            data: {
              ...(hasPack ? { description: item.description } : {}),
              cost: item.cost,
              modifiers: (item.modifiers || []) as unknown as Prisma.InputJsonValue,
              metadata: (item.metadata || {}) as unknown as Prisma.InputJsonValue,
            },
          });
        } else if (hasPack && (item.category === 'condition' || item.category === 'item')) {
          // Textos completos do Content Pack também para condições e itens já gravados no banco
          await prisma.compendiumEntry.update({
            where: { id: existingId },
            data: { description: item.description },
          });
        }
      }

      // Sincroniza metadados oficiais (isParanormal, itemSubtype, isWeapon, categoryLevel) em itens já existentes no banco
      const officialItems = ORDEM_COMPENDIUM_ENTRIES.filter((e) => e.category === 'item');
      for (const item of officialItems) {
        if (
          item.metadata &&
          (item.metadata.isParanormal !== undefined ||
            item.metadata.itemSubtype !== undefined ||
            item.metadata.isWeapon !== undefined)
        ) {
          await prisma.compendiumEntry.updateMany({
            where: {
              system: 'ordem-paranormal',
              category: 'item',
              name: item.name,
            },
            data: {
              ...(hasPack ? { description: item.description } : {}),
              cost: item.cost,
              modifiers: (item.modifiers || []) as unknown as Prisma.InputJsonValue,
              metadata: (item.metadata || {}) as unknown as Prisma.InputJsonValue,
            },
          });
        }
      }

      // Remove entradas legadas duplicadas/incorretas (Ataque Especial como poder avulso e Resistir a <Elemento> genérico)
      await prisma.compendiumEntry.deleteMany({
        where: {
          system: 'ordem-paranormal',
          name: {
            in: [
              'Ataque Especial (Combatente)',
              'Resistir a <Elemento> (Poder Paranormal)',
            ],
          },
        },
      });

      const existingSkillCount = await prisma.systemSkill.count({
        where: { system: 'ordem-paranormal' },
      });
      if (existingSkillCount < ORDEM_SKILLS_METADATA.length) {
        for (const sk of ORDEM_SKILLS_METADATA) {
          await prisma.systemSkill.upsert({
            where: {
              system_skillKey: {
                system: 'ordem-paranormal',
                skillKey: sk.id,
              },
            },
            update: {
              name: sk.name,
              defaultAttribute: sk.attribute,
              trainedOnly: sk.trainedOnly,
              armorPenalty: sk.armorPenalty,
            },
            create: {
              system: 'ordem-paranormal',
              skillKey: sk.id,
              name: sk.name,
              defaultAttribute: sk.attribute,
              trainedOnly: sk.trainedOnly,
              armorPenalty: sk.armorPenalty,
            },
          });
        }
      }
      ordemSyncedOnce = true;
    } catch (err) {
      console.error('Erro ao sincronizar compêndio de Ordem Paranormal:', err);
    } finally {
      ordemSeedPromise = null;
    }
  })();
  return ordemSeedPromise;
}

// Listar entradas do compêndio e perícias de um sistema
compendiumRouter.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    const system = typeof req.query.system === 'string' ? req.query.system : undefined;

    if (!system || system === 'ordem-paranormal') {
      await ensureOrdemCompendiumSynchronized();
    }

    // Corrige automaticamente o Sangue de Ferro caso tenha sido criado com o valor antigo (+10 fixo)
    await prisma.compendiumEntry.updateMany({
      where: { name: 'Sangue de Ferro (Sangue)' },
      data: {
        modifiers: [
          { id: 'm2', targetType: 'vital_max', targetKey: 'pv', value: 2, scaleWithLevel: true },
        ] as unknown as Prisma.InputJsonValue,
      },
    });

    const [entries, skills, currentUser] = await Promise.all([
      prisma.compendiumEntry.findMany({
        where: system ? { system } : undefined,
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
      }),
      prisma.systemSkill.findMany({
        where: system ? { system } : undefined,
        orderBy: { name: 'asc' },
      }),
      prisma.user.findUnique({
        where: { id: req.userId },
        select: { isAdmin: true },
      }),
    ]);

    return res.json({ entries, skills, isAdmin: Boolean(currentUser?.isAdmin) });
  } catch (error) {
    console.error('Erro ao buscar compêndio:', error);
    return res.status(500).json({ error: 'Erro ao carregar compêndio do sistema.' });
  }
});

// Criar nova entrada no Compêndio (Apenas Admin)
compendiumRouter.post('/entry', async (req: AuthenticatedRequest, res) => {
  try {
    const currentUser = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!currentUser?.isAdmin) {
      return res.status(403).json({ error: 'Apenas administradores podem gerenciar o Compêndio.' });
    }

    const { system, category, name, description, cost, modifiers, metadata } = req.body;

    if (!system || !category || !name) {
      return res.status(400).json({ error: 'Sistema, categoria e nome são obrigatórios.' });
    }

    const entry = await prisma.compendiumEntry.create({
      data: {
        system,
        category,
        name,
        description: description || '',
        cost: Number(cost) || 0,
        modifiers: (modifiers || []) as unknown as Prisma.InputJsonValue,
        metadata: (metadata || {}) as unknown as Prisma.InputJsonValue,
      },
    });

    return res.status(201).json(entry);
  } catch (error) {
    console.error('Erro ao criar entrada no compêndio:', error);
    return res.status(500).json({ error: 'Erro ao salvar item no compêndio.' });
  }
});

// Atualizar entrada do Compêndio (Apenas Admin) — usado pelo Bestiário editável
compendiumRouter.put('/entry/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const currentUser = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!currentUser?.isAdmin) {
      return res.status(403).json({ error: 'Apenas administradores podem gerenciar o Compêndio.' });
    }
    const { id } = req.params;
    if (!id || typeof id !== 'string') {
      return res.status(400).json({ error: 'ID inválido.' });
    }
    const { name, description, cost, modifiers, metadata } = req.body;
    const entry = await prisma.compendiumEntry.update({
      where: { id },
      data: {
        ...(typeof name === 'string' && name.trim() ? { name: name.trim() } : {}),
        ...(typeof description === 'string' ? { description } : {}),
        ...(cost !== undefined ? { cost: Number(cost) || 0 } : {}),
        ...(modifiers !== undefined ? { modifiers: modifiers as unknown as Prisma.InputJsonValue } : {}),
        ...(metadata !== undefined ? { metadata: metadata as unknown as Prisma.InputJsonValue } : {}),
      },
    });
    return res.json(entry);
  } catch (error) {
    console.error('Erro ao atualizar entrada do compêndio:', error);
    return res.status(500).json({ error: 'Erro ao atualizar item do compêndio.' });
  }
});

// Excluir entrada do Compêndio (Apenas Admin)
compendiumRouter.delete('/entry/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const currentUser = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!currentUser?.isAdmin) {
      return res.status(403).json({ error: 'Apenas administradores podem excluir itens do Compêndio.' });
    }

    const { id } = req.params;
    if (!id || typeof id !== 'string') {
      return res.status(400).json({ error: 'ID inválido.' });
    }

    await prisma.compendiumEntry.delete({ where: { id } });
    return res.json({ message: 'Entrada removida com sucesso.' });
  } catch (error) {
    console.error('Erro ao remover entrada:', error);
    return res.status(500).json({ error: 'Erro ao remover entrada do compêndio.' });
  }
});

// Definir ou remover a imagem PADRÃO de uma criatura do Bestiário (vale para todas as mesas; apenas Admin).
// Cada mestre troca a imagem só da própria mesa em PUT /campaigns/:campaignId/bestiary-images/:templateId.
compendiumRouter.put('/bestiary/:templateId/image', async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ error: 'Não autenticado.' });
    }
    const currentUser = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { isAdmin: true },
    });
    if (!currentUser?.isAdmin) {
      return res.status(403).json({
        error: 'Apenas administradores podem alterar a imagem padrão do Bestiário.',
      });
    }

    const templateId = String(req.params.templateId || '').trim();
    if (!templateId) {
      return res.status(400).json({ error: 'ID da criatura inválido.' });
    }

    const rawUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    if (rawUrl && !isAcceptableImageUrl(rawUrl)) {
      return res.status(400).json({ error: 'Endereço de imagem inválido.' });
    }
    const cleanUrl = rawUrl || undefined;
    const creatureName =
      typeof req.body?.creatureName === 'string' && req.body.creatureName.trim()
        ? req.body.creatureName.trim()
        : templateId;

    // Caso 1: criatura customizada criada no Compêndio (id 'cmp-<entryId>')
    if (templateId.startsWith('cmp-')) {
      const customEntryId = templateId.slice(4);
      const existingCustom = await prisma.compendiumEntry.findUnique({ where: { id: customEntryId } });
      if (!existingCustom) {
        return res.status(404).json({ error: 'Criatura customizada não encontrada.' });
      }
      const prevMeta =
        existingCustom.metadata && typeof existingCustom.metadata === 'object'
          ? (existingCustom.metadata as Record<string, any>)
          : {};
      const nextMeta: Record<string, any> = {
        ...prevMeta,
        imageUrl: cleanUrl,
        ...(prevMeta.creature && typeof prevMeta.creature === 'object'
          ? { creature: { ...prevMeta.creature, imageUrl: cleanUrl } }
          : {}),
      };
      if (!cleanUrl) {
        delete nextMeta.imageUrl;
        if (nextMeta.creature) delete nextMeta.creature.imageUrl;
      }
      const updated = await prisma.compendiumEntry.update({
        where: { id: customEntryId },
        data: { metadata: nextMeta as unknown as Prisma.InputJsonValue },
      });
      return res.json({ ok: true, templateId, imageUrl: cleanUrl || null, entry: updated });
    }

    // Caso 2: criatura oficial (Livro Base ou Sobrevivendo ao Horror)
    const creatureEntries = await prisma.compendiumEntry.findMany({
      where: { system: 'ordem-paranormal', category: 'creature' },
    });
    const matched = creatureEntries.find((entry) => {
      const meta =
        entry.metadata && typeof entry.metadata === 'object'
          ? (entry.metadata as Record<string, any>)
          : null;
      return meta?.baseTemplateId === templateId;
    });

    if (matched) {
      const prevMeta = (matched.metadata as Record<string, any>) || {};
      const hasFullOverride = Boolean(prevMeta.creature && typeof prevMeta.creature === 'object');
      const isHidden = Boolean(prevMeta.hidden);

      if (!cleanUrl && !hasFullOverride && !isHidden) {
        await prisma.compendiumEntry.delete({ where: { id: matched.id } });
        return res.json({ ok: true, templateId, imageUrl: null, entry: null });
      }

      const nextMeta: Record<string, any> = {
        ...prevMeta,
        baseTemplateId: templateId,
        imageUrl: cleanUrl,
        ...(hasFullOverride ? { creature: { ...prevMeta.creature, imageUrl: cleanUrl } } : {}),
      };
      if (!cleanUrl) {
        delete nextMeta.imageUrl;
        if (nextMeta.creature) delete nextMeta.creature.imageUrl;
      }

      const updated = await prisma.compendiumEntry.update({
        where: { id: matched.id },
        data: { metadata: nextMeta as unknown as Prisma.InputJsonValue },
      });
      return res.json({ ok: true, templateId, imageUrl: cleanUrl || null, entry: updated });
    }

    if (!cleanUrl) {
      return res.json({ ok: true, templateId, imageUrl: null, entry: null });
    }

    const created = await prisma.compendiumEntry.create({
      data: {
        system: 'ordem-paranormal',
        category: 'creature',
        name: creatureName,
        description: '',
        cost: 0,
        modifiers: [] as unknown as Prisma.InputJsonValue,
        metadata: {
          baseTemplateId: templateId,
          imageUrl: cleanUrl,
        } as unknown as Prisma.InputJsonValue,
      },
    });
    return res.json({ ok: true, templateId, imageUrl: cleanUrl, entry: created });
  } catch (error) {
    console.error('Erro ao salvar imagem da criatura do bestiário:', error);
    return res.status(500).json({ error: 'Erro ao salvar imagem da criatura.' });
  }
});

// Criar ou atualizar perícia customizada de um sistema (Apenas Admin)
compendiumRouter.post('/skill', async (req: AuthenticatedRequest, res) => {
  try {
    const currentUser = await prisma.user.findUnique({ where: { id: req.userId } });
    if (!currentUser?.isAdmin) {
      return res.status(403).json({ error: 'Apenas administradores podem gerenciar perícias.' });
    }

    const { system, skillKey, name, defaultAttribute, trainedOnly, armorPenalty } = req.body;

    if (!system || !skillKey || !name || !defaultAttribute) {
      return res.status(400).json({ error: 'Preencha todos os campos da perícia.' });
    }

    const cleanKey = String(skillKey).toLowerCase().trim().replace(/\s+/g, '_');

    const skill = await prisma.systemSkill.upsert({
      where: {
        system_skillKey: {
          system,
          skillKey: cleanKey,
        },
      },
      update: {
        name,
        defaultAttribute,
        trainedOnly: Boolean(trainedOnly),
        armorPenalty: Boolean(armorPenalty),
      },
      create: {
        system,
        skillKey: cleanKey,
        name,
        defaultAttribute,
        trainedOnly: Boolean(trainedOnly),
        armorPenalty: Boolean(armorPenalty),
      },
    });

    return res.status(201).json(skill);
  } catch (error) {
    console.error('Erro ao salvar perícia do sistema:', error);
    return res.status(500).json({ error: 'Erro ao salvar perícia.' });
  }
});

// Rota de Inicialização Rápida: Em dev permite ativar o primeiro Admin; em produção exige isAdmin
compendiumRouter.post('/seed', async (req: AuthenticatedRequest, res) => {
  try {
    const caller = req.userId
      ? await prisma.user.findUnique({
          where: { id: req.userId },
          select: { isAdmin: true },
        })
      : null;

    if (IS_PRODUCTION && !caller?.isAdmin) {
      return res.status(403).json({
        error: 'Apenas administradores podem sincronizar ou popular o Compêndio em produção.',
      });
    }

    if (!IS_PRODUCTION && req.userId && !caller?.isAdmin) {
      await prisma.user.update({
        where: { id: req.userId },
        data: { isAdmin: true },
      });
    }

    await ensureOrdemCompendiumSynchronized();

    const existingT20Count = await prisma.compendiumEntry.count({
      where: { system: 'tormenta20' },
    });
    if (existingT20Count > 0) {
      return res.json({ message: 'Sua conta agora é Admin e todo o Compêndio Oficial de Ordem Paranormal v1.3 + Tormenta 20 está sincronizado!' });
    }

    const initialEntries = [
      {
        system: 'ordem-paranormal',
        category: 'power',
        name: 'Ataque Especial (Combatente)',
        description: 'Quando faz um ataque, você pode gastar 2 PE para receber +5 no teste de ataque ou na rolagem de dano.',
        cost: 2,
        modifiers: [{ id: 'm1', targetType: 'attack_bonus', targetKey: 'all', value: 5 }],
        metadata: { requirements: 'NEX 5%, Combatente' },
      },
      {
        system: 'ordem-paranormal',
        category: 'power',
        name: 'Sangue de Ferro (Sangue)',
        description: 'O sangue paranormal corre em suas veias. Você recebe +2 Pontos de Vida máximos por grau de exposição (NEX).',
        cost: 0,
        modifiers: [
          { id: 'm2', targetType: 'vital_max', targetKey: 'pv', value: 2, scaleWithLevel: true },
        ],
        metadata: { element: 'Sangue', requirements: 'Poder Paranormal' },
      },
      {
        system: 'ordem-paranormal',
        category: 'spell',
        name: 'Decadência (1º Círculo - Morte)',
        description: 'Espirais de trevas envolvem sua mão e apodrecem o alvo, causando 2d8+2 de dano de Morte.',
        cost: 1,
        modifiers: [],
        metadata: { circle: 1, element: 'Morte', execution: 'Padrão', range: 'Toque', damageFormula: '2d8+2' },
      },
      {
        system: 'ordem-paranormal',
        category: 'item',
        name: 'Katana',
        description: 'Espada longa oriental curva. Arma tática corpo a corpo.',
        cost: 0,
        modifiers: [],
        metadata: { damageFormula: '1d10', critRange: '19/x2', slots: 2 },
      },
      {
        system: 'ordem-paranormal',
        category: 'item',
        name: 'Proteção Leve (Colete Kevlar)',
        description: 'Colete balístico que fornece +5 na Defesa.',
        cost: 0,
        modifiers: [{ id: 'm3', targetType: 'defense', targetKey: 'defense', value: 5 }],
        metadata: { slots: 2 },
      },
      {
        system: 'ordem-paranormal',
        category: 'condition',
        name: 'Abalado',
        description: 'O personagem sofre -1d20 em todos os testes de perícia. Se ficar abalado novamente, fica Apavorado.',
        cost: 0,
        modifiers: [{ id: 'm4', targetType: 'skill_dice', targetKey: 'all', value: -1 }],
        metadata: {},
      },
      {
        system: 'tormenta20',
        category: 'power',
        name: 'Vitalidade',
        description: 'Você possui mais vigor físico. Recebe +1 PV por nível e +2 em Fortitude.',
        cost: 0,
        modifiers: [
          { id: 't1', targetType: 'vital_max', targetKey: 'pv', value: 1, scaleWithLevel: true },
          { id: 't2', targetType: 'skill_bonus', targetKey: 'fortitude', value: 2 },
        ],
        metadata: { requirements: 'CON 1' },
      },
      {
        system: 'tormenta20',
        category: 'power',
        name: 'Estilo de Uma Arma',
        description: 'Se estiver usando uma arma corpo a corpo em uma mão e nada na outra, você recebe +2 na Defesa e +2 nos testes de ataque.',
        cost: 0,
        modifiers: [
          { id: 't3', targetType: 'defense', targetKey: 'defense', value: 2 },
          { id: 't4', targetType: 'attack_bonus', targetKey: 'all', value: 2 },
        ],
        metadata: { requirements: 'Treinado em Luta' },
      },
      {
        system: 'tormenta20',
        category: 'spell',
        name: 'Bola de Fogo (2º Círculo - Evocação)',
        description: 'Cria uma poderosa explosão que causa 6d6 pontos de dano de fogo em todas as criaturas na área.',
        cost: 3,
        modifiers: [],
        metadata: { circle: 2, element: 'Arcana / Evocação', execution: 'Padrão', range: 'Médio', damageFormula: '6d6' },
      },
      {
        system: 'tormenta20',
        category: 'item',
        name: 'Espada Bastarda',
        description: 'Arma exótica versátil e pesada.',
        cost: 0,
        modifiers: [],
        metadata: { damageFormula: '1d10', critRange: '19/x2', slots: 1 },
      },
      {
        system: 'tormenta20',
        category: 'condition',
        name: 'Frustrado / Abalado',
        description: 'O personagem sofre -2 em todos os testes de perícia.',
        cost: 0,
        modifiers: [{ id: 't5', targetType: 'skill_bonus', targetKey: 'all', value: -2 }],
        metadata: {},
      },
    ];

    for (const item of initialEntries) {
      await prisma.compendiumEntry.create({
        data: {
          system: item.system,
          category: item.category,
          name: item.name,
          description: item.description,
          cost: item.cost,
          modifiers: item.modifiers as unknown as Prisma.InputJsonValue,
          metadata: item.metadata as unknown as Prisma.InputJsonValue,
        },
      });
    }

    return res.json({ message: 'Conta promovida a Admin e Compêndio populado com sucesso!' });
  } catch (error) {
    console.error('Erro no seed do compêndio:', error);
    return res.status(500).json({ error: 'Erro ao inicializar Compêndio.' });
  }
});