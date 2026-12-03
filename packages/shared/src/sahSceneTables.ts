// Tabelas Mecânicas de Cenas de Horror — Sobrevivendo ao Horror v1.3 (Cap. 2, p. 82–93)
// Arquitetura BYOC: metadados mecânicos, modificadores e resumos neutros no repositório; textos completos via pack local.
import type {
  ActiveCondition,
  HorrorSceneState,
  OrdemAttributes,
  RuleModifier,
  SceneEffect,
} from './index';

export type SceneTableTargetMode = 'single' | 'group';
export type SceneTableEffectDuration = 'scene' | 'round' | 'manual';

export interface SceneTableApplyPreset {
  id: string;
  buttonLabel: string;
  effectName: string;
  summary: string;
  targetMode: SceneTableTargetMode;
  duration: SceneTableEffectDuration;
  modifiers?: RuleModifier[];
  /** Nome da condição oficial do Compêndio de Ordem (ex.: 'Abalado', 'Apavorado', 'Atordoado') */
  conditionName?: string;
  /** Quando preenchido, exige escolher/sortear 1 dos 5 atributos (ex.: evento 10 Ferimento da Investigação) */
  requiresAttributeChoice?: boolean;
  attributeSkillBonusPenalty?: number;
  /**
   * Com duration 'round': quantas rodadas o efeito dura (padrão 1). '1d4' é rolado ao aplicar.
   * O botão "Próxima rodada" do Diretor desconta e remove o efeito ao chegar a 0.
   */
  rounds?: number | '1d4';
  /** Condição aplicada quando o efeito de rodadas termina (ex.: Paralisia → Abalado) */
  thenConditionName?: string;
  /** Condição que continua depois do "Encerrar cena" (ex.: Inconsciente, Enlouquecendo) */
  keepsAfterScene?: boolean;
  /** Choque Sistêmico: leva os PV a 0 e aplica a regra normal de morrendo */
  setsHpToZero?: boolean;
  /** Encorajamento: recupera 1 SAN para cada 5% de NEX */
  recoversSanPer5Nex?: boolean;
  /** Trauma: rola 1d6; em 1–5 perde 1 ponto permanente (1 AGI, 2 FOR, 3 INT, 4 PRE, 5 VIG) */
  traumaAttributeRoll?: boolean;
}

export interface SahSceneTableEntry {
  id: string;
  tableId: 'investigation' | 'fear' | 'chase' | 'stealth';
  rollLabel: string;
  minRoll: number;
  maxRoll: number;
  title: string;
  checkLabel?: string;
  /** Resumo mecânico neutro; hidratado em runtime por pack.sceneTables[id] */
  description: string;
  /** Efeitos estatísticos/condições aplicáveis diretamente na ficha do(s) jogador(es) */
  effects?: SceneTableApplyPreset[];
  /** Ajuste opcional direto no marcador de Visibilidade (Tabela 2.4) */
  visibilityDelta?: {
    amount: number;
    target: 'single' | 'group';
  };
}

const ORDEM_SKILLS_BY_ATTRIBUTE: Record<keyof OrdemAttributes, string[]> = {
  agi: ['acrobacia', 'crime', 'furtividade', 'iniciativa', 'pilotagem', 'pontaria', 'reflexos'],
  for: ['atletismo', 'luta'],
  int: [
    'atualidades',
    'ciências',
    'ciencias',
    'investigação',
    'investigacao',
    'medicina',
    'ocultismo',
    'profissão',
    'profissao',
    'sobrevivência',
    'sobrevivencia',
    'tática',
    'tatica',
    'tecnologia',
  ],
  pre: [
    'adestramento',
    'artes',
    'diplomacia',
    'enganação',
    'enganacao',
    'intimidação',
    'intimidacao',
    'intuição',
    'intuicao',
    'percepção',
    'percepcao',
    'religião',
    'religiao',
    'vontade',
  ],
  vig: ['fortitude'],
};

export function buildOrdemAttributeSkillBonusModifiers(
  attrKey: keyof OrdemAttributes,
  bonusValue: number,
  idPrefix = 'sah-scene-attr'
): RuleModifier[] {
  const skills = ORDEM_SKILLS_BY_ATTRIBUTE[attrKey] || [];
  const mods: RuleModifier[] = skills.map((sk, idx) => ({
    id: `${idPrefix}-${attrKey}-${idx}`,
    targetType: 'skill_bonus',
    targetKey: sk,
    value: bonusValue,
  }));
  if (attrKey === 'for' || attrKey === 'agi') {
    // Cobertura também em ataques vinculados a Luta/Pontaria via perícia acima
  }
  return mods;
}

