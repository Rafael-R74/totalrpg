import type {
  CharacterAbility,
  CompendiumEntryData,
  OrdemElement,
  OrdemSheetData,
  PreparedAttack,
  RPGItem,
} from './index';
import {
  inferOrdemItemKind,
  isOrdemCompendiumItemParanormal,
  isOrdemItemWeaponEntry,
} from './ordemEquipmentData';
import { classifyOrdemWeapon } from './characterBuilder';
import { matchesContentSourceFilter, resolveEntrySourceId } from './contentSources';
import { getOrdemDiceRollCount, type ComputedBonuses } from './ruleEngine';

export type SahCraftProfession = 'armeiro' | 'engenheiro' | 'quimico';

export interface SahPendingCraftProject {
  id: string;
  entryId: string;
  itemName: string;
  profession: SahCraftProfession;
  actionsDone: number;
  actionsTotal: number;
  outputQuantity: number;
  isImprovised: boolean;
  isParanormal: boolean;
  chosenElement?: OrdemElement;
  dt: number;
}
export const SAH_CRAFT_PROFESSION_META: Record<
  SahCraftProfession,
  { id: SahCraftProfession; label: string; scopeSummary: string }
> = {
  armeiro: {
    id: 'armeiro',
    label: 'Armeiro',
    scopeSummary: 'Armas, munições e proteções/escudos',
  },
  quimico: {
    id: 'quimico',
    label: 'Químico',
    scopeSummary: 'Explosivos, munições e consumíveis médicos/químicos',
  },
  engenheiro: {
    id: 'engenheiro',
    label: 'Engenheiro',
    scopeSummary: 'Acessórios, operacionais e equipamentos gerais (paranormais c/ Lab. de Campo)',
  },
};

/** Tabela 2.5: DT de Fabricação em Campo (SaH, p. 94) */
export const SAH_FIELD_CRAFTING_DT: Record<number, number> = {
  0: 15,
  1: 20,
  2: 25,
  3: 30,
  4: 35,
};

export interface SahFieldCraftingRuleText {
  id: string;
  title: string;
  summary: string;
  description: string;
}

/** Texto da regra (resumo neutro no código; texto completo via pack local, seção fieldCraftingRules). */
export const SAH_FIELD_CRAFTING_TEXTS: Record<string, SahFieldCraftingRuleText> = {
  fabricacao_em_campo: {
    id: 'fabricacao_em_campo',
    title: 'Fabricação em Campo (SaH, p. 94)',
    summary:
      '1 ação p/ consumíveis ou 2 ações p/ equipamentos duráveis. Exige treino em Profissão compatível + kit (-5 sem kit). Improvisado reduz DT em -5 (-10 com Mascate) e dura 1 cena.',
    description: 'Consulte o suplemento Sobrevivendo ao Horror v1.3 para a descrição completa.',
  },
};

export function normalizeCraftProfession(raw?: string | null): SahCraftProfession | null {
  if (!raw) return null;
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (clean.includes('armeir')) return 'armeiro';
  if (clean.includes('engenh')) return 'engenheiro';
  if (clean.includes('quimic') || clean.includes('farmac')) return 'quimico';
  return null;
}

export interface MuambeiroCraftingCapabilities {
  hasMascate: boolean;
  hasFabricacaoPropria: boolean;
  hasLaboratorioDeCampo: boolean;
  improvisedDtDiscount: 5 | 10;
  trainedSpecialties: SahCraftProfession[];
  hasUniversalScrewdriver: boolean;
}

