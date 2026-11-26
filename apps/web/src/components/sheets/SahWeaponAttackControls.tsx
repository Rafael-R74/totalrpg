import { useMemo, useState } from 'react';
import {
  CharacterAbility,
  PreparedAttack,
  RPGItem,
  SceneEffect,
  classifyOrdemWeapon,
  hasPancadaForteActive,
} from '@totalrpg/shared';
import { Icon } from '../ui/Icon';

/**
 * Controles modulares de combate para as armas e habilidades do suplemento
 * Sobrevivendo ao Horror v1.3 (Cap. 1, p. 31-38):
 * - Espingarda de Cano Duplo (2 Canos: 6d6 • -1d20)
 * - Pistola Pesada (2 Mãos: anula -1d20 de recuo)
 * - Baioneta (Fixada em Fuzil: 1d6 Ágil; fuzil hospedeiro sofre -1d20 à distância)
 * - Faca Tática (Contra-Ataque +2 Atq; Sacrificar no Bloqueio -2 PE → +20 RD)
 * - Shuriken (Veterano em Pontaria: Ataque Extra -1 PE)
 * - Pregador Pneumático (conta como arma de fogo para poderes)
 * - Pancada Forte (Sobrevivente Durão Estágio 4: -1 PE → +1d20 no ataque)
 */

export interface SahAttackResolution {
  countsAsFirearmForPowers: boolean;
  effectiveAgile: boolean;
  overrideDamageSides?: number;
  extraDamageDiceCount: number;
  attackDiceDelta: number;
  attackBonusDelta: number;
  extraAttackPeCost: number;
  attackSuffixes: string[];
  damageSuffixes: string[];
  hasAttachedBayonet: boolean;
  canShurikenExtraAttack: boolean;
  isCanoDuplo: boolean;
  isCanoDuploActive: boolean;
  isPistolaPesada: boolean;
  isTwoHandPistolaActive: boolean;
  isBaioneta: boolean;
  isBaionetaFixedActive: boolean;
  fixedHostId: string;
  isFacaTatica: boolean;
  isContraAtaqueFacaActive: boolean;
  canUsePancadaForte: boolean;
  isPancadaForteArmed: boolean;
  clearOneShotAfterAttack: () => void;
}

