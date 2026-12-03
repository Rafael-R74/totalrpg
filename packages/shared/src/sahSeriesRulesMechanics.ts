import type { CharacterAbility, OrdemSheetData, RPGItem } from './index';
import type { OrdemSeriesRules } from './seriesRules';
import { getPatentEvolutionTier, isPatentEvolutionActive } from './sahPatentEvolution';

// ============================================================================
// 1. NEX & Experiência (SaH, p. 98–103)
// ============================================================================

export const NEX_TRANSCEND_MILESTONES = [25, 35, 50, 60, 75, 90] as const;

export const NEX_EXPOSURE_INCREMENTS = [
  { id: 'moderada', label: 'Moderada (+1%)', delta: 1 },
  { id: 'profunda', label: 'Profunda (+2%)', delta: 2 },
  { id: 'total', label: 'Total (+5%)', delta: 5 },
] as const;

/**
 * Converte NEX padrão (0–99) para Nível de Experiência (1–20).
 * Na regra padrão, 1 nível equivale a 5% de NEX (99% = Nível 20).
 */
export function nexToExperienceLevel(nex: number): number {
  const n = Number(nex || 0);
  if (n <= 5) return 1;
  if (n >= 99) return 20;
  return Math.max(1, Math.min(20, Math.floor(n / 5)));
}

/**
 * Converte Nível de Experiência (1–20) para o marco de NEX equivalente em progressão de classe.
 * Ex.: Nível 1 = 5%, Nível 6 = 30%, Nível 20 = 99%.
 */
export function experienceLevelToEquivalentNex(level: number): number {
  const lv = Math.max(1, Math.min(20, Math.trunc(Number(level || 1))));
  return lv >= 20 ? 99 : lv * 5;
}

/**
 * Em campanha, `seriesRules.separateNexAndLevel` governa a ficha.
 * Fora de campanha (Cofre Livre), usa o toggle individual `sheetData.useSeparateNexAndLevel`.
 */
export function isSeparateNexAndLevelActive(
  sheetData?: Pick<
    Partial<OrdemSheetData>,
    'useSeparateNexAndLevel' | 'usePatentEvolution' | 'characterClass'
  > | null,
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): boolean {
  if (sheetData?.characterClass === 'sobrevivente' || sheetData?.characterClass === 'mundano') {
    return false;
  }
  if (isPatentEvolutionActive(sheetData, seriesRules, isInCampaign)) {
    return true;
  }
  return isInCampaign
    ? Boolean(seriesRules?.separateNexAndLevel)
    : Boolean(sheetData?.useSeparateNexAndLevel);
}

export function getEffectiveExperienceLevel(
  sheetData?: Pick<
    Partial<OrdemSheetData>,
    'nex' | 'level' | 'patent' | 'useSeparateNexAndLevel' | 'usePatentEvolution' | 'characterClass'
  > | null,
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): number {
  if (isPatentEvolutionActive(sheetData, seriesRules, isInCampaign)) {
    return getPatentEvolutionTier(sheetData?.patent).equivalentLevel;
  }
  const fallback = nexToExperienceLevel(Number(sheetData?.nex ?? 5));
  if (!isSeparateNexAndLevelActive(sheetData, seriesRules, isInCampaign)) {
    return fallback;
  }
  const rawLv = Number(sheetData?.level);
  if (!Number.isFinite(rawLv) || rawLv < 1) return fallback;
  return Math.max(1, Math.min(20, Math.trunc(rawLv)));
}

/**
 * NEX efetivo para progressão mundana/de classe (PV/PE/SAN, limite de PE, perícias, trilhas, Calejado):
 * - Quando `patentEvolution` está ativa, usa o equivalente do Limite de PD da Patente (`5, 15, 30, 50, 75`).
 * - Quando `separateNexAndLevel` está ativa e não é Sobrevivente/Mundano, usa `experienceLevelToEquivalentNex(level)`.
 * - Caso contrário, usa `sheetData.nex`.
 */