export const DEFAULT_HORROR_SCENE_STATE: HorrorSceneState = {
  activeMode: 'none',
  showOnMonitor: true,
  linkVignetteToTension: false,
  investigation: {
    label: 'Investigação com Urgência',
    roundsRemaining: 4,
    roundsTotal: 4,
  },
  chase: {
    label: 'Perseguição',
    role: 'prey',
    trackingMode: 'individual',
    targetSuccesses: 3,
    maxFailures: 3,
    groupScore: { successes: 0, failures: 0 },
    perCharacter: {},
  },
  stealth: {
    label: 'Furtividade',
    trackingMode: 'individual',
    groupThreshold: 5,
    targetAdvances: 0,
    groupScore: { visibility: 0, advances: 0 },
    perCharacter: {},
  },
};

/**
 * Calcula a intensidade sugerida da vinheta (0–95) quando o Mestre opta manualmente
 * por vincular a vinheta de tensão às falhas/visibilidade/urgência da cena ativa.
 */
export function computeHorrorTensionVignetteIntensity(
  scene?: HorrorSceneState | null
): number | null {
  if (!scene || !scene.showOnMonitor || !scene.linkVignetteToTension || scene.activeMode === 'none') {
    return null;
  }

  if (scene.activeMode === 'investigation') {
    const total = Math.max(1, scene.investigation.roundsTotal || 1);
    const rem = Math.max(0, scene.investigation.roundsRemaining || 0);
    const elapsedRatio = Math.max(0, Math.min(1, 1 - rem / total));
    return Math.round(20 + elapsedRatio * 70);
  }

  if (scene.activeMode === 'chase') {
    const maxFail = Math.max(1, scene.chase.maxFailures || 3);
    const worstFailures =
      scene.chase.trackingMode === 'group'
        ? scene.chase.groupScore.failures
        : Math.max(
            0,
            ...Object.values(scene.chase.perCharacter || {}).map((s) => s.failures || 0)
          );
    const ratio = Math.max(0, Math.min(1, worstFailures / maxFail));
    return Math.round(15 + ratio * 80);
  }

  if (scene.activeMode === 'stealth') {
    if (scene.stealth.trackingMode === 'group') {
      const thresh = Math.max(1, scene.stealth.groupThreshold || 5);
      const totalVis =
        Object.keys(scene.stealth.perCharacter || {}).length > 0
          ? Object.values(scene.stealth.perCharacter).reduce((acc, s) => acc + (s.visibility || 0), 0)
          : scene.stealth.groupScore.visibility;
      const ratio = Math.max(0, Math.min(1, totalVis / thresh));
      return Math.round(15 + ratio * 80);
    }
    const maxVis = Math.max(
      0,
      ...Object.values(scene.stealth.perCharacter || {}).map((s) => s.visibility || 0)
    );
    const ratio = Math.max(0, Math.min(1, maxVis / 3));
    return Math.round(15 + ratio * 80);
  }

  return null;
}

/* ----------------------------------------------------------------------------
   1. Eventos de Investigação (2d6 — SaH p. 82–83)
   ---------------------------------------------------------------------------- */