export function detectMuambeiroCraftingCapabilities(
  abilities: CharacterAbility[] | undefined,
  sheetData: Partial<OrdemSheetData> | undefined,
  inventory: RPGItem[] | undefined
): MuambeiroCraftingCapabilities {
  const list = abilities || [];
  const isActiveBy = (idPart: string, namePart: string) =>
    list.some(
      (ab) =>
        ab.isActive !== false &&
        ((ab.id || '').toLowerCase().includes(idPart) ||
          (ab.name || '').toLowerCase().includes(namePart))
    );

  const hasMascate =
    isActiveBy('muambeiro-10', 'mascate') ||
    sheetData?.trail === 'muambeiro';
  const hasFabricacaoPropria = isActiveBy('muambeiro-40', 'fabricação própria') ||
    isActiveBy('muambeiro-40', 'fabricacao propria');
  const hasLaboratorioDeCampo = isActiveBy('muambeiro-65', 'laboratório de campo') ||
    isActiveBy('muambeiro-65', 'laboratorio de campo');

  const specs = new Set<SahCraftProfession>(sheetData?.craftSpecialties || []);
  for (const ab of list) {
    if (ab.id.includes('muambeiro-10') || ab.id.includes('muambeiro-65')) {
      const norm = normalizeCraftProfession(ab.chosenSkill);
      if (norm) specs.add(norm);
    }
  }
  const orig = String(sheetData?.origin || '').trim().toLowerCase();
  if (orig.includes('inventor') || sheetData?.originMeta?.flashbackOriginId === 'inventor_paranormal') {
    specs.add('engenheiro');
  }
  const occ = normalizeCraftProfession(sheetData?.personalProfile?.occupation);
  if (occ) specs.add(occ);

  const hasUniversalScrewdriver = (inventory || []).some(
    (it) =>
      it.isEquipped !== false &&
      (it.id.toLowerCase().includes('chave-fenda-universal') ||
        it.name.toLowerCase().includes('chave de fenda universal'))
  );

  return {
    hasMascate,
    hasFabricacaoPropria,
    hasLaboratorioDeCampo,
    improvisedDtDiscount: hasMascate ? 10 : 5,
    trainedSpecialties: Array.from(specs),
    hasUniversalScrewdriver,
  };
}

export function detectOwnedProfessionKit(
  profession: SahCraftProfession,
  inventory: RPGItem[] | undefined
): boolean {
  const list = inventory || [];
  const profTokens =
    profession === 'armeiro'
      ? ['armeiro']
      : profession === 'engenheiro'
      ? ['engenheiro', 'chave de fenda universal']
      : ['químico', 'quimico'];

  return list.some((it) => {
    const n = (it.name || '').toLowerCase();
    if (profTokens.some((tok) => n.includes(`kit de ${tok}`) || n.includes(`kit ${tok}`))) {
      return true;
    }
    if (n.includes('kit de profissão') || n.includes('kit de profissao') || n.includes('kit profiss')) {
      return true;
    }
    if (it.accessoryConfig?.instrumentalSkill === 'profissao') {
      return true;
    }
    return false;
  });
}

export interface CraftableItemClassification {
  craftable: boolean;
  reason?: string;
  isConsumable: boolean;
  isParanormal: boolean;
  isWeapon: boolean;
  allowedProfessions: SahCraftProfession[];
  actionsRequired: number;
  outputQuantity: number;
  canBeImprovised: boolean;
  baseCategory: number;
  baseDt: number;
}

const CONSUMABLE_NAME_PATTERN =
  /muni[cç][aã]o|balas|cartuchos|flechas|foguetes|combust[ií]vel|explosivo|dinamite|gal[aã]o vermelho|granada|coquetel|mina antipessoal|cicatrizante|spray|medicamento|antibi[oó]tico|ant[ií]doto|antiem[eé]tico|antihistam[ií]nico|anti-inflamat[oó]rio|antit[eé]rmico|broncodilatador|coagulante|alimento energ[eé]tico|catalisador|componentes ritual|p[oó] de cristal|sinalizador|veneno|toxina/i;

/** Armas que o catálogo nem sempre marca como arma (ex.: Pistola de Dardos): também são do Armeiro. */
const WEAPON_NAME_PATTERN =
  /\b(pistola|rev[oó]lver|rifle|fuzil|espingarda|escopeta|metralhadora|submetralhadora|arco|besta|lan[cç]a-chamas|faca|machado|espada|katana|lan[cç]a)\b/i;