export function getEffectiveClassProgressionNex(
  sheetData?: Pick<
    Partial<OrdemSheetData>,
    'nex' | 'level' | 'patent' | 'useSeparateNexAndLevel' | 'usePatentEvolution' | 'characterClass'
  > | null,
  seriesRules?: Partial<OrdemSeriesRules> | null,
  isInCampaign = false
): number {
  if (isPatentEvolutionActive(sheetData, seriesRules, isInCampaign)) {
    return getPatentEvolutionTier(sheetData?.patent).equivalentNex;
  }
  const actualNex = Number(sheetData?.nex ?? 5);
  if (!isSeparateNexAndLevelActive(sheetData, seriesRules, isInCampaign)) {
    return actualNex;
  }
  if (sheetData?.characterClass === 'mundano') {
    return 0;
  }
  const lv = getEffectiveExperienceLevel(sheetData, seriesRules, isInCampaign);
  return experienceLevelToEquivalentNex(lv);
}

// ============================================================================
// 2. Contagem de Munição (OPRPG p. 174 + SaH p. 37–38)
// ============================================================================

export type OrdemAmmoKind =
  | 'balas_curtas'
  | 'balas_longas'
  | 'cartuchos'
  | 'combustivel'
  | 'flechas'
  | 'foguete'
  | 'internal'
  | 'self_pack';

export interface OrdemWeaponAmmoSpec {
  /** null = arco (consome flecha direto do pacote na mochila, sem recarga separada) */
  capacity: number | null;
  ammoType: OrdemAmmoKind;
  ammoLabel: string;
  reloadAction: 'movimento' | 'livre';
  supportsCrossbowFastLoader?: boolean;
}

export const AMMO_PACKAGE_ATTACKS = 20;

export function inferOrdemAmmoPackageKind(item: Pick<RPGItem, 'name' | 'itemKind'>): OrdemAmmoKind | null {
  const ln = (item.name || '').toLowerCase();
  if (ln.includes('foguete') && !ln.includes('lança-foguete') && !ln.includes('lanca-foguete') && !ln.includes('bazuca')) {
    return 'foguete';
  }
  if (ln.includes('balas curtas') || ln.includes('bala curta')) return 'balas_curtas';
  if (ln.includes('balas longas') || ln.includes('bala longa')) return 'balas_longas';
  if (ln.includes('cartucho') || ln.includes('esfera')) return 'cartuchos';
  if (ln.includes('combustível') || ln.includes('combustivel')) return 'combustivel';
  if (ln.includes('flecha') || ln.includes('virote') || ln.includes('aljava')) return 'flechas';
  return null;
}