export const SAH_INVESTIGATION_EVENTS: SahSceneTableEntry[] = [
  {
    id: 'sah-tbl-inv-2',
    tableId: 'investigation',
    rollLabel: '2',
    minRoll: 2,
    maxRoll: 2,
    title: 'Indício Traumático',
    checkLabel: 'Presença DT 15',
    description:
      'Todos os personagens fazem um teste de Presença (DT 15); quem falhar perde 1 ação no próximo interlúdio.',
  },
  {
    id: 'sah-tbl-inv-3',
    tableId: 'investigation',
    rollLabel: '3',
    minRoll: 3,
    maxRoll: 3,
    title: 'Atenção Inesperada',
    description:
      'Um personagem deve gastar sua ação nesta rodada para conter a interrupção, caso contrário as rodadas disponíveis diminuem em 1.',
  },
  {
    id: 'sah-tbl-inv-4',
    tableId: 'investigation',
    rollLabel: '4',
    minRoll: 4,
    maxRoll: 4,
    title: 'Lembrança Opressiva',
    description:
      'Até o fim da cena, cada personagem que falhar em um teste de ação de investigação perde 1 PE.',
  },
  {
    id: 'sah-tbl-inv-5',
    tableId: 'investigation',
    rollLabel: '5',
    minRoll: 5,
    maxRoll: 5,
    title: 'Momento de Tensão',
    checkLabel: 'Vontade DT 15',
    description:
      'Cada personagem sofre 1d4 pontos de dano mental por medo (Vontade DT 15 evita).',
  },
  {
    id: 'sah-tbl-inv-6-8',
    tableId: 'investigation',
    rollLabel: '6–8',
    minRoll: 6,
    maxRoll: 8,
    title: 'Sem Evento',
    description: 'Nenhum incidente adicional ocorre nesta rodada.',
  },
  {
    id: 'sah-tbl-inv-9',
    tableId: 'investigation',
    rollLabel: '9',
    minRoll: 9,
    maxRoll: 9,
    title: 'Distração',
    description:
      'Um personagem sorteado aleatoriamente sofre -1d20 em testes nesta rodada.',
    effects: [
      {
        id: 'eff-inv-distracao',
        buttonLabel: 'Aplicar -1d20 (Alvo)',
        effectName: 'Distração (Investigação)',
        summary: '-1d20 em todos os testes nesta rodada.',
        targetMode: 'single',
        duration: 'round',
        rounds: 1,
        modifiers: [
          {
            id: 'mod-inv-distracao',
            targetType: 'skill_dice',
            targetKey: 'all',
            value: -1,
          },
        ],
      },
    ],
  },
  {
    id: 'sah-tbl-inv-10',
    tableId: 'investigation',
    rollLabel: '10',
    minRoll: 10,
    maxRoll: 10,
    title: 'Ferimento',
    checkLabel: '1d10 Atributo • Cura: Medicina DT 20 ou Dormir',
    description:
      'Um personagem sorteado sofre -2 em testes baseados em um atributo (1–2 AGI, 3–4 FOR, 5–6 INT, 7–8 PRE, 9–10 VIG) até receber Medicina DT 20 ou dormir.',
    effects: [
      {
        id: 'eff-inv-ferimento',
        buttonLabel: 'Aplicar -2 no Atributo',
        effectName: 'Ferimento na Investigação',
        summary: '-2 em testes baseados no atributo afetado (cura com Medicina DT 20 ou Dormir).',
        targetMode: 'single',
        duration: 'manual',
        requiresAttributeChoice: true,
        attributeSkillBonusPenalty: -2,
      },
    ],
  },
  {
    id: 'sah-tbl-inv-11',
    tableId: 'investigation',
    rollLabel: '11',
    minRoll: 11,
    maxRoll: 11,
    title: 'Complicação',
    checkLabel: 'Perícia DT 20 p/ resolver',
    description:
      'Todos os personagens sofrem -1d20 em testes até alguém gastar uma ação de investigação e passar em teste apropriado (DT 20).',
    effects: [
      {
        id: 'eff-inv-complicacao',
        buttonLabel: 'Aplicar -1d20 (Grupo)',
        effectName: 'Complicação na Investigação',
        summary: '-1d20 em todos os testes até a complicação ser solucionada (DT 20).',
        targetMode: 'group',
        duration: 'scene',
        modifiers: [
          {
            id: 'mod-inv-complicacao',
            targetType: 'skill_dice',
            targetKey: 'all',
            value: -1,
          },
        ],
      },
    ],
  },
  {
    id: 'sah-tbl-inv-12',
    tableId: 'investigation',
    rollLabel: '12',
    minRoll: 12,
    maxRoll: 12,
    title: 'Auxílio Inesperado',
    description:
      'Todos os personagens recebem +2 em testes de investigação nesta rodada.',
    effects: [
      {
        id: 'eff-inv-auxilio',
        buttonLabel: 'Aplicar +2 (Grupo)',
        effectName: 'Auxílio Inesperado',
        summary: '+2 em todos os testes de investigação nesta rodada.',
        targetMode: 'group',
        duration: 'round',
        rounds: 1,
        modifiers: [
          {
            id: 'mod-inv-auxilio',
            targetType: 'skill_bonus',
            targetKey: 'all',
            value: 2,
          },
        ],
      },
    ],
  },
];

/* ----------------------------------------------------------------------------
   2. Tabela 2.2: Efeitos de Medo (2d10 — SaH p. 88–89)
   ---------------------------------------------------------------------------- */