export function classifyCraftableCompendiumItem(
  entry: CompendiumEntryData,
  caps: Pick<MuambeiroCraftingCapabilities, 'hasFabricacaoPropria' | 'hasLaboratorioDeCampo'>
): CraftableItemClassification {
  const baseCategory = Math.max(
    0,
    Math.min(4, Number(entry.metadata?.categoryLevel ?? entry.cost ?? 0))
  );
  const baseDt = SAH_FIELD_CRAFTING_DT[baseCategory] ?? 15;
  const isParanormal = isOrdemCompendiumItemParanormal(entry);
  const isCursed = Boolean(entry.metadata?.isCursedSpecial);

  if (entry.category !== 'item') {
    return {
      craftable: false,
      reason: 'Apenas itens podem ser fabricados.',
      isConsumable: false,
      isParanormal,
      isWeapon: false,
      allowedProfessions: ['engenheiro'],
      actionsRequired: 2,
      outputQuantity: 1,
      canBeImprovised: false,
      baseCategory,
      baseDt,
    };
  }

  if (isCursed) {
    return {
      craftable: false,
      reason: 'Itens amaldiçoados especiais não podem ser fabricados em campo.',
      isConsumable: false,
      isParanormal: true,
      isWeapon: false,
      allowedProfessions: ['engenheiro'],
      actionsRequired: 3,
      outputQuantity: 1,
      canBeImprovised: false,
      baseCategory,
      baseDt,
    };
  }

  if (isParanormal && !caps.hasLaboratorioDeCampo) {
    return {
      craftable: false,
      reason: 'Requer Laboratório de Campo (Muambeiro 65%) para fabricar itens paranormais.',
      isConsumable: false,
      isParanormal: true,
      isWeapon: false,
      allowedProfessions: ['engenheiro'],
      actionsRequired: 3,
      outputQuantity: 1,
      canBeImprovised: false,
      baseCategory,
      baseDt,
    };
  }

  const sub = entry.metadata?.itemSubtype;
  const isAmmo =
    sub === 'ammo' ||
    /muni[cç][aã]o|balas|cartuchos|flechas|foguetes|combust[ií]vel/i.test(entry.name);
  const isExplosive = sub === 'explosive' || /explosivo|dinamite|granada|gal[aã]o vermelho|mina/i.test(entry.name);
  const isWeapon =
    isOrdemItemWeaponEntry(entry) ||
    (!isAmmo && !isExplosive && WEAPON_NAME_PATTERN.test(entry.name));
  const isProtection = sub === 'protection_light' || sub === 'protection_heavy' || sub === 'shield';
  const isConsumable =
    isAmmo || isExplosive || (!isWeapon && !isProtection && CONSUMABLE_NAME_PATTERN.test(entry.name));

  let allowedProfessions: SahCraftProfession[];
  if (isAmmo) {
    allowedProfessions = ['armeiro', 'quimico'];
  } else if (isExplosive || isConsumable) {
    allowedProfessions = ['quimico'];
  } else if (isWeapon || isProtection) {
    allowedProfessions = ['armeiro'];
  } else {
    allowedProfessions = ['engenheiro'];
  }

  let actionsRequired = 2;
  let outputQuantity = 1;
  if (isParanormal) {
    actionsRequired = 3;
    outputQuantity = 1;
  } else if (isConsumable) {
    actionsRequired = 1;
    outputQuantity = caps.hasFabricacaoPropria ? 2 : 1;
  } else {
    actionsRequired = caps.hasFabricacaoPropria ? 1 : 2;
    outputQuantity = 1;
  }

  return {
    craftable: true,
    isConsumable,
    isParanormal,
    isWeapon,
    allowedProfessions,
    actionsRequired,
    outputQuantity,
    canBeImprovised: !isConsumable,
    baseCategory,
    baseDt,
  };
}