export function getOrdemWeaponAmmoSpec(
  itemOrName: Pick<RPGItem, 'name' | 'description' | 'modifications'> | string
): OrdemWeaponAmmoSpec | null {
  const ln = (typeof itemOrName === 'string' ? itemOrName : itemOrName.name || '').toLowerCase();

  // Armas com munição própria / utilitários especiais tratados separadamente
  if (ln.includes('pistola de dardos') || ln.includes('pistola sinalizadora')) {
    return null;
  }

  if (ln.includes('pregador pneumático') || ln.includes('pregador pneumatico')) {
    return {
      capacity: 300,
      ammoType: 'internal',
      ammoLabel: 'Pregos (rolo)',
      reloadAction: 'movimento',
    };
  }
  if (ln.includes('shuriken')) {
    return {
      capacity: 10,
      ammoType: 'self_pack',
      ammoLabel: 'Shurikens',
      reloadAction: 'livre',
    };
  }
  if (ln.includes('espingarda de cano duplo') || ln.includes('cano duplo')) {
    return {
      capacity: 2,
      ammoType: 'cartuchos',
      ammoLabel: 'Cartuchos',
      reloadAction: 'movimento',
    };
  }
  if (ln.includes('espingarda') || ln.includes('escopeta')) {
    return {
      capacity: 6,
      ammoType: 'cartuchos',
      ammoLabel: 'Cartuchos',
      reloadAction: 'movimento',
    };
  }
  if (ln.includes('pistola pesada')) {
    return {
      capacity: 10,
      ammoType: 'balas_curtas',
      ammoLabel: 'Balas curtas',
      reloadAction: 'movimento',
    };
  }
  if (ln.includes('pistola')) {
    return {
      capacity: 12,
      ammoType: 'balas_curtas',
      ammoLabel: 'Balas curtas',
      reloadAction: 'movimento',
    };
  }
  if (ln.includes('revólver compacto') || ln.includes('revolver compacto')) {
    return {
      capacity: 5,
      ammoType: 'balas_curtas',
      ammoLabel: 'Balas curtas',
      reloadAction: 'movimento',
    };
  }
  if (ln.includes('revólver') || ln.includes('revolver')) {
    return {
      capacity: 6,
      ammoType: 'balas_curtas',
      ammoLabel: 'Balas curtas',
      reloadAction: 'movimento',
    };
  }
  if (ln.includes('submetralhadora')) {
    return {
      capacity: 20,
      ammoType: 'balas_curtas',
      ammoLabel: 'Balas curtas',
      reloadAction: 'movimento',
    };
  }
  if (ln.includes('fuzil de caça') || ln.includes('fuzil de caca')) {
    return {
      capacity: 4,
      ammoType: 'balas_longas',
      ammoLabel: 'Balas longas',
      reloadAction: 'movimento',
    };
  }
  if (ln.includes('fuzil de assalto')) {
    return {
      capacity: 30,
      ammoType: 'balas_longas',
      ammoLabel: 'Balas longas',
      reloadAction: 'movimento',
    };
  }
  if (ln.includes('fuzil de precisão') || ln.includes('fuzil de precisao') || ln.includes('sniper')) {
    return {
      capacity: 1,
      ammoType: 'balas_longas',
      ammoLabel: 'Balas longas',
      reloadAction: 'movimento',
    };
  }
  if (ln.includes('metralhadora')) {
    return {
      capacity: 50,
      ammoType: 'balas_longas',
      ammoLabel: 'Balas longas',
      reloadAction: 'movimento',
    };
  }
  if (ln.includes('lança-chamas') || ln.includes('lanca-chamas')) {
    return {
      capacity: 20,
      ammoType: 'combustivel',
      ammoLabel: 'Combustível',
      reloadAction: 'movimento',
    };
  }
  if (ln.includes('bazuca') || ln.includes('lança-foguetes') || ln.includes('lanca-foguetes')) {
    return {
      capacity: 1,
      ammoType: 'foguete',
      ammoLabel: 'Foguete',
      reloadAction: 'movimento',
    };
  }
  if (ln.includes('besta') || ln.includes('balestra')) {
    return {
      capacity: 1,
      ammoType: 'flechas',
      ammoLabel: 'Flechas / Virotes',
      reloadAction: 'movimento',
      supportsCrossbowFastLoader: true,
    };
  }
  if (ln.includes('arco')) {
    return {
      capacity: null,
      ammoType: 'flechas',
      ammoLabel: 'Flechas',
      reloadAction: 'livre',
    };
  }
  return null;
}

export function getAmmoPackageTotalRemaining(item: RPGItem, kind: OrdemAmmoKind): number {
  const perPkg = kind === 'foguete' ? 1 : AMMO_PACKAGE_ATTACKS;
  const qty = Math.max(0, Number(item.quantity || 0));
  if (qty === 0) return 0;
  const currentOpen =
    typeof item.currentAmmo === 'number'
      ? Math.max(0, Math.min(perPkg, item.currentAmmo))
      : perPkg;
  return currentOpen + (qty - 1) * perPkg;
}

export function getAvailableAmmoInInventoryForKind(
  inventory: RPGItem[],
  kind: OrdemAmmoKind
): number {
  if (kind === 'internal' || kind === 'self_pack') return 0;
  return inventory.reduce((sum, it) => {
    const pkgKind = inferOrdemAmmoPackageKind(it);
    if (pkgKind !== kind) return sum;
    return sum + getAmmoPackageTotalRemaining(it, kind);
  }, 0);
}