export const SAH_FEAR_EFFECTS_TABLE: SahSceneTableEntry[] = [
  {
    id: 'sah-tbl-fear-2',
    tableId: 'fear',
    rollLabel: '2',
    minRoll: 2,
    maxRoll: 2,
    title: 'Encorajamento',
    description:
      'Recupera 1 SAN por 5% de NEX e recebe +1d20 em um teste à escolha até o fim da cena.',
    effects: [
      {
        id: 'eff-fear-encorajamento',
        buttonLabel: 'Aplicar Encorajamento',
        effectName: 'Encorajamento (Medo)',
        summary:
          'Recupera 1 SAN por 5% de NEX. Guarda +1d20 para UM teste à escolha até o fim da cena (some ao usar).',
        targetMode: 'single',
        duration: 'scene',
        recoversSanPer5Nex: true,
      },
    ],
  },
  {
    id: 'sah-tbl-fear-3',
    tableId: 'fear',
    rollLabel: '3',
    minRoll: 3,
    maxRoll: 3,
    title: 'Surto de Adrenalina',
    checkLabel: 'Vontade DT 20 p/ não agredir',
    description:
      'Recebe +5 em ataque e dano até o fim da cena, mas exige Vontade DT 20 para realizar ações diferentes de agredir.',
    effects: [
      {
        id: 'eff-fear-adrenalina',
        buttonLabel: 'Aplicar +5 Ataque/Dano',
        effectName: 'Surto de Adrenalina (Medo)',
        summary: '+5 em ataque e dano até o fim da cena (Vontade DT 20 p/ ações não agressivas).',
        targetMode: 'single',
        duration: 'scene',
        modifiers: [
          { id: 'mod-fear-adr-atk', targetType: 'attack_bonus', targetKey: 'all', value: 5 },
          { id: 'mod-fear-adr-dmg', targetType: 'damage_bonus', targetKey: 'all', value: 5 },
        ],
      },
    ],
  },
  {
    id: 'sah-tbl-fear-4',
    tableId: 'fear',
    rollLabel: '4',
    minRoll: 4,
    maxRoll: 4,
    title: 'Hesitação',
    description: 'Fica atordoado por 1 rodada.',
    effects: [
      {
        id: 'eff-fear-hesitacao',
        buttonLabel: 'Aplicar Atordoado',
        effectName: 'Atordoado',
        summary: 'Atordoado por 1 rodada.',
        targetMode: 'single',
        duration: 'round',
        rounds: 1,
        conditionName: 'Atordoado',
      },
    ],
  },
  {
    id: 'sah-tbl-fear-5',
    tableId: 'fear',
    rollLabel: '5',
    minRoll: 5,
    maxRoll: 5,
    title: 'Fraqueza',
    description: 'Fica fraco.',
    effects: [
      {
        id: 'eff-fear-fraqueza',
        buttonLabel: 'Aplicar Fraco',
        effectName: 'Fraco',
        summary: 'Condição Fraco.',
        targetMode: 'single',
        duration: 'scene',
        conditionName: 'Fraco',
      },
    ],
  },
  {
    id: 'sah-tbl-fear-6',
    tableId: 'fear',
    rollLabel: '6',
    minRoll: 6,
    maxRoll: 6,
    title: 'Lapso',
    description: 'Memória recente falha; fica frustrado.',
    effects: [
      {
        id: 'eff-fear-lapso',
        buttonLabel: 'Aplicar Frustrado',
        effectName: 'Frustrado',
        summary: 'Condição Frustrado.',
        targetMode: 'single',
        duration: 'scene',
        conditionName: 'Frustrado',
      },
    ],
  },
  {
    id: 'sah-tbl-fear-7',
    tableId: 'fear',
    rollLabel: '7',
    minRoll: 7,
    maxRoll: 7,
    title: 'Ansiedade',
    description:
      'Falha automaticamente no próximo teste que fizer (ou gasta ação padrão em algo inócuo para dissipar).',
  },
  {
    id: 'sah-tbl-fear-8',
    tableId: 'fear',
    rollLabel: '8',
    minRoll: 8,
    maxRoll: 8,
    title: 'Desorientação',
    description: 'Fica desprevenido.',
    effects: [
      {
        id: 'eff-fear-desorientacao',
        buttonLabel: 'Aplicar Desprevenido',
        effectName: 'Desprevenido',
        summary: 'Condição Desprevenido.',
        targetMode: 'single',
        duration: 'scene',
        conditionName: 'Desprevenido',
      },
    ],
  },
  {
    id: 'sah-tbl-fear-9',
    tableId: 'fear',
    rollLabel: '9',
    minRoll: 9,
    maxRoll: 9,
    title: 'Desespero',
    description: 'Falha automaticamente em qualquer teste de Vontade.',
  },
  {
    id: 'sah-tbl-fear-10',
    tableId: 'fear',
    rollLabel: '10',
    minRoll: 10,
    maxRoll: 10,
    title: 'Histeria',
    description: 'Por 1d4 rodadas, sofre -1d20 em todos os testes.',
    effects: [
      {
        id: 'eff-fear-histeria',
        buttonLabel: 'Aplicar -1d20 (Histeria)',
        effectName: 'Histeria (Medo)',
        summary: '-1d20 em todos os testes por 1d4 rodadas.',
        targetMode: 'single',
        duration: 'round',
        rounds: '1d4',
        modifiers: [
          {
            id: 'mod-fear-histeria',
            targetType: 'skill_dice',
            targetKey: 'all',
            value: -1,
          },
        ],
      },
    ],
  },
  {
    id: 'sah-tbl-fear-11',
    tableId: 'fear',
    rollLabel: '11',
    minRoll: 11,
    maxRoll: 11,
    title: 'Abalo',
    description: 'Fica abalado.',
    effects: [
      {
        id: 'eff-fear-abalo',
        buttonLabel: 'Aplicar Abalado',
        effectName: 'Abalado',
        summary: 'Condição Abalado.',
        targetMode: 'single',
        duration: 'scene',
        conditionName: 'Abalado',
      },
    ],
  },
  {
    id: 'sah-tbl-fear-12',
    tableId: 'fear',
    rollLabel: '12',
    minRoll: 12,
    maxRoll: 12,
    title: 'Alucinação',
    description: 'Sempre que faz um teste, se o maior d20 for ímpar, o teste falha automaticamente.',
  },
  {
    id: 'sah-tbl-fear-13',
    tableId: 'fear',
    rollLabel: '13',
    minRoll: 13,
    maxRoll: 13,
    title: 'Susto',
    description: 'Fica apavorado.',
    effects: [
      {
        id: 'eff-fear-susto',
        buttonLabel: 'Aplicar Apavorado',
        effectName: 'Apavorado',
        summary: 'Condição Apavorado.',
        targetMode: 'single',
        duration: 'scene',
        conditionName: 'Apavorado',
      },
    ],
  },
  {
    id: 'sah-tbl-fear-14',
    tableId: 'fear',
    rollLabel: '14',
    minRoll: 14,
    maxRoll: 14,
    title: 'Confusão',
    description: 'Fica confuso.',
    effects: [
      {
        id: 'eff-fear-confusao',
        buttonLabel: 'Aplicar Confuso',
        effectName: 'Confuso',
        summary: 'Condição Confuso.',
        targetMode: 'single',
        duration: 'scene',
        conditionName: 'Confuso',
      },
    ],
  },
  {
    id: 'sah-tbl-fear-15',
    tableId: 'fear',
    rollLabel: '15',
    minRoll: 15,
    maxRoll: 15,
    title: 'Paralisia',
    description: 'Fica paralisado por 1d4 rodadas e depois abalado.',
    effects: [
      {
        id: 'eff-fear-paralisia',
        buttonLabel: 'Aplicar Paralisado',
        effectName: 'Paralisado',
        summary: 'Paralisado por 1d4 rodadas (depois Abalado).',
        targetMode: 'single',
        duration: 'round',
        rounds: '1d4',
        conditionName: 'Paralisado',
        thenConditionName: 'Abalado',
      },
    ],
  },
  {
    id: 'sah-tbl-fear-16',
    tableId: 'fear',
    rollLabel: '16',
    minRoll: 16,
    maxRoll: 16,
    title: 'Pavor',
    description:
      'Gasta todas as ações tentando fugir (50% de falha em concentração); se escapar, fica abalado.',
    effects: [
      {
        id: 'eff-fear-pavor',
        buttonLabel: 'Conseguiu fugir: Abalado',
        effectName: 'Abalado',
        summary: 'Use quando o personagem conseguir fugir da fonte do medo: fica abalado.',
        targetMode: 'single',
        duration: 'scene',
        conditionName: 'Abalado',
      },
    ],
  },
  {
    id: 'sah-tbl-fear-17',
    tableId: 'fear',
    rollLabel: '17',
    minRoll: 17,
    maxRoll: 17,
    title: 'Desmaio',
    description: 'Cai inconsciente.',
    effects: [
      {
        id: 'eff-fear-desmaio',
        buttonLabel: 'Aplicar Inconsciente',
        effectName: 'Inconsciente',
        summary: 'Condição Inconsciente.',
        targetMode: 'single',
        duration: 'manual',
        conditionName: 'Inconsciente',
        keepsAfterScene: true,
      },
    ],
  },
  {
    id: 'sah-tbl-fear-18',
    tableId: 'fear',
    rollLabel: '18',
    minRoll: 18,
    maxRoll: 18,
    title: 'Trauma',
    checkLabel: '1d6 Atributo (1–5 perde 1 permanente)',
    description:
      'Fica paralisado (como 15) e rola 1d6: em 1–5 perde 1 ponto permanente do atributo correspondente.',
    effects: [
      {
        id: 'eff-fear-trauma',
        buttonLabel: 'Aplicar Trauma',
        effectName: 'Paralisado',
        summary:
          'Paralisado por 1d4 rodadas (depois Abalado) e rola 1d6: em 1–5 perde 1 ponto permanente (1 AGI, 2 FOR, 3 INT, 4 PRE, 5 VIG).',
        targetMode: 'single',
        duration: 'round',
        rounds: '1d4',
        conditionName: 'Paralisado',
        thenConditionName: 'Abalado',
        traumaAttributeRoll: true,
      },
    ],
  },
  {
    id: 'sah-tbl-fear-19',
    tableId: 'fear',
    rollLabel: '19',
    minRoll: 19,
    maxRoll: 19,
    title: 'Loucura',
    description: 'Fica enlouquecendo.',
    effects: [
      {
        id: 'eff-fear-loucura',
        buttonLabel: 'Aplicar Enlouquecendo',
        effectName: 'Enlouquecendo',
        summary: 'Condição Enlouquecendo.',
        targetMode: 'single',
        duration: 'manual',
        conditionName: 'Enlouquecendo',
        keepsAfterScene: true,
      },
    ],
  },
  {
    id: 'sah-tbl-fear-20',
    tableId: 'fear',
    rollLabel: '20+',
    minRoll: 20,
    maxRoll: 99,
    title: 'Choque Sistêmico',
    description: 'Cai a 0 PV e fica morrendo.',
    effects: [
      {
        id: 'eff-fear-choque',
        buttonLabel: 'Aplicar 0 PV (Morrendo)',
        effectName: 'Choque Sistêmico',
        summary: 'PV vão a 0 e o personagem fica morrendo (regra normal de 0 PV).',
        targetMode: 'single',
        duration: 'manual',
        setsHpToZero: true,
      },
    ],
  },
];