export function computeFieldCraftingCheck(opts: {
  classification: CraftableItemClassification;
  isImprovised: boolean;
  hasKitOrWorkshop: boolean;
  caps: Pick<MuambeiroCraftingCapabilities, 'improvisedDtDiscount' | 'hasUniversalScrewdriver'>;
}) {
  const improvisedDiscount =
    opts.isImprovised && opts.classification.canBeImprovised
      ? opts.caps.improvisedDtDiscount
      : 0;
  const finalDt = Math.max(5, opts.classification.baseDt - improvisedDiscount);
  const kitPenalty = opts.hasKitOrWorkshop ? 0 : -5;
  const screwdriverBonus = opts.caps.hasUniversalScrewdriver ? 2 : 0;
  const extraSkillMod = kitPenalty + screwdriverBonus;

  return {
    baseDt: opts.classification.baseDt,
    improvisedDiscount,
    finalDt,
    kitPenalty,
    screwdriverBonus,
    extraSkillMod,
  };
}

export function buildCraftedItemAndAttack(opts: {
  entry: CompendiumEntryData;
  quantity: number;
  isImprovised: boolean;
  chosenElement?: OrdemElement;
  sheetData?: Partial<OrdemSheetData>;
  newItemId?: string;
}): { item: RPGItem; attack?: PreparedAttack } {
  const { entry, quantity, isImprovised, chosenElement, sheetData } = opts;
  const newId =
    opts.newItemId || `craft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const catLevel = entry.metadata?.categoryLevel ?? entry.cost ?? 0;
  const baseSlots = entry.metadata?.slots ?? 1;
  const isParaItem = isOrdemCompendiumItemParanormal(entry);
  const isCursedSpec = Boolean(entry.metadata?.isCursedSpecial);
  const itemKind =
    entry.metadata?.itemSubtype ||
    inferOrdemItemKind({
      name: entry.name,
      description: entry.description,
      isParanormal: isParaItem,
      isCursedSpecial: isCursedSpec,
    });
  const isUtensilio = /utens[ií]lio/i.test(entry.name);
  const isVestimenta = /vestimenta/i.test(entry.name);
  const elementChoice = entry.metadata?.requiresElementChoice ? chosenElement : undefined;
  const baseTitle = elementChoice ? `${entry.name} (${elementChoice})` : entry.name;
  const finalName = isImprovised ? `${baseTitle} (Improvisado)` : baseTitle;

  const item: RPGItem = {
    id: newId,
    name: finalName,
    sourceId: resolveEntrySourceId(entry, 'ordem-paranormal'),
    slots: baseSlots,
    baseSlots,
    quantity: Math.max(1, quantity),
    category: catLevel,
    baseCategory: catLevel,
    isEquipped: true,
    isParanormal: isParaItem,
    isCursedSpecial: isCursedSpec,
    isImprovised,
    itemKind,
    element: (elementChoice || entry.metadata?.element) as OrdemElement | undefined,
    remainingCharges: entry.metadata?.uses,
    accessoryConfig:
      isUtensilio || isVestimenta
        ? { accessoryType: isVestimenta ? 'vestimenta' : 'utensilio' }
        : undefined,
    description: isImprovised
      ? `[Item Improvisado — dura apenas 1 cena] ${entry.description}`
      : entry.description,
    modifiers: entry.modifiers || [],
  };

  let attack: PreparedAttack | undefined;
  if (isOrdemItemWeaponEntry(entry) && entry.metadata?.damageFormula) {
    const classif = classifyOrdemWeapon(
      entry.name,
      entry.description,
      undefined,
      entry.metadata?.element
    );
    const skills = sheetData?.skills || [];
    const activeSkill = classif.isRanged
      ? skills.find((s) => s.id === 'pontaria')
      : skills.find((s) => s.id === 'luta');
    const skillBonus = activeSkill
      ? (activeSkill.trainingDegree || 0) + (activeSkill.otherModifier || 0)
      : 0;
    const attrs = sheetData?.attributes;
    const attrVal = attrs
      ? classif.isRanged
        ? attrs.agi
        : classif.isAgile
        ? Math.max(attrs.for, attrs.agi)
        : attrs.for
      : 1;
    attack = {
      id: `atk-${newId}`,
      name: finalName,
      diceCount: Math.max(1, attrVal),
      attackBonus: skillBonus,
      damageFormula: entry.metadata.damageFormula,
      critRange: entry.metadata.critRange || '20/x2',
      damageType:
        entry.metadata.element ||
        (classif.isFirearm ? 'Balístico' : classif.isDisparo ? 'Perfuração' : 'Impacto'),
      isMelee: classif.isMelee,
      isFirearm: classif.isFirearm,
      isDisparo: classif.isDisparo,
      linkedItemId: newId,
    };
  }

  return { item, attack };
}

/* ----------------------------------------------------------------------------
   Resolução de uma ação de Fabricação em Campo no Interlúdio
   ---------------------------------------------------------------------------- */

/** O que o jogador escolheu no painel de fabricação deste interlúdio. */
export interface SahFieldCraftSelection {
  entryId: string;
  profession: SahCraftProfession;
  actionsToSpend: number;
  isImprovised: boolean;
  element: OrdemElement;
  /** Mestre liberou oficina/kit emprestado (sem a penalidade de -5) */
  hasWorkshop: boolean;
  /** Descarta o projeto em andamento antes de começar outro */
  abandonPending: boolean;
}

export const DEFAULT_FIELD_CRAFT_SELECTION: SahFieldCraftSelection = {
  entryId: '',
  profession: 'armeiro',
  actionsToSpend: 1,
  isImprovised: false,
  element: 'Sangue',
  hasWorkshop: false,
  abandonPending: false,
};

/** Treinado em Profissão e com a especialidade da profissão usada (SaH p. 94). */
export function checkCraftTraining(
  sheetData: Partial<OrdemSheetData> | undefined,
  caps: Pick<MuambeiroCraftingCapabilities, 'trainedSpecialties'>,
  profession: SahCraftProfession
): { ok: boolean; reason?: string } {
  const prof = (sheetData?.skills || []).find((s) => s.id === 'profissao');
  if ((prof?.trainingDegree || 0) < 5) {
    return { ok: false, reason: 'Fabricar exige treinamento em Profissão.' };
  }
  if (!caps.trainedSpecialties.includes(profession)) {
    return {
      ok: false,
      reason: `Fabricar este item exige Profissão (${SAH_CRAFT_PROFESSION_META[profession].label}).`,
    };
  }
  return { ok: true };
}

export interface SahFieldCraftStepResult {
  /** undefined = não mexe no projeto salvo; null = limpa; objeto = projeto em andamento */
  nextPending: SahPendingCraftProject | null | undefined;
  item?: RPGItem;
  attack?: PreparedAttack;
  roll?: { label: string; diceCount: number; mod: number; rolls: number[] };
  summary?: string;
}

/**
 * Aplica as ações de fabricação escolhidas neste interlúdio: avança o projeto e, ao completar
 * as ações necessárias, rola Profissão contra a DT e entrega o item (com ataque, se for arma).
 */
export function resolveFieldCraftingStep(opts: {
  selection: SahFieldCraftSelection;
  sheetData: Partial<OrdemSheetData> & { pendingCraftProject?: SahPendingCraftProject | null };
  abilities: CharacterAbility[] | undefined;
  inventory: RPGItem[];
  catalog: CompendiumEntryData[];
  allowedSources?: string[] | null;
  bonuses: Pick<ComputedBonuses, 'attributes' | 'skillDiceAll' | 'skillDice' | 'skillBonusAll' | 'skillBonus'>;
}): SahFieldCraftStepResult {
  const { selection: sel, sheetData, inventory, catalog, bonuses } = opts;
  const pending = sel.abandonPending ? null : sheetData.pendingCraftProject || null;
  const base: SahFieldCraftStepResult = { nextPending: sel.abandonPending ? null : undefined };

  const caps = detectMuambeiroCraftingCapabilities(opts.abilities, sheetData, inventory);
  const entry =
    catalog.find((e) => e.id === (pending?.entryId || sel.entryId)) ||
    catalog.find(
      (e) =>
        e.category === 'item' &&
        matchesContentSourceFilter(
          resolveEntrySourceId(e, 'ordem-paranormal'),
          [],
          opts.allowedSources,
          'ordem-paranormal'
        ) &&
        classifyCraftableCompendiumItem(e, caps).craftable
    );
  if (!entry) return base;

  const cls = classifyCraftableCompendiumItem(entry, caps);
  if (!cls.craftable) {
    return { ...base, summary: `Fabricação em Campo: ${cls.reason || 'item não pode ser fabricado.'}` };
  }

  const profession: SahCraftProfession = pending
    ? pending.profession
    : cls.allowedProfessions.includes(sel.profession)
    ? sel.profession
    : cls.allowedProfessions[0];

  const training = checkCraftTraining(sheetData, caps, profession);
  if (!training.ok) {
    return { ...base, summary: `Fabricação em Campo não realizada: ${training.reason}` };
  }

  const isImprovised = pending ? pending.isImprovised : Boolean(sel.isImprovised && cls.canBeImprovised);
  const check = computeFieldCraftingCheck({
    classification: cls,
    isImprovised,
    hasKitOrWorkshop: detectOwnedProfessionKit(profession, inventory) || sel.hasWorkshop,
    caps,
  });
  const done = pending ? pending.actionsDone : 0;
  const total = pending ? pending.actionsTotal : cls.actionsRequired;
  const spend = Math.max(1, Math.min(total - done, sel.actionsToSpend));
  const quantity = pending ? pending.outputQuantity : cls.outputQuantity;
  const element = pending ? pending.chosenElement : sel.element;

  if (done + spend < total) {
    return {
      nextPending: {
        id: pending?.id || `craft-proj-${Date.now()}`,
        entryId: entry.id,
        itemName: entry.name,
        profession,
        actionsDone: done + spend,
        actionsTotal: total,
        outputQuantity: quantity,
        isImprovised,
        isParanormal: cls.isParanormal,
        chosenElement: element,
        dt: check.finalDt,
      },
      summary: `Fabricação em Campo (${entry.name}): ${done + spend}/${total} ações concluídas`,
    };
  }

  // Ações completas: teste de Profissão contra a DT
  const skill = (sheetData.skills || []).find((s) => s.id === 'profissao');
  const attrKey = (skill?.attribute || 'int') as keyof OrdemSheetData['attributes'];
  const attr = Number(sheetData.attributes?.[attrKey] || 0) + (bonuses.attributes[attrKey] || 0);
  const diceCount = attr + bonuses.skillDiceAll + (bonuses.skillDice['profissao'] || 0);
  const mod =
    (skill?.trainingDegree || 0) +
    (skill?.otherModifier || 0) +
    bonuses.skillBonusAll +
    (bonuses.skillBonus['profissao'] || 0) +
    check.extraSkillMod;
  const rolls = Array.from(
    { length: getOrdemDiceRollCount(diceCount) },
    () => Math.floor(Math.random() * 20) + 1
  );
  const kept = diceCount <= 0 ? Math.min(...rolls) : Math.max(...rolls);
  const totalRoll = kept + mod;
  const roll = {
    label: `Fabricação em Campo (${entry.name}${isImprovised ? ' — Improvisado' : ''} • DT ${check.finalDt})`,
    diceCount,
    mod,
    rolls,
  };

  if (totalRoll < check.finalDt) {
    return {
      nextPending: null,
      roll,
      summary: `Falhou na fabricação de ${entry.name} (${totalRoll} vs DT ${check.finalDt})`,
    };
  }
  const built = buildCraftedItemAndAttack({ entry, quantity, isImprovised, chosenElement: element, sheetData });
  return {
    nextPending: null,
    roll,
    item: built.item,
    attack: built.attack,
    summary: `Fabricou ${quantity}x ${built.item.name} (${totalRoll} vs DT ${check.finalDt})`,
  };
}
