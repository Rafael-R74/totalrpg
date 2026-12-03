import type { ReactNode } from 'react';
import type { MonitorAtmosphere, MonitorDirectorState } from '@totalrpg/shared';
import {
  EFFECT_DEFAULTS,
  EFFECT_LABELS,
  FOG_TINTS,
  PARTICLE_KINDS,
  VIGNETTE_TINTS,
  activeEffects,
  clampIntensity,
  describeAtmosphere,
  effectIntensity,
  type AtmosphereKey,
} from '../monitor/atmosphere';
import { Icon } from '../ui/Icon';
import { SIGIL_COLOR, SIGIL_FONT_FAMILY, useSigilFont } from '../monitor/sigilFont';

interface MonitorAtmosphereControlProps {
  director: MonitorDirectorState;
  onChangeDirector: (updated: MonitorDirectorState) => void;
}

const STEP = 10;

const HINTS: Record<AtmosphereKey, string> = {
  fog: 'Neblina que passa devagar pela cena.',
  rain: 'De garoa a temporal, com relâmpagos opcionais.',
  particles: 'Cinzas com brasas ou neve caindo.',
  vignette: 'Bordas escuras que fecham e pulsam com a tensão.',
  signs: 'Colunas de Sigilos de Conhecimento descendo e subindo, como código na tela.',
  static: 'TV velha: grão, linhas e falhas de imagem.',
};

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`py-1.5 px-2.5 rounded-lg text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
        selected
          ? 'bg-zinc-800 border-zinc-500 text-zinc-100'
          : 'bg-transparent border-zinc-800 text-zinc-400 hover:text-zinc-100'
      }`}
    >
      {children}
    </button>
  );
}

function Dot({ color }: { color: string }) {
  return <span className="w-3 h-3 rounded-full border border-zinc-600" style={{ background: color }} aria-hidden="true" />;
}