export function useSahWeaponAttackState(
  combatAttacks: PreparedAttack[],
  inventory: RPGItem[],
  abilities: CharacterAbility[]
) {
  const [canoDuploByAttackId, setCanoDuploByAttackId] = useState<Record<string, boolean>>({});
  const [twoHandPistolaByAttackId, setTwoHandPistolaByAttackId] = useState<Record<string, boolean>>({});
  const [baionetaFixedHostByAttackId, setBaionetaFixedHostByAttackId] = useState<Record<string, string>>({});
  const [contraAtaqueFacaByAttackId, setContraAtaqueFacaByAttackId] = useState<Record<string, boolean>>({});
  const [pancadaForteByAttackId, setPancadaForteByAttackId] = useState<Record<string, boolean>>({});

  const hasPancadaForte = useMemo(() => hasPancadaForteActive(abilities), [abilities]);

  const twoHandedFirearmAttacks = useMemo(
    () =>
      combatAttacks.filter((a) => {
        const ln = a.name.toLowerCase();
        const linked =
          (a.linkedItemId ? inventory.find((it) => it.id === a.linkedItemId) : undefined) ||
          inventory.find((it) => it.name.toLowerCase() === ln);
        const d = (linked?.description || '').toLowerCase();
        const cls = classifyOrdemWeapon(
          a.name,
          d,
          a.isFirearm,
          a.damageType,
          Boolean(a.isUnarmed)
        );
        if (!cls.isFirearm) return false;
        return (
          ln.includes('duas mãos') ||
          ln.includes('duas maos') ||
          d.includes('duas mãos') ||
          d.includes('duas maos') ||
          ln.includes('fuzil') ||
          ln.includes('espingarda') ||
          ln.includes('carabina') ||
          ln.includes('rifle') ||
          ln.includes('sniper') ||
          ln.includes('metralhadora') ||
          ln.includes('bazuca') ||
          ln.includes('lança-chamas') ||
          ln.includes('lanca-chamas')
        );
      }),
    [combatAttacks, inventory]
  );

  const attachedBayonetHostIds = useMemo(
    () =>
      new Set(
        Object.entries(baionetaFixedHostByAttackId)
          .filter(([bId, hostId]) => Boolean(hostId) && combatAttacks.some((ca) => ca.id === bId))
          .map(([, hostId]) => hostId)
      ),
    [baionetaFixedHostByAttackId, combatAttacks]
  );

  function resolveForAttack(opts: {
    atk: PreparedAttack;
    isOrdemSystem: boolean;
    isFirearm: boolean;
    isRanged: boolean;
    baseAgile: boolean;
    rawDamageSides: number;
    pontariaDegree: number;
  }): SahAttackResolution {
    const { atk, isOrdemSystem, isFirearm, isRanged, baseAgile, rawDamageSides, pontariaDegree } = opts;
    const lowerAtkName = atk.name.toLowerCase();
    const isCanoDuplo =
      lowerAtkName.includes('espingarda de cano duplo') || lowerAtkName.includes('cano duplo');
    const isPistolaPesada = lowerAtkName.includes('pistola pesada');
    const isBaioneta = lowerAtkName.includes('baioneta');
    const isFacaTatica =
      lowerAtkName.includes('faca tática') || lowerAtkName.includes('faca tatica');
    const isShuriken = lowerAtkName.includes('shuriken');
    const isPregadorPneumatico =
      lowerAtkName.includes('pregador pneumático') || lowerAtkName.includes('pregador pneumatico');

    const countsAsFirearmForPowers = isFirearm || isPregadorPneumatico;
    const isCanoDuploActive = Boolean(isOrdemSystem && isCanoDuplo && canoDuploByAttackId[atk.id]);
    const isTwoHandPistolaActive = Boolean(
      isOrdemSystem && isPistolaPesada && twoHandPistolaByAttackId[atk.id]
    );
    const fixedHostId = baionetaFixedHostByAttackId[atk.id] || '';
    const isBaionetaFixedActive = Boolean(isOrdemSystem && isBaioneta && fixedHostId);
    const hasAttachedBayonet = Boolean(
      isOrdemSystem && isFirearm && attachedBayonetHostIds.has(atk.id)
    );
    const isContraAtaqueFacaActive = Boolean(
      isOrdemSystem && isFacaTatica && contraAtaqueFacaByAttackId[atk.id]
    );
    const canUsePancadaForte = Boolean(isOrdemSystem && hasPancadaForte);
    const isPancadaForteArmed = Boolean(canUsePancadaForte && pancadaForteByAttackId[atk.id]);

    const attackSuffixes: string[] = [];
    const damageSuffixes: string[] = [];

    if (isCanoDuploActive) {
      attackSuffixes.push('2 Canos (6d6 • -1d20)');
      damageSuffixes.push('2 Canos');
    }
    if (isOrdemSystem && isPistolaPesada && !isTwoHandPistolaActive) {
      attackSuffixes.push('Recuo 1 Mão (-1d20)');
    }
    if (isBaionetaFixedActive) {
      attackSuffixes.push('Fixada em Fuzil (1d6 Ágil)');
    }
    if (hasAttachedBayonet && isRanged) {
      attackSuffixes.push('Baioneta Fixada (-1d20)');
    }
    if (isContraAtaqueFacaActive) {
      attackSuffixes.push('Contra-Ataque (+2 Atq)');
    }
    if (isPancadaForteArmed) {
      attackSuffixes.push('Pancada Forte (+1d20 • -1 PE)');
    }

    const attackDiceDelta =
      (isCanoDuploActive ? -1 : 0) +
      (isOrdemSystem && isPistolaPesada && !isTwoHandPistolaActive ? -1 : 0) +
      (isOrdemSystem && isRanged && hasAttachedBayonet ? -1 : 0) +
      (isPancadaForteArmed ? 1 : 0);

    return {
      countsAsFirearmForPowers,
      effectiveAgile: baseAgile || isBaionetaFixedActive,
      overrideDamageSides: isBaionetaFixedActive && rawDamageSides === 4 ? 6 : undefined,
      extraDamageDiceCount: isCanoDuploActive ? 2 : 0,
      attackDiceDelta,
      attackBonusDelta: isContraAtaqueFacaActive ? 2 : 0,
      extraAttackPeCost: isPancadaForteArmed ? 1 : 0,
      attackSuffixes,
      damageSuffixes,
      hasAttachedBayonet,
      canShurikenExtraAttack: Boolean(isOrdemSystem && isShuriken && pontariaDegree >= 10),
      isCanoDuplo,
      isCanoDuploActive,
      isPistolaPesada,
      isTwoHandPistolaActive,
      isBaioneta,
      isBaionetaFixedActive,
      fixedHostId,
      isFacaTatica,
      isContraAtaqueFacaActive,
      canUsePancadaForte,
      isPancadaForteArmed,
      clearOneShotAfterAttack: () => {
        if (isPancadaForteArmed) {
          setPancadaForteByAttackId((prev) => ({ ...prev, [atk.id]: false }));
        }
      },
    };
  }

  return {
    twoHandedFirearmAttacks,
    resolveForAttack,
    toggleCanoDuplo: (atkId: string) =>
      setCanoDuploByAttackId((prev) => ({ ...prev, [atkId]: !prev[atkId] })),
    toggleTwoHandPistola: (atkId: string) =>
      setTwoHandPistolaByAttackId((prev) => ({ ...prev, [atkId]: !prev[atkId] })),
    toggleBaionetaFixed: (atkId: string) =>
      setBaionetaFixedHostByAttackId((prev) => ({
        ...prev,
        [atkId]: prev[atkId] ? '' : twoHandedFirearmAttacks[0]?.id || '__generic__',
      })),
    setBaionetaHost: (atkId: string, hostId: string) =>
      setBaionetaFixedHostByAttackId((prev) => ({ ...prev, [atkId]: hostId })),
    toggleContraAtaqueFaca: (atkId: string) =>
      setContraAtaqueFacaByAttackId((prev) => ({ ...prev, [atkId]: !prev[atkId] })),
    togglePancadaForte: (atkId: string) =>
      setPancadaForteByAttackId((prev) => ({ ...prev, [atkId]: !prev[atkId] })),
  };
}

