import {
  AMMO_PACKAGE_ATTACKS,
  consumeWeaponAmmoOnAttack,
  getAmmoPackageTotalRemaining,
  getEffectiveReloadActionLabel,
  getWeaponAvailableShots,
  inferOrdemAmmoPackageKind,
  isOrdemElectricItem,
  rechargeBatteryItem,
  reloadWeaponFromInventory,
  resolveBatterySceneUse,
  type CharacterAbility,
  type RPGItem,
} from '@totalrpg/shared';
import { Icon } from '../ui/Icon';

interface WeaponAmmoCounterBarProps {
  weaponItem: RPGItem;
  inventory: RPGItem[];
  abilities: CharacterAbility[];
  compact?: boolean;
  onUpdateInventory: (nextInv: RPGItem[]) => void;
  onFeedback?: (msg: string) => void;
}

export function WeaponAmmoCounterBar({
  weaponItem,
  inventory,
  abilities,
  compact = false,
  onUpdateInventory,
  onFeedback,
}: WeaponAmmoCounterBarProps) {
  const { current, capacity, spec } = getWeaponAvailableShots(inventory, weaponItem);
  if (!spec) return null;

  const reloadLabel = getEffectiveReloadActionLabel(weaponItem, abilities);

  if (capacity === null) {
    return (
      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-zinc-950 border border-amber-700/50 text-[11px] font-mono text-amber-200">
        <Icon name="target" size={12} />
        <span>
          {spec.ammoLabel}: <strong className={current === 0 ? 'text-red-400' : 'text-emerald-300'}>{current}</strong>
        </span>
      </div>
    );
  }

  const adjustDirect = (delta: number) => {
    if (delta < 0) {
      const res = consumeWeaponAmmoOnAttack(inventory, weaponItem.id, Math.abs(delta));
      if (!res.ok) {
        onFeedback?.(res.reason || 'Sem munição suficiente.');
        return;
      }
      onUpdateInventory(res.inventory);
      return;
    }
    const nextVal = Math.min(capacity, current + delta);
    onUpdateInventory(
      inventory.map((it) => (it.id === weaponItem.id ? { ...it, currentAmmo: nextVal } : it))
    );
  };

  const handleReload = (freeWithoutPackage = false) => {
    const res = reloadWeaponFromInventory(inventory, weaponItem.id, { freeWithoutPackage });
    if (!res.ok) {
      onFeedback?.(res.reason || 'Não foi possível recarregar.');
      return;
    }
    onUpdateInventory(res.inventory);
    onFeedback?.(
      `${weaponItem.name} recarregada (${res.currentAfter}/${capacity}) • Ação: ${reloadLabel}.`
    );
  };

  return (
    <div
      className={`flex flex-wrap items-center gap-1.5 rounded border border-amber-700/50 bg-zinc-950 ${
        compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
      }`}
    >
      <span className="font-mono font-bold text-amber-200 flex items-center gap-1">
        <Icon name="target" size={12} />
        Munição:{' '}
        <strong className={current === 0 ? 'text-red-400' : 'text-emerald-300'}>
          {current}/{capacity}
        </strong>
      </span>
      <button
        type="button"
        disabled={current <= 0}
        onClick={() => adjustDirect(-1)}
        title="Descontar 1 disparo manualmente"
        className="px-1.5 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 border border-zinc-700 text-zinc-200 font-mono text-[10px] cursor-pointer"
      >
        -1
      </button>
      <button
        type="button"
        disabled={current >= capacity}
        onClick={() => adjustDirect(1)}
        title="Adicionar 1 disparo manualmente"
        className="px-1.5 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 border border-zinc-700 text-zinc-200 font-mono text-[10px] cursor-pointer"
      >
        +1
      </button>
      {current < capacity && (
        <>
          <button
            type="button"
            onClick={() => handleReload(false)}
            title={`Recarregar consumindo pacote de ${spec.ammoLabel} na mochila (Ação: ${reloadLabel})`}
            className="px-2 py-0.5 rounded bg-amber-900/70 hover:bg-amber-700 border border-amber-600/80 text-amber-100 font-bold text-[10px] transition cursor-pointer"
          >
            Recarregar ({reloadLabel.split(' ')[0]})
          </button>
          <button
            type="button"
            onClick={() => handleReload(true)}
            title="Encher carregador sem consumir pacote da mochila (decisão do Mestre)"
            className="px-1.5 py-0.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-400 hover:text-zinc-200 text-[10px] cursor-pointer"
          >
            Avulso
          </button>
        </>
      )}
    </div>
  );
}