/** Controles dos efeitos animados que aparecem sobre a TV dos jogadores. */
export function MonitorAtmosphereControl({ director, onChangeDirector }: MonitorAtmosphereControlProps) {
  const atmosphere: MonitorAtmosphere = director.atmosphere ?? {};
  const anyOn = activeEffects(atmosphere).length > 0;
  const sigilFont = useSigilFont();

  function update<K extends AtmosphereKey>(key: K, patch: Partial<NonNullable<MonitorAtmosphere[K]>>) {
    const current = { ...EFFECT_DEFAULTS[key], ...(atmosphere[key] ?? {}) };
    const next = { ...current, ...patch } as NonNullable<MonitorAtmosphere[K]>;
    next.intensity = clampIntensity(next.intensity);
    onChangeDirector({ ...director, atmosphere: { ...atmosphere, [key]: next } });
  }

  function settingOf<K extends AtmosphereKey>(key: K): NonNullable<MonitorAtmosphere[K]> {
    return { ...EFFECT_DEFAULTS[key], ...(atmosphere[key] ?? {}) } as NonNullable<MonitorAtmosphere[K]>;
  }

  function renderIntensity(key: AtmosphereKey) {
    const value = effectIntensity(atmosphere, key);
    const label = EFFECT_LABELS[key];
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="trpg-btn-secondary trpg-btn-sm"
          onClick={() => update(key, { intensity: value - STEP })}
          disabled={value === 0}
          aria-label={`Diminuir ${label}`}
        >
          −
        </button>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={value}
          onChange={(e) => update(key, { intensity: Number(e.target.value) })}
          className="flex-1 min-w-0 accent-zinc-300 cursor-pointer"
          aria-label={`Intensidade: ${label}`}
        />
        <button
          type="button"
          className="trpg-btn-secondary trpg-btn-sm"
          onClick={() => update(key, { intensity: value + STEP })}
          disabled={value === 100}
          aria-label={`Aumentar ${label}`}
        >
          +
        </button>
      </div>
    );
  }

  function renderOptions(key: AtmosphereKey): ReactNode {
    switch (key) {
      case 'fog': {
        const s = settingOf('fog');
        return (Object.keys(FOG_TINTS) as Array<keyof typeof FOG_TINTS>).map((id) => (
          <Chip key={id} selected={s.tint === id} onClick={() => update('fog', { tint: id })}>
            <Dot color={FOG_TINTS[id].color} /> {FOG_TINTS[id].label}
          </Chip>
        ));
      }
      case 'rain': {
        const s = settingOf('rain');
        return (
          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input type="checkbox" checked={s.lightning} onChange={(e) => update('rain', { lightning: e.target.checked })} />
            Relâmpagos de vez em quando
          </label>
        );
      }
      case 'particles': {
        const s = settingOf('particles');
        return (Object.keys(PARTICLE_KINDS) as Array<keyof typeof PARTICLE_KINDS>).map((id) => (
          <Chip key={id} selected={s.kind === id} onClick={() => update('particles', { kind: id })}>
            {PARTICLE_KINDS[id].label}
          </Chip>
        ));
      }
      case 'vignette': {
        const s = settingOf('vignette');
        return (
          <>
            {(Object.keys(VIGNETTE_TINTS) as Array<keyof typeof VIGNETTE_TINTS>).map((id) => (
              <Chip key={id} selected={s.tint === id} onClick={() => update('vignette', { tint: id })}>
                <Dot color={`rgb(${VIGNETTE_TINTS[id].rgb})`} /> {VIGNETTE_TINTS[id].label}
              </Chip>
            ))}
            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer ml-1">
              <input type="checkbox" checked={s.pulse} onChange={(e) => update('vignette', { pulse: e.target.checked })} />
              Pulsar como batimento
            </label>
          </>
        );
      }
      case 'signs':
        if (sigilFont === 'missing') {
          return (
            <p className="text-xs text-amber-300">
              Fonte não encontrada: coloque SigilosDeConhecimento.ttf em data/packs/sigilos_de_conhecimento no servidor.
            </p>
          );
        }
        return (
          <span
            className="text-2xl leading-none tracking-[0.25em]"
            style={{ fontFamily: `'${SIGIL_FONT_FAMILY}'`, color: SIGIL_COLOR }}
            aria-hidden="true"
          >
            {sigilFont === 'ready' ? 'AkQx' : ''}
          </span>
        );
      default:
        return null;
    }
  }

  const keys: AtmosphereKey[] = ['fog', 'rain', 'particles', 'vignette', 'signs', 'static'];

  return (
    <section className="bg-zinc-950 border border-zinc-800 p-4 rounded-xl flex flex-col gap-3">
      <div className="flex flex-wrap justify-between items-start gap-2">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <Icon name="ghost" /> Efeitos na TV
          </h4>
          <p className="text-xs text-zinc-400 mt-0.5" aria-live="polite">
            {describeAtmosphere(atmosphere)}
          </p>
        </div>
        {anyOn && (
          <button
            type="button"
            className="trpg-btn-quiet trpg-btn-sm"
            onClick={() => onChangeDirector({ ...director, atmosphere: null })}
          >
            <Icon name="x" size={15} /> Desligar todos
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {keys.map((key) => {
          const value = effectIntensity(atmosphere, key);
          const options = renderOptions(key);
          return (
            <div
              key={key}
              className={`rounded-lg border p-3 flex flex-col gap-2 transition ${
                value > 0 ? 'border-zinc-600 bg-zinc-900/70' : 'border-zinc-800'
              }`}
            >
              <div className="flex justify-between items-baseline gap-2">
                <span className="text-sm font-semibold text-zinc-100">{EFFECT_LABELS[key]}</span>
                <span className="text-xs text-zinc-400">{value === 0 ? 'Desligado' : `${value}%`}</span>
              </div>
              <p className="text-xs text-zinc-500 -mt-1">{HINTS[key]}</p>
              {renderIntensity(key)}
              {options && <div className="flex flex-wrap items-center gap-1.5">{options}</div>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