export function SahWeaponBadges({ hasAttachedBayonet }: { hasAttachedBayonet: boolean }) {
  if (!hasAttachedBayonet) return null;
  return (
    <span
      className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-950 text-amber-200 border border-amber-700"
      title="Baioneta fixada nesta arma de fogo de duas mãos: ataques à distância com ela sofrem -1d20 (SaH p. 37)"
    >
      <Icon name="warning" /> Baioneta Fixada (-1d20 Atq)
    </span>
  );
}

export interface SahWeaponActionButtonsProps {
  isOrdemSystem: boolean;
  atk: PreparedAttack;
  invMatch?: RPGItem;
  attacks: PreparedAttack[];
  inventory: RPGItem[];
  res: SahAttackResolution;
  twoHandedFirearmAttacks: PreparedAttack[];
  onToggleCanoDuplo: () => void;
  onToggleTwoHandPistola: () => void;
  onToggleBaionetaFixed: () => void;
  onChangeBaionetaHost: (hostId: string) => void;
  onToggleContraAtaqueFaca: () => void;
  onTogglePancadaForte: () => void;
  onSpendResource: (amount: number, extraSceneEffect?: SceneEffect) => boolean;
  onUpdateInventory: (inventory: RPGItem[]) => void;
  onUpdateAttacks: (attacks: PreparedAttack[]) => void;
  onFeedback: (msg: string) => void;
}