function buildObstaclePreset(id: string, title: string): SceneTableApplyPreset[] {
  return [
    {
      id: `eff-chase-obs-${id}`,
      buttonLabel: 'Falhou: -2d20 Atletismo',
      effectName: `Obstáculo: ${title}`,
      summary: '-2d20 em Atletismo/Pilotagem nesta rodada da perseguição.',
      targetMode: 'single',
      duration: 'round',
      rounds: 1,
      modifiers: [
        { id: `mod-chase-obs-atl-${id}`, targetType: 'skill_dice', targetKey: 'atletismo', value: -2 },
        { id: `mod-chase-obs-pil-${id}`, targetType: 'skill_dice', targetKey: 'pilotagem', value: -2 },
      ],
    },
  ];
}

function buildShortcutPresets(id: string, title: string): SceneTableApplyPreset[] {
  return [
    {
      id: `eff-chase-short-ok-${id}`,
      buttonLabel: 'Passou: +2d20 Atletismo',
      effectName: `Atalho (${title})`,
      summary: '+2d20 em Atletismo/Pilotagem nesta rodada da perseguição.',
      targetMode: 'single',
      duration: 'round',
      rounds: 1,
      modifiers: [
        { id: `mod-chase-ok-atl-${id}`, targetType: 'skill_dice', targetKey: 'atletismo', value: 2 },
        { id: `mod-chase-ok-pil-${id}`, targetType: 'skill_dice', targetKey: 'pilotagem', value: 2 },
      ],
    },
    {
      id: `eff-chase-short-fail-${id}`,
      buttonLabel: 'Falhou: -2d20 Atletismo',
      effectName: `Atalho Frustrado (${title})`,
      summary: '-2d20 em Atletismo/Pilotagem nesta rodada da perseguição.',
      targetMode: 'single',
      duration: 'round',
      rounds: 1,
      modifiers: [
        { id: `mod-chase-fl-atl-${id}`, targetType: 'skill_dice', targetKey: 'atletismo', value: -2 },
        { id: `mod-chase-fl-pil-${id}`, targetType: 'skill_dice', targetKey: 'pilotagem', value: -2 },
      ],
    },
  ];
}