export function getWeaponAvailableShots(
  inventory: RPGItem[],
  weaponItem: RPGItem
): { current: number; capacity: number | null; spec: OrdemWeaponAmmoSpec | null } {
  const spec = getOrdemWeaponAmmoSpec(weaponItem);
  if (!spec) return { current: Infinity, capacity: null, spec: null };
  if (spec.capacity === null) {
    // Arco / Arco Composto: consome diretamente do pacote de flechas na mochila
    const totalArrows = getAvailableAmmoInInventoryForKind(inventory, spec.ammoType);
    return { current: totalArrows, capacity: null, spec };
  }
  const current =
    typeof weaponItem.currentAmmo === 'number'
      ? Math.max(0, weaponItem.currentAmmo)
      : spec.capacity;
  return { current, capacity: spec.capacity, spec };
}

export function getEffectiveReloadActionLabel(
  weapon: RPGItem,
  abilities: CharacterAbility[] = []
): string {
  const spec = getOrdemWeaponAmmoSpec(weapon);
  if (!spec || spec.capacity === null) return 'Livre';
  const hasCarregadorRapido = (weapon.modifications || []).includes('sah-mod-carregador-rapido');
  const hasSaqueRapido = abilities.some(
    (ab) =>
      ab.isActive !== false &&
      (ab.id.toLowerCase().includes('saque-rapido') ||
        ab.name.toLowerCase().includes('saque rápido') ||
        ab.name.toLowerCase().includes('saque rapido'))
  );

  if (spec.supportsCrossbowFastLoader) {
    if (hasCarregadorRapido) {
      const charges = weapon.fastLoaderCharges ?? 5;
      if (charges > 0) {
        return `Livre (${charges}/5 no carregador rápido)`;
      }
      return 'Movimento por virote (carregador rápido vazio)';
    }
    return hasSaqueRapido ? 'Livre (Saque Rápido)' : 'Movimento';
  }

  if (hasCarregadorRapido) {
    return 'Livre (1×/rodada — Carregador Rápido)';
  }
  if (hasSaqueRapido) {
    return 'Livre (Saque Rápido)';
  }
  return spec.reloadAction === 'livre' ? 'Livre' : 'Movimento';
}

function deductAmmoPackages(
  inventory: RPGItem[],
  kind: OrdemAmmoKind,
  needed: number
): { inventory: RPGItem[]; pulled: number } {
  const perPkg = kind === 'foguete' ? 1 : AMMO_PACKAGE_ATTACKS;
  let remainingToPull = Math.max(0, needed);
  let pulledTotal = 0;
  const nextInventory: RPGItem[] = [];

  for (const it of inventory) {
    if (remainingToPull <= 0 || inferOrdemAmmoPackageKind(it) !== kind) {
      nextInventory.push(it);
      continue;
    }
    let qty = Math.max(0, Number(it.quantity || 0));
    let open =
      typeof it.currentAmmo === 'number'
        ? Math.max(0, Math.min(perPkg, it.currentAmmo))
        : perPkg;

    while (remainingToPull > 0 && qty > 0) {
      if (open <= 0) {
        qty -= 1;
        open = qty > 0 ? perPkg : 0;
        continue;
      }
      const take = Math.min(open, remainingToPull);
      open -= take;
      remainingToPull -= take;
      pulledTotal += take;
      if (open === 0) {
        qty -= 1;
        open = qty > 0 ? perPkg : 0;
      }
    }

    if (qty > 0) {
      nextInventory.push({
        ...it,
        quantity: qty,
        currentAmmo: open,
      });
    }
  }

  return { inventory: nextInventory, pulled: pulledTotal };
}

