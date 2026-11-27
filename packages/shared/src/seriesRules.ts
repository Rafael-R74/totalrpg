import { getEffectiveAllowedSources } from './contentSources';

export type OrdemComprehensionLimitsMode = 'slow' | 'field';

export interface OrdemSeriesRules {
  // --- Livro Básico v1.3 (OPRPG, p. 171–175) ---
  nexZero: boolean;
  variedAge: boolean;
  ammoCounting: boolean;
  injuries: boolean;
  resoluteInspiration: boolean;
  nonLethalMadness: boolean;

  // --- Sobrevivendo ao Horror v1.3 (Cap. 1 & Cap. 2, p. 39, 43, 98–119, 224) ---
  separateNexAndLevel: boolean;
  determinationPoints: boolean;
  debilitatingInjuries: boolean;
  playingWithoutMap: boolean;
  patentEvolution: boolean;
  comprehensionLimits: boolean;
  comprehensionLimitsMode: OrdemComprehensionLimitsMode;
  complexCasting: boolean;
  unknownRituals: boolean;
  narrativeCombat: boolean;
  batteryDie: boolean;
  maxWornItems4: boolean;
}

export type OrdemSeriesBooleanRuleKey = Exclude<
  keyof OrdemSeriesRules,
  'comprehensionLimitsMode'
>;

export type OrdemSeriesPresetId = 'standard' | 'action' | 'drama' | 'horror';

export interface OrdemSeriesRuleDefinition {
  key: OrdemSeriesBooleanRuleKey;
  title: string;
  bookRef: string;
  sourceId: 'ordem-base' | 'sobrevivendo-ao-horror';
  summary: string;
  dmNote?: string;
}

export const DEFAULT_ORDEM_SERIES_RULES: OrdemSeriesRules = {
  nexZero: false,
  variedAge: false,
  ammoCounting: false,
  injuries: false,
  resoluteInspiration: false,
  nonLethalMadness: false,
  separateNexAndLevel: false,
  determinationPoints: false,
  debilitatingInjuries: false,
  playingWithoutMap: false,
  patentEvolution: false,
  comprehensionLimits: false,
  comprehensionLimitsMode: 'slow',
  complexCasting: false,
  unknownRituals: false,
  narrativeCombat: false,
  batteryDie: false,
  maxWornItems4: false,
};