/* ----------------------------------------------------------------------------
   3. Tabela 2.3: Eventos de Perseguição (1d20 — SaH p. 91)
   ---------------------------------------------------------------------------- */
export const SAH_CHASE_EVENTS_TABLE: SahSceneTableEntry[] = [
  {
    id: 'sah-tbl-chase-1-8',
    tableId: 'chase',
    rollLabel: '1–8',
    minRoll: 1,
    maxRoll: 8,
    title: 'Sem Evento',
    description: 'Nenhum obstáculo ou atalho surge nesta rodada.',
  },
  {
    id: 'sah-tbl-chase-9-10',
    tableId: 'chase',
    rollLabel: '9–10',
    minRoll: 9,
    maxRoll: 10,
    title: 'Obstáculo — Entulhos no Caminho',
    checkLabel: 'Força DT 15',
    description:
      'Todos devem testar Força (DT 15) no início da rodada; quem falhar sofre -2d20 no teste de perseguição da rodada.',
    effects: buildObstaclePreset('9-10', 'Entulhos'),
  },
  {
    id: 'sah-tbl-chase-11-12',
    tableId: 'chase',
    rollLabel: '11–12',
    minRoll: 11,
    maxRoll: 12,
    title: 'Obstáculo — Piso Escorregadio',
    checkLabel: 'Acrobacia DT 20',
    description:
      'Todos devem testar Acrobacia (DT 20) no início da rodada; quem falhar sofre -2d20 no teste de perseguição da rodada.',
    effects: buildObstaclePreset('11-12', 'Piso Escorregadio'),
  },
  {
    id: 'sah-tbl-chase-13-14',
    tableId: 'chase',
    rollLabel: '13–14',
    minRoll: 13,
    maxRoll: 14,
    title: 'Obstáculo — Entulho Rolando',
    checkLabel: 'Reflexos DT 20',
    description:
      'Todos devem testar Reflexos (DT 20) no início da rodada; quem falhar sofre -2d20 no teste de perseguição da rodada.',
    effects: buildObstaclePreset('13-14', 'Entulho Rolando'),
  },
  {
    id: 'sah-tbl-chase-15',
    tableId: 'chase',
    rollLabel: '15',
    minRoll: 15,
    maxRoll: 15,
    title: 'Obstáculo — Multidão no Caminho',
    checkLabel: 'Intimidação DT 20',
    description:
      'Todos devem testar Intimidação (DT 20) no início da rodada; quem falhar sofre -2d20 no teste de perseguição da rodada.',
    effects: buildObstaclePreset('15', 'Multidão'),
  },
  {
    id: 'sah-tbl-chase-16-17',
    tableId: 'chase',
    rollLabel: '16–17',
    minRoll: 16,
    maxRoll: 17,
    title: 'Atalho — Passagem Bloqueada por Peso',
    checkLabel: 'Força DT 15 (opcional)',
    description:
      'Quem tentar e passar em Força (DT 15) recebe +2d20 no teste de perseguição da rodada; se falhar, sofre -2d20.',
    effects: buildShortcutPresets('16-17', 'Passagem Pesada'),
  },
  {
    id: 'sah-tbl-chase-18',
    tableId: 'chase',
    rollLabel: '18',
    minRoll: 18,
    maxRoll: 18,
    title: 'Atalho — Vias Labirínticas',
    checkLabel: 'Percepção DT 20 (opcional)',
    description:
      'Quem tentar e passar em Percepção (DT 20) recebe +2d20 no teste de perseguição da rodada; se falhar, sofre -2d20.',
    effects: buildShortcutPresets('18', 'Vias Labirínticas'),
  },
  {
    id: 'sah-tbl-chase-19',
    tableId: 'chase',
    rollLabel: '19',
    minRoll: 19,
    maxRoll: 19,
    title: 'Atalho — Porta Trancada',
    checkLabel: 'Crime DT 25 (opcional)',
    description:
      'Quem tentar e passar em Crime (DT 25) recebe +2d20 no teste de perseguição da rodada; se falhar, sofre -2d20.',
    effects: buildShortcutPresets('19', 'Porta Trancada'),
  },
  {
    id: 'sah-tbl-chase-20',
    tableId: 'chase',
    rollLabel: '20',
    minRoll: 20,
    maxRoll: 20,
    title: 'Atalho — Caminho Oculto',
    checkLabel: 'Sobrevivência DT 20 (opcional)',
    description:
      'Quem tentar e passar em Sobrevivência (DT 20) recebe +2d20 no teste de perseguição da rodada; se falhar, sofre -2d20.',
    effects: buildShortcutPresets('20', 'Caminho Oculto'),
  },
];