export function consumeWeaponAmmoOnAttack(
  inventory: RPGItem[],
  weaponItemId: string,
  roundsSpent = 1
): {
  ok: boolean;
  inventory: RPGItem[];
  remainingAfter: number;
  reason?: string;
} {
  const weapon = inventory.find((i) => i.id === weaponItemId);
  if (!weapon) return { ok: true, inventory, remainingAfter: Infinity };
  const spec = getOrdemWeaponAmmoSpec(weapon);
  if (!spec) return { ok: true, inventory, remainingAfter: Infinity };

  const cost = Math.max(1, Math.trunc(roundsSpent));

  // Arco / Arco Composto: consome direto das flechas na mochila
  if (spec.capacity === null) {
    const avail = getAvailableAmmoInInventoryForKind(inventory, spec.ammoType);
    if (avail < cost) {
      return {
        ok: false,
        inventory,
        remainingAfter: avail,
        reason: `Sem ${spec.ammoLabel.toLowerCase()} disponíveis na mochila (${avail}/${cost}).`,
      };
    }
    const { inventory: after } = deductAmmoPackages(inventory, spec.ammoType, cost);
    return {
      ok: true,
      inventory: after,
      remainingAfter: avail - cost,
    };
  }

  const current =
    typeof weapon.currentAmmo === 'number' ? weapon.currentAmmo : spec.capacity;
  if (current < cost) {
    return {
      ok: false,
      inventory,
      remainingAfter: current,
      reason:
        current === 0
          ? `${weapon.name} está sem munição (${current}/${spec.capacity}). Recarregue antes de disparar.`
          : `${weapon.name} tem apenas ${current} disparo(s) restantes (precisa de ${cost}).`,
    };
  }

  const remainingAfter = current - cost;
  const nextInventory = inventory.map((it) =>
    it.id === weaponItemId ? { ...it, currentAmmo: remainingAfter } : it
  );
  return { ok: true, inventory: nextInventory, remainingAfter };
}

export function reloadWeaponFromInventory(
  inventory: RPGItem[],
  weaponItemId: string,
  options?: { freeWithoutPackage?: boolean }
): {
  ok: boolean;
  inventory: RPGItem[];
  reloadedAmount: number;
  currentAfter: number;
  reason?: string;
} {
  const weapon = inventory.find((i) => i.id === weaponItemId);
  if (!weapon) {
    return { ok: false, inventory, reloadedAmount: 0, currentAfter: 0, reason: 'Arma não encontrada.' };
  }
  const spec = getOrdemWeaponAmmoSpec(weapon);
  if (!spec || spec.capacity === null) {
    return { ok: false, inventory, reloadedAmount: 0, currentAfter: 0, reason: 'Esta arma não exige recarga manual.' };
  }

  const current = typeof weapon.currentAmmo === 'number' ? weapon.currentAmmo : spec.capacity;
  const missing = Math.max(0, spec.capacity - current);
  if (missing === 0 && !spec.supportsCrossbowFastLoader) {
    return {
      ok: false,
      inventory,
      reloadedAmount: 0,
      currentAfter: current,
      reason: 'A arma já está com a capacidade máxima.',
    };
  }

  // Shuriken (10 por pacote) ou Pregador (300 pregos) ou recarga cedida pelo Mestre
  if (
    options?.freeWithoutPackage ||
    spec.ammoType === 'internal' ||
    spec.ammoType === 'self_pack'
  ) {
    const nextFast =
      spec.supportsCrossbowFastLoader && (weapon.modifications || []).includes('sah-mod-carregador-rapido')
        ? 5
        : weapon.fastLoaderCharges;
    const nextInv = inventory.map((it) =>
      it.id === weaponItemId
        ? {
            ...it,
            currentAmmo: spec.capacity!,
            ...(nextFast !== undefined ? { fastLoaderCharges: nextFast } : {}),
          }
        : it
    );
    return {
      ok: true,
      inventory: nextInv,
      reloadedAmount: missing,
      currentAfter: spec.capacity,
    };
  }

  const avail = getAvailableAmmoInInventoryForKind(inventory, spec.ammoType);
  if (avail <= 0) {
    return {
      ok: false,
      inventory,
      reloadedAmount: 0,
      currentAfter: current,
      reason: `Nenhum pacote de ${spec.ammoLabel} disponível na mochila.`,
    };
  }

  // Besta/Balestra com Carregador Rápido: se estava carregando o carregador rápido (5 virotes), puxa até 5 se solicitado ou 1 na arma
  const hasCrossbowFastLoader =
    spec.supportsCrossbowFastLoader && (weapon.modifications || []).includes('sah-mod-carregador-rapido');
  if (hasCrossbowFastLoader && (weapon.fastLoaderCharges ?? 5) > 0 && current === 0) {
    const currentFast = weapon.fastLoaderCharges ?? 5;
    const pulledPkg = deductAmmoPackages(inventory, spec.ammoType, 1);
    const nextInv = pulledPkg.inventory.map((it) =>
      it.id === weaponItemId
        ? { ...it, currentAmmo: 1, fastLoaderCharges: Math.max(0, currentFast - 1) }
        : it
    );
    return {
      ok: true,
      inventory: nextInv,
      reloadedAmount: pulledPkg.pulled,
      currentAfter: 1,
    };
  }

  if (missing === 0) {
    return {
      ok: false,
      inventory,
      reloadedAmount: 0,
      currentAfter: current,
      reason: 'A arma já está carregada.',
    };
  }

  const { inventory: afterDeduct, pulled } = deductAmmoPackages(inventory, spec.ammoType, missing);
  const currentAfter = current + pulled;
  const nextInv = afterDeduct.map((it) =>
    it.id === weaponItemId ? { ...it, currentAmmo: currentAfter } : it
  );
  return {
    ok: pulled > 0,
    inventory: nextInv,
    reloadedAmount: pulled,
    currentAfter,
  };
}