export function SahWeaponActionButtons({
  isOrdemSystem,
  atk,
  invMatch,
  attacks,
  inventory,
  res,
  twoHandedFirearmAttacks,
  onToggleCanoDuplo,
  onToggleTwoHandPistola,
  onToggleBaionetaFixed,
  onChangeBaionetaHost,
  onToggleContraAtaqueFaca,
  onTogglePancadaForte,
  onSpendResource,
  onUpdateInventory,
  onUpdateAttacks,
  onFeedback,
}: SahWeaponActionButtonsProps) {
  if (!isOrdemSystem) return null;

  return (
    <>
      {res.canUsePancadaForte && (
        <button
          type="button"
          onClick={onTogglePancadaForte}
          className={`px-2.5 py-1.5 rounded text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
            res.isPancadaForteArmed
              ? 'bg-red-600 text-white border-red-300 shadow'
              : 'bg-zinc-900 hover:bg-zinc-800 text-red-300 border-red-800/70'
          }`}
          title="Pancada Forte (Sobrevivente Durão Est. 4): gaste 1 PE para somar +1d20 no teste de ataque"
        >
          <input
            type="checkbox"
            checked={res.isPancadaForteArmed}
            readOnly
            className="pointer-events-none accent-red-300 w-3.5 h-3.5"
          />
          <Icon name="zap" /> Pancada Forte (-1 PE → +1d20)
        </button>
      )}

      {res.isCanoDuplo && (
        <button
          type="button"
          onClick={onToggleCanoDuplo}
          className={`px-2.5 py-1.5 rounded text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
            res.isCanoDuploActive
              ? 'bg-orange-600 text-white border-orange-300 shadow'
              : 'bg-zinc-900 hover:bg-zinc-800 text-orange-300 border-orange-800/70'
          }`}
          title="Disparar os dois canos no mesmo alvo: -1d20 no ataque, mas o dano aumenta para 6d6"
        >
          <input
            type="checkbox"
            checked={res.isCanoDuploActive}
            readOnly
            className="pointer-events-none accent-orange-300 w-3.5 h-3.5"
          />
          <Icon name="flame" /> 2 Canos (6d6 • -1d20)
        </button>
      )}

      {res.isPistolaPesada && (
        <button
          type="button"
          onClick={onToggleTwoHandPistola}
          className={`px-2.5 py-1.5 rounded text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
            res.isTwoHandPistolaActive
              ? 'bg-emerald-600 text-white border-emerald-300 shadow'
              : 'bg-zinc-900 hover:bg-zinc-800 text-amber-300 border-amber-800/70'
          }`}
          title="Pistola Pesada impõe -1d20 por recuo; empunhar com as duas mãos anula essa penalidade"
        >
          <input
            type="checkbox"
            checked={res.isTwoHandPistolaActive}
            readOnly
            className="pointer-events-none accent-emerald-300 w-3.5 h-3.5"
          />
          2 Mãos (anula -1d20)
        </button>
      )}

      {res.isBaioneta && (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleBaionetaFixed}
            className={`px-2.5 py-1.5 rounded text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
              res.isBaionetaFixedActive
                ? 'bg-sky-600 text-white border-sky-300 shadow'
                : 'bg-zinc-900 hover:bg-zinc-800 text-sky-300 border-sky-800/70'
            }`}
            title="Ação de movimento: fixa em arma de fogo de duas mãos (baioneta vira 1d6 ágil; a arma de fogo sofre -1d20 à distância)"
          >
            <input
              type="checkbox"
              checked={res.isBaionetaFixedActive}
              readOnly
              className="pointer-events-none accent-sky-300 w-3.5 h-3.5"
            />
            Fixada em Fuzil (1d6 Ágil)
          </button>
          {res.isBaionetaFixedActive && twoHandedFirearmAttacks.length > 1 && (
            <select
              value={res.fixedHostId}
              onChange={(e) => onChangeBaionetaHost(e.target.value)}
              className="px-2 py-1.5 rounded bg-zinc-900 border border-sky-700 text-[11px] text-sky-200"
              title="Escolha em qual arma de fogo de duas mãos a baioneta está fixada"
            >
              {twoHandedFirearmAttacks.map((fa) => (
                <option key={fa.id} value={fa.id}>
                  → {fa.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {res.isFacaTatica && (
        <>
          <button
            type="button"
            onClick={onToggleContraAtaqueFaca}
            className={`px-2.5 py-1.5 rounded text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
              res.isContraAtaqueFacaActive
                ? 'bg-emerald-600 text-white border-emerald-300 shadow'
                : 'bg-zinc-900 hover:bg-zinc-800 text-emerald-300 border-emerald-800/70'
            }`}
            title="Faca Tática (SaH p. 37): fornece +2 no teste de ataque quando usada na reação especial Contra-Ataque"
          >
            <input
              type="checkbox"
              checked={res.isContraAtaqueFacaActive}
              readOnly
              className="pointer-events-none accent-emerald-300 w-3.5 h-3.5"
            />
            Contra-Ataque (+2 Atq)
          </button>
          {invMatch && (
            <button
              type="button"
              onClick={() => {
                if (
                  !onSpendResource(2, {
                    id: 'sah-faca-tatica-block-rd',
                    name: 'Faca Tática Sacrificada (+20 RD no Bloqueio)',
                    source: '1 Bloqueio',
                    description:
                      '+20 na RD da reação Bloquear (remova após resolver o bloqueio).',
                    modifiers: [
                      {
                        id: 'mod-faca-tatica-block',
                        targetType: 'defense',
                        targetKey: 'block_rd',
                        value: 20,
                      },
                    ],
                  })
                ) {
                  return;
                }
                if ((invMatch.quantity || 1) > 1) {
                  onUpdateInventory(
                    inventory.map((i) =>
                      i.id === invMatch.id ? { ...i, quantity: (i.quantity || 1) - 1 } : i
                    )
                  );
                } else {
                  onUpdateInventory(inventory.filter((i) => i.id !== invMatch.id));
                  onUpdateAttacks(attacks.filter((a) => a.id !== atk.id));
                }
                onFeedback(
                  'Faca Tática sacrificada (-2 PE, -1 un.): +20 aplicado na RD de Se Bloquear!'
                );
              }}
              className="px-2.5 py-1.5 rounded text-xs font-bold border bg-zinc-900 hover:bg-amber-800 text-amber-300 border-amber-800/70 transition cursor-pointer flex items-center gap-1"
              title="Na reação Bloquear: gasta 2 PE e sacrifica a faca tática para somar +20 na RD do bloqueio"
            >
              <Icon name="shield" /> Sacrificar (+20 RD Bloq. • -2 PE)
            </button>
          )}
        </>
      )}
    </>
  );
}

export function SahShurikenExtraButton({
  canShow,
  onTrigger,
}: {
  canShow: boolean;
  onTrigger: () => void;
}) {
  if (!canShow) return null;
  return (
    <button
      type="button"
      onClick={onTrigger}
      className="px-2.5 py-1.5 bg-amber-950/70 hover:bg-amber-700 text-amber-200 hover:text-white border border-amber-700 rounded text-xs font-bold transition cursor-pointer"
      title="Veterano em Pontaria (1x/rodada): gasta 1 PE para fazer um ataque adicional de shuriken contra o mesmo alvo com todos os bônus e dano da arma"
    >
      <Icon name="target" /> Ataque Extra (-1 PE)
    </button>
  );
}