/* ----------------------------------------------------------------------------
   4. Tabela 2.4: Eventos de Furtividade (1d20 — SaH p. 93)
   ---------------------------------------------------------------------------- */
export const SAH_STEALTH_EVENTS_TABLE: SahSceneTableEntry[] = [
  {
    id: 'sah-tbl-stealth-1-2',
    tableId: 'stealth',
    rollLabel: '1–2',
    minRoll: 1,
    maxRoll: 2,
    title: 'Algoz Muito Próximo',
    description:
      'Um personagem sorteado precisa ficar imóvel e em silêncio para não ser descoberto, sofrendo 1d6 de dano mental (ou metade da Presença Perturbadora da ameaça, o que for maior).',
  },
  {
    id: 'sah-tbl-stealth-3-5',
    tableId: 'stealth',
    rollLabel: '3–5',
    minRoll: 3,
    maxRoll: 5,
    title: 'Busca Implacável',
    description: 'A visibilidade de todos os personagens aumenta em +2.',
    visibilityDelta: { amount: 2, target: 'group' },
  },
  {
    id: 'sah-tbl-stealth-6-8',
    tableId: 'stealth',
    rollLabel: '6–8',
    minRoll: 6,
    maxRoll: 8,
    title: 'Avanço Repentino sobre Alvo',
    description: 'A visibilidade de um personagem sorteado aumenta em +2.',
    visibilityDelta: { amount: 2, target: 'single' },
  },
  {
    id: 'sah-tbl-stealth-9-15',
    tableId: 'stealth',
    rollLabel: '9–15',
    minRoll: 9,
    maxRoll: 15,
    title: 'Algoz Vasculha a Área',
    description: 'A visibilidade de todos os personagens aumenta em +1.',
    visibilityDelta: { amount: 1, target: 'group' },
  },
  {
    id: 'sah-tbl-stealth-16-17',
    tableId: 'stealth',
    rollLabel: '16–17',
    minRoll: 16,
    maxRoll: 17,
    title: 'Aproximação de Alvo',
    description: 'A visibilidade de um personagem sorteado aumenta em +1.',
    visibilityDelta: { amount: 1, target: 'single' },
  },
  {
    id: 'sah-tbl-stealth-18-19',
    tableId: 'stealth',
    rollLabel: '18–19',
    minRoll: 18,
    maxRoll: 19,
    title: 'Pausa do Algoz',
    description: 'Nenhum efeito adicional nesta rodada.',
  },
  {
    id: 'sah-tbl-stealth-20',
    tableId: 'stealth',
    rollLabel: '20',
    minRoll: 20,
    maxRoll: 20,
    title: 'Algoz Distraído',
    description: 'A visibilidade de um personagem sorteado diminui em -1.',
    visibilityDelta: { amount: -1, target: 'single' },
  },
];