// ============================================================================
// 3. Duração de Baterias (SaH Cap. 1, p. 39)
// ============================================================================

export const BATTERY_DIE_STEPS = [12, 10, 8, 6, 4] as const;

export function resolveBatterySceneUse(
  item: RPGItem,
  rolledValue?: number
): {
  ok: boolean;
  roll: number;
  usedDie: number;
  depleted: boolean;
  nextDie: 12 | 10 | 8 | 6 | 4 | 0;
  nextHalfStep: boolean;
  updatedItem: RPGItem;
} {
  const currentDie = (item.batteryDie ?? 12) as 12 | 10 | 8 | 6 | 4 | 0;
  if (currentDie === 0) {
    return {
      ok: false,
      roll: 0,
      usedDie: 0,
      depleted: true,
      nextDie: 0,
      nextHalfStep: false,
      updatedItem: item,
    };
  }

  const roll =
    typeof rolledValue === 'number'
      ? rolledValue
      : Math.floor(Math.random() * currentDie) + 1;

  if (roll === 1) {
    const updatedItem: RPGItem = {
      ...item,
      batteryDie: 0,
      batteryPotenteHalfStep: false,
    };
    return {
      ok: true,
      roll,
      usedDie: currentDie,
      depleted: true,
      nextDie: 0,
      nextHalfStep: false,
      updatedItem,
    };
  }

  const hasBateriaPotente = (item.modifications || []).includes('sah-mod-bateria-potente');
  let nextDie: 12 | 10 | 8 | 6 | 4 = currentDie;
  let nextHalfStep = false;

  if (hasBateriaPotente && !item.batteryPotenteHalfStep) {
    nextDie = currentDie;
    nextHalfStep = true;
  } else {
    const idx = BATTERY_DIE_STEPS.indexOf(currentDie);
    nextDie = idx >= 0 && idx < BATTERY_DIE_STEPS.length - 1 ? BATTERY_DIE_STEPS[idx + 1] : 4;
    nextHalfStep = false;
  }

  const updatedItem: RPGItem = {
    ...item,
    batteryDie: nextDie,
    batteryPotenteHalfStep: nextHalfStep,
  };

  return {
    ok: true,
    roll,
    usedDie: currentDie,
    depleted: false,
    nextDie,
    nextHalfStep,
    updatedItem,
  };
}

export function rechargeBatteryItem(item: RPGItem): RPGItem {
  return {
    ...item,
    batteryDie: 12,
    batteryPotenteHalfStep: false,
  };
}

// ============================================================================
// 4. Limite de 4 Itens Vestidos (SaH Cap. 1, p. 43)
// ============================================================================