export function AmmoPackageCounterBadge({ item }: { item: RPGItem }) {
  const pkgKind = inferOrdemAmmoPackageKind(item);
  if (!pkgKind || pkgKind === 'foguete') return null;
  const openShots =
    typeof item.currentAmmo === 'number'
      ? Math.max(0, Math.min(AMMO_PACKAGE_ATTACKS, item.currentAmmo))
      : AMMO_PACKAGE_ATTACKS;
  const total = getAmmoPackageTotalRemaining(item, pkgKind);
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-950 border border-amber-700/50 text-[11px] font-mono text-amber-200">
      Pacote aberto: <strong>{openShots}/{AMMO_PACKAGE_ATTACKS}</strong> • Total: <strong>{total}</strong>
    </span>
  );
}

interface ElectricBatteryControlProps {
  item: RPGItem;
  onUpdateItem: (updated: RPGItem) => void;
  onFeedback: (msg: string) => void;
  onRollBatteryDie: (label: string, dieSides: number, rolledValue: number) => void;
}

export function ElectricBatteryControl({
  item,
  onUpdateItem,
  onFeedback,
  onRollBatteryDie,
}: ElectricBatteryControlProps) {
  if (!isOrdemElectricItem(item)) return null;
  const currentDie = (item.batteryDie ?? 12) as 12 | 10 | 8 | 6 | 4 | 0;
  const isDepleted = currentDie === 0;
  const hasBateriaPotente = (item.modifications || []).includes('sah-mod-bateria-potente');

  const handleUseInScene = () => {
    const res = resolveBatterySceneUse(item);
    if (!res.ok) {
      onFeedback(`${item.name}: bateria esgotada. Recarregue antes de usar novamente.`);
      return;
    }
    onUpdateItem(res.updatedItem);
    onRollBatteryDie(`Bateria (${item.name})`, res.usedDie, res.roll);
    if (res.depleted) {
      onFeedback(
        `${item.name} (1d${res.usedDie} = 1): bateria ESGOTADA até ser recarregada!`
      );
    } else {
      const stepNote =
        res.nextHalfStep
          ? `mantém d${res.nextDie} (Bateria Potente: 1/2 usos neste passo)`
          : res.nextDie < res.usedDie
          ? `desce para d${res.nextDie}`
          : `mantém mínimo d4`;
      onFeedback(`${item.name} (1d${res.usedDie} = ${res.roll}): bateria ativa — ${stepNote}.`);
    }
  };

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5 px-2 py-1 rounded bg-zinc-950 border border-cyan-700/60 text-[11px]">
      <span className={`font-mono font-bold flex items-center gap-1 ${isDepleted ? 'text-red-400' : 'text-cyan-200'}`}>
        <Icon name="zap" size={12} />
        Bateria: {isDepleted ? 'Esgotada (0)' : `d${currentDie}`}
        {hasBateriaPotente && !isDepleted && (
          <span className="text-[10px] text-emerald-300 font-normal">
            (Potente{item.batteryPotenteHalfStep ? ' • 1/2' : ''})
          </span>
        )}
      </span>
      <button
        type="button"
        disabled={isDepleted}
        onClick={handleUseInScene}
        title="Rolar dado de bateria no 1º uso desta cena (SaH p. 39)"
        className="px-2 py-0.5 rounded bg-cyan-900/70 hover:bg-cyan-700 disabled:opacity-40 border border-cyan-500/70 text-cyan-100 font-bold text-[10px] transition cursor-pointer"
      >
        Usar na Cena ({isDepleted ? '—' : `1d${currentDie}`})
      </button>
      {(isDepleted || currentDie < 12 || item.batteryPotenteHalfStep) && (
        <button
          type="button"
          onClick={() => {
            onUpdateItem(rechargeBatteryItem(item));
            onFeedback(`${item.name}: bateria recarregada para d12.`);
          }}
          title="Recarregar bateria de volta para d12"
          className="px-2 py-0.5 rounded bg-zinc-900 hover:bg-emerald-800 border border-emerald-700/70 text-emerald-300 font-bold text-[10px] transition cursor-pointer"
        >
          Recarregar (→ d12)
        </button>
      )}
    </div>
  );
}