export const ALL_SAH_SCENE_TABLE_ENTRIES: SahSceneTableEntry[] = [
  ...SAH_INVESTIGATION_EVENTS,
  ...SAH_FEAR_EFFECTS_TABLE,
  ...SAH_CHASE_EVENTS_TABLE,
  ...SAH_STEALTH_EVENTS_TABLE,
];

/* ----------------------------------------------------------------------------
   Duração em rodadas, fim de cena e Trauma
   ---------------------------------------------------------------------------- */

/** Quantas rodadas um efeito de tabela dura ao ser aplicado (undefined = não conta rodadas). */
export function rollPresetRounds(preset: SceneTableApplyPreset): number | undefined {
  if (preset.duration !== 'round') return undefined;
  if (preset.rounds === '1d4') return 1 + Math.floor(Math.random() * 4);
  const n = Number(preset.rounds ?? 1);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 1;
}

/** Atributo perdido no Trauma (1d6): 1 AGI, 2 FOR, 3 INT, 4 PRE, 5 VIG, 6 nenhum. */
export const TRAUMA_ATTRIBUTE_BY_D6: Record<number, keyof OrdemAttributes | null> = {
  1: 'agi',
  2: 'for',
  3: 'int',
  4: 'pre',
  5: 'vig',
  6: null,
};

export function hasHorrorRoundTimers(
  conditions: ActiveCondition[] | undefined | null,
  sceneEffects: SceneEffect[] | undefined | null
): boolean {
  return (
    (conditions || []).some((c) => typeof c.roundsLeft === 'number') ||
    (sceneEffects || []).some((e) => typeof e.roundsLeft === 'number')
  );
}

export interface HorrorRoundTickResult {
  conditions: ActiveCondition[];
  sceneEffects: SceneEffect[];
  changed: boolean;
  /** Nomes do que terminou nesta rodada */
  expired: string[];
  /** Condições que entraram no lugar (ex.: Abalado depois de Paralisado) */
  followUps: string[];
}

/**
 * Avança uma rodada: desconta 1 de cada efeito/condição com rodadas, remove o que chegou a 0
 * e aplica a condição seguinte quando houver (ex.: Paralisia → Abalado).
 */
export function tickHorrorRound(
  conditions: ActiveCondition[] | undefined | null,
  sceneEffects: SceneEffect[] | undefined | null,
  makeCondition: (name: string) => ActiveCondition
): HorrorRoundTickResult {
  const expired: string[] = [];
  const followUps: string[] = [];
  let changed = false;

  const nextEffects: SceneEffect[] = [];
  for (const e of sceneEffects || []) {
    if (typeof e.roundsLeft !== 'number') {
      nextEffects.push(e);
      continue;
    }
    changed = true;
    const left = e.roundsLeft - 1;
    if (left <= 0) expired.push(e.name);
    else nextEffects.push({ ...e, roundsLeft: left });
  }

  const nextConditions: ActiveCondition[] = [];
  const added: ActiveCondition[] = [];
  for (const c of conditions || []) {
    if (typeof c.roundsLeft !== 'number') {
      nextConditions.push(c);
      continue;
    }
    changed = true;
    const left = c.roundsLeft - 1;
    if (left > 0) {
      nextConditions.push({ ...c, roundsLeft: left });
      continue;
    }
    expired.push(c.name);
    if (c.thenConditionName) {
      followUps.push(c.thenConditionName);
      added.push({ ...makeCondition(c.thenConditionName), endsWithScene: true });
    }
  }

  return {
    conditions: [...nextConditions, ...added],
    sceneEffects: nextEffects,
    changed,
    expired,
    followUps,
  };
}

/** Condições das tabelas de Cenas de Horror que terminam junto com a cena. */
export function removeSceneEndingConditions(
  conditions: ActiveCondition[] | undefined | null
): ActiveCondition[] {
  return (conditions || []).filter((c) => !c.endsWithScene);
}