/**
 * Identifica itens vestidos que fornecem benefício mecânico simultâneo na regra opcional
 * "Limite de 4 Itens Vestidos" (SaH p. 43): proteções, vestimentas, bandoleiras, coldres,
 * braçadeiras, aplicadores, óculos, máscaras e itens amaldiçoados/paranormais vestidos.
 */
export function isOrdemWornBenefitItem(
  item: Pick<
    RPGItem,
    'name' | 'description' | 'isEquipped' | 'itemKind' | 'accessoryConfig' | 'modifiers' | 'curses' | 'isCursedSpecial'
  >
): boolean {
  if (!item.isEquipped) return false;
  const ln = (item.name || '').toLowerCase();
  const kind = item.itemKind;

  // Armas, escudos, munições, explosivos e utensílios comuns (empunhados) não são itens vestidos
  if (
    kind === 'weapon_melee' ||
    kind === 'weapon_ranged' ||
    kind === 'weapon_firearm' ||
    kind === 'shield' ||
    kind === 'ammo' ||
    kind === 'explosive'
  ) {
    return false;
  }

  if (kind === 'protection_light' || kind === 'protection_heavy') return true;
  if (ln.includes('proteção leve') || ln.includes('protecao leve') || ln.includes('proteção pesada') || ln.includes('protecao pesada')) {
    return true;
  }

  // Vestimentas e trajes vestidos
  if (
    item.accessoryConfig?.accessoryType === 'vestimenta' ||
    ln.includes('vestimenta') ||
    ln.includes('traje de mergulho') ||
    ln.includes('traje espacial') ||
    ln.includes('traje hazmat') ||
    ln.includes('medidor de condição vertebral') ||
    ln.includes('medidor de condicao vertebral')
  ) {
    return true;
  }

  // Acessório configurado explicitamente como utensílio (empunhado), salvo itens explicitamente vestidos
  if (item.accessoryConfig?.accessoryType === 'utensilio' && !ln.includes('óculos') && !ln.includes('oculos') && !ln.includes('amuleto')) {
    return false;
  }

  // Itens operacionais / paranormais / amaldiçoados vestidos descritos nos livros
  if (
    ln.includes('bandoleira') ||
    ln.includes('coldre') ||
    ln.includes('braçadeira reforçada') ||
    ln.includes('bracadeira reforcada') ||
    ln.includes('aplicador de medicamentos') ||
    ln.includes('óculos') ||
    ln.includes('oculos') ||
    ln.includes('máscara') ||
    ln.includes('mascara') ||
    ln.includes('casaco de lodo') ||
    ln.includes('jaqueta de veríssimo') ||
    ln.includes('jaqueta de verissimo') ||
    ln.includes('retalho tenebroso') ||
    ln.includes('coroa de espinhos') ||
    ln.includes('pé de morto') ||
    ln.includes('pe de morto') ||
    ln.includes('amuleto sagrado') ||
    ln.includes('manto') ||
    ln.includes('capacete') ||
    ln.includes('botas') ||
    ln.includes('luvas')
  ) {
    return true;
  }

  // Qualquer outro acessório/paranormal/operacional vestido se não for empunhado nem consumível com modificador positivo ou maldição
  const isHandheldOnly =
    ln.includes('escudo') ||
    ln.includes('celular') ||
    ln.includes('notebook') ||
    ln.includes('tablet') ||
    ln.includes('lanterna') ||
    ln.includes('utensílio') ||
    ln.includes('utensilio') ||
    ln.includes('chave de fenda') ||
    ln.includes('kit ') ||
    ln.includes('manual ') ||
    ln.includes('câmera') ||
    ln.includes('camera') ||
    ln.includes('medidor de estabilidade') ||
    ln.includes('scanner') ||
    ln.includes('escuta') ||
    ln.includes('emissor') ||
    ln.includes('amarras') ||
    ln.includes('componentes ritual');
  if (isHandheldOnly) return false;

  return Boolean(
    (item.curses && item.curses.length > 0) ||
      (item.modifiers && item.modifiers.length > 0)
  );
}