export const ORDEM_SERIES_RULE_DEFS: OrdemSeriesRuleDefinition[] = [
  // --- Livro Básico v1.3 (6) ---
  {
    key: 'nexZero',
    title: 'Personagens de NEX 0%',
    bookRef: 'OPRPG, p. 171',
    sourceId: 'ordem-base',
    summary: 'Permite personagens iniciantes sem exposição paranormal (Mundano / NEX 0%).',
  },
  {
    key: 'variedAge',
    title: 'Personagens de Idade Variada',
    bookRef: 'OPRPG, p. 172',
    sourceId: 'ordem-base',
    summary:
      'Cada personagem escolhe uma faixa etária (Criança, Adolescente, Jovem, Adulto, Maduro ou Idoso), com modificadores próprios.',
  },
  {
    key: 'ammoCounting',
    title: 'Contagem de Munição',
    bookRef: 'OPRPG, p. 174',
    sourceId: 'ordem-base',
    summary: 'Controla disparos e recargas bala a bala em vez de pacotes abstratos por cena.',
  },
  {
    key: 'injuries',
    title: 'Lesões',
    bookRef: 'OPRPG, p. 174',
    sourceId: 'ordem-base',
    summary:
      'Ao começar o turno morrendo pela 2ª vez na mesma cena, teste de Vigor (DT 10); se falhar, perde 1 ponto permanente de um atributo (1d6).',
  },
  {
    key: 'resoluteInspiration',
    title: 'Inspiração Resoluta',
    bookRef: 'OPRPG, p. 174',
    sourceId: 'ordem-base',
    summary:
      'Quando um personagem morre, seu jogador rola 1d10 a cada rodada até o fim da cena e dá o efeito sorteado a outro personagem.',
  },
  {
    key: 'nonLethalMadness',
    title: 'Loucura Não Letal',
    bookRef: 'OPRPG, p. 175',
    sourceId: 'ordem-base',
    summary:
      'Um personagem insano continua com o jogador, mas sofre um efeito de insanidade severo e irreversível (1d6).',
  },

  // --- Sobrevivendo ao Horror v1.3 (11) ---
  {
    key: 'separateNexAndLevel',
    title: 'NEX & Experiência',
    bookRef: 'SaH, p. 98',
    sourceId: 'sobrevivendo-ao-horror',
    summary: 'Separa Nível de Experiência (1–20, competência mundana) de NEX (0–99%, exposição ao Outro Lado).',
  },
  {
    key: 'determinationPoints',
    title: 'Jogando sem Sanidade (Pontos de Determinação)',
    bookRef: 'SaH, p. 104',
    sourceId: 'sobrevivendo-ao-horror',
    summary: 'Unifica PE e Sanidade em Pontos de Determinação (PD); dano mental reduz PD diretamente.',
  },
  {
    key: 'debilitatingInjuries',
    title: 'Ferimentos Debilitantes',
    bookRef: 'SaH, p. 105',
    sourceId: 'sobrevivendo-ao-horror',
    summary: 'Falha em Dano Massivo sorteia 1d6 com -1d20 em um atributo (Vigor também reduz PV máx.); cura com Medicina DT 20.',
    dmNote: 'Acionamento manual de Dano Massivo pelo Mestre no Escudo/Ficha.',
  },
  {
    key: 'playingWithoutMap',
    title: 'Jogando sem Mapa',
    bookRef: 'SaH, p. 106',
    sourceId: 'sobrevivendo-ao-horror',
    summary: 'Substitui grade tática em metros por zonas e faixas abstratas de alcance.',
  },
  {
    key: 'patentEvolution',
    title: 'Evolução por Patentes',
    bookRef: 'SaH, p. 108',
    sourceId: 'sobrevivendo-ao-horror',
    summary: 'Progressão paralela controlada por promoção de Patente na Ordo Realitas (PV/PD reduzidos).',
  },
  {
    key: 'comprehensionLimits',
    title: 'Os Limites da Compreensão Humana',
    bookRef: 'SaH, p. 113',
    sourceId: 'sobrevivendo-ao-horror',
    summary: 'Restringe rituais aprendidos pelo Ocultista (Modo A: aprendizado lento; Modo B: aprendizado em campo).',
  },
  {
    key: 'complexCasting',
    title: 'Conjuração Complexa',
    bookRef: 'SaH, p. 114',
    sourceId: 'sobrevivendo-ao-horror',
    summary: 'Rituais exigem múltiplas etapas (símbolo, componentes e invocação) com bônus elementais.',
  },
  {
    key: 'unknownRituals',
    title: 'Conjurando Rituais Desconhecidos',
    bookRef: 'SaH, p. 117',
    sourceId: 'sobrevivendo-ao-horror',
    summary: 'Permite conjurar rituais fora da lista conhecida sob risco de Desastres Paranormais (1d8).',
  },
  {
    key: 'narrativeCombat',
    title: 'Combate Narrativo',
    bookRef: 'SaH, p. 119',
    sourceId: 'sobrevivendo-ao-horror',
    summary: 'Usa iniciativa fixa, dano médio e dificuldades narrativas (+5/0/-5) para agilizar confrontos.',
  },
  {
    key: 'batteryDie',
    title: 'Duração de Baterias',
    bookRef: 'SaH, p. 39',
    sourceId: 'sobrevivendo-ao-horror',
    summary: 'Dispositivos elétricos rolam dado regressivo (d12 → d4) a cada cena; resultado 1 esgota a bateria.',
  },
  {
    key: 'maxWornItems4',
    title: 'Limite de 4 Itens Vestidos',
    bookRef: 'SaH, p. 43',
    sourceId: 'sobrevivendo-ao-horror',
    summary: 'Limita a 4 o máximo de itens vestidos com benefício mecânico simultâneo na ficha.',
  },
];

export interface OrdemSeriesPresetDef {
  id: OrdemSeriesPresetId;
  label: string;
  subtitle: string;
  enabledKeys: OrdemSeriesBooleanRuleKey[];
}

/** Os 4 Estilos de Jogo da Ficha de Série (SaH, p. 224) */
export const ORDEM_SERIES_PRESETS: OrdemSeriesPresetDef[] = [
  {
    id: 'standard',
    label: 'Padrão',
    subtitle: 'Regras oficiais sem modificadores opcionais',
    enabledKeys: [],
  },
  {
    id: 'action',
    label: 'Foco em Ação',
    subtitle: 'Combates intensos com risco de lesões e improviso',
    enabledKeys: ['ammoCounting', 'injuries', 'resoluteInspiration', 'unknownRituals'],
  },
  {
    id: 'drama',
    label: 'Foco em Drama',
    subtitle: 'Campanha focada em interpretação, escassez e realismo',
    enabledKeys: [
      'variedAge',
      'separateNexAndLevel',
      'debilitatingInjuries',
      'playingWithoutMap',
      'patentEvolution',
      'comprehensionLimits',
      'unknownRituals',
      'narrativeCombat',
    ],
  },
  {
    id: 'horror',
    label: 'Foco em Horror',
    subtitle: 'Sobrevivência extrema, determinação e medo constante',
    enabledKeys: [
      'variedAge',
      'ammoCounting',
      'separateNexAndLevel',
      'determinationPoints',
      'debilitatingInjuries',
      'playingWithoutMap',
      'patentEvolution',
      'comprehensionLimits',
      'complexCasting',
      'unknownRituals',
    ],
  },
];

export function isSahSourceAllowed(allowedSources?: unknown): boolean {
  if (allowedSources === undefined || allowedSources === null) return true;
  if (Array.isArray(allowedSources) && allowedSources.length === 0) return true;
  const effective = getEffectiveAllowedSources(allowedSources, 'ordem-paranormal');
  return effective.includes('sobrevivendo-ao-horror');
}

export function normalizeOrdemSeriesRules(
  raw?: Partial<OrdemSeriesRules> | null,
  allowedSources?: unknown
): OrdemSeriesRules {
  const src = raw && typeof raw === 'object' ? raw : {};
  const sahAllowed = isSahSourceAllowed(allowedSources);

  const normalized: OrdemSeriesRules = {
    nexZero: Boolean(src.nexZero),
    variedAge: Boolean(src.variedAge),
    ammoCounting: Boolean(src.ammoCounting),
    injuries: Boolean(src.injuries),
    resoluteInspiration: Boolean(src.resoluteInspiration),
    nonLethalMadness: Boolean(src.nonLethalMadness),

    separateNexAndLevel: sahAllowed ? Boolean(src.separateNexAndLevel) : false,
    determinationPoints: sahAllowed ? Boolean(src.determinationPoints) : false,
    debilitatingInjuries: sahAllowed ? Boolean(src.debilitatingInjuries) : false,
    playingWithoutMap: sahAllowed ? Boolean(src.playingWithoutMap) : false,
    patentEvolution: sahAllowed ? Boolean(src.patentEvolution) : false,
    comprehensionLimits: sahAllowed ? Boolean(src.comprehensionLimits) : false,
    comprehensionLimitsMode:
      src.comprehensionLimitsMode === 'field' ? 'field' : 'slow',
    complexCasting: sahAllowed ? Boolean(src.complexCasting) : false,
    unknownRituals: sahAllowed ? Boolean(src.unknownRituals) : false,
    narrativeCombat: sahAllowed ? Boolean(src.narrativeCombat) : false,
    batteryDie: sahAllowed ? Boolean(src.batteryDie) : false,
    maxWornItems4: sahAllowed ? Boolean(src.maxWornItems4) : false,
  };

  return normalized;
}

export function buildSeriesPresetRules(
  presetId: OrdemSeriesPresetId,
  allowedSources?: unknown
): OrdemSeriesRules {
  const preset = ORDEM_SERIES_PRESETS.find((p) => p.id === presetId) || ORDEM_SERIES_PRESETS[0];
  const draft: Partial<OrdemSeriesRules> = { ...DEFAULT_ORDEM_SERIES_RULES };
  for (const key of preset.enabledKeys) {
    draft[key] = true;
  }
  return normalizeOrdemSeriesRules(draft, allowedSources);
}

export function detectSeriesPreset(
  rules?: Partial<OrdemSeriesRules> | null,
  allowedSources?: unknown
): OrdemSeriesPresetId | 'custom' {
  const current = normalizeOrdemSeriesRules(rules, allowedSources);
  const sahAllowed = isSahSourceAllowed(allowedSources);
  const booleanKeys = ORDEM_SERIES_RULE_DEFS
    .filter((d) => sahAllowed || d.sourceId === 'ordem-base')
    .map((d) => d.key);

  for (const preset of ORDEM_SERIES_PRESETS) {
    const expected = buildSeriesPresetRules(preset.id, allowedSources);
    const matches = booleanKeys.every((k) => current[k] === expected[k]);
    if (matches) return preset.id;
  }
  return 'custom';
}

export function countActiveSeriesRules(
  rules?: Partial<OrdemSeriesRules> | null,
  allowedSources?: unknown
): number {
  const norm = normalizeOrdemSeriesRules(rules, allowedSources);
  return ORDEM_SERIES_RULE_DEFS.reduce((acc, d) => acc + (norm[d.key] ? 1 : 0), 0);
}

export interface SeriesRuleNotice {
  id: string;
  tone: 'info' | 'amber';
  title: string;
  message: string;
}

export function getSeriesRulesNotices(rules: OrdemSeriesRules): SeriesRuleNotice[] {
  const notices: SeriesRuleNotice[] = [];

  if (rules.injuries && rules.debilitatingInjuries) {
    notices.push({
      id: 'injuries-and-debilitating',
      tone: 'info',
      title: 'Lesões + Ferimentos Debilitantes ativos em conjunto',
      message:
        'As duas regras possuem gatilhos distintos e coexistem sem conflito: Lesões (OPRPG) dispara ao cair Morrendo pela 2ª vez na mesma cena; Ferimentos Debilitantes (SaH) dispara mediante falha contra Dano Massivo (mantido sob controle manual do Mestre).',
    });
  }

  if (rules.determinationPoints && rules.nonLethalMadness) {
    notices.push({
      id: 'pd-sanity-adaptation',
      tone: 'amber',
      title: 'Jogando sem Sanidade (PD) com Loucura Não Letal',
      message:
        'Com Pontos de Determinação ativos, efeitos de Sanidade, Perturbado e Enlouquecendo passam a responder diretamente ao dano mental sofrido sobre PD.',
    });
  }

  if (rules.patentEvolution && rules.separateNexAndLevel) {
    notices.push({
      id: 'patent-with-separate-nex',
      tone: 'info',
      title: 'Evolução por Patentes + NEX separado',
      message:
        'Na Evolução por Patentes, PV, PD e habilidades de classe progridem pelas promoções na Ordem em vez de níveis, enquanto o NEX segue registrando a exposição ao Outro Lado.',
    });
  }

  return notices;
}
