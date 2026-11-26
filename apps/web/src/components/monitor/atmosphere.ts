import type { MonitorAtmosphere, MonitorFogTint, MonitorSignElement } from '@totalrpg/shared';

export type AtmosphereKey = keyof MonitorAtmosphere;

export const FOG_TINTS: Record<MonitorFogTint, { label: string; color: string }> = {
  gray: { label: 'Cinza', color: '#cdd2da' },
  green: { label: 'Esverdeada', color: '#a6dcb6' },
  red: { label: 'Sangue', color: '#dc8f8f' },
  purple: { label: 'Arroxeada', color: '#bca8e2' },
};

export const SIGN_ELEMENTS: Record<MonitorSignElement, { label: string; color: string }> = {
  sangue: { label: 'Sangue', color: '#e0313f' },
  morte: { label: 'Morte', color: '#b4b4bd' },
  conhecimento: { label: 'Conhecimento', color: '#e8bd4f' },
  energia: { label: 'Energia', color: '#b26bff' },
  medo: { label: 'Medo', color: '#f4f4f5' },
};

export const VIGNETTE_TINTS = {
  dark: { label: 'Escura', rgb: '0 0 0' },
  red: { label: 'Vermelha', rgb: '110 0 12' },
} as const;

export const PARTICLE_KINDS = {
  ash: { label: 'Cinzas' },
  snow: { label: 'Neve' },
} as const;

/** Valores usados quando o mestre liga um efeito pela primeira vez. */
export const EFFECT_DEFAULTS: Required<{ [K in AtmosphereKey]: NonNullable<MonitorAtmosphere[K]> }> = {
  fog: { intensity: 0, tint: 'gray' },
  rain: { intensity: 0, lightning: false },
  vignette: { intensity: 0, tint: 'dark', pulse: true },
  signs: { intensity: 0, element: 'sangue' },
  static: { intensity: 0 },
  particles: { intensity: 0, kind: 'ash' },
};

export const EFFECT_LABELS: Record<AtmosphereKey, string> = {
  fog: 'Névoa',
  rain: 'Chuva',
  vignette: 'Vinheta de tensão',
  signs: 'Sinais do Outro Lado',
  static: 'Interferência',
  particles: 'Cinzas / neve',
};

export const EFFECT_ORDER: AtmosphereKey[] = ['fog', 'rain', 'particles', 'vignette', 'signs', 'static'];

export function clampIntensity(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function effectIntensity(atmosphere: MonitorAtmosphere | null | undefined, key: AtmosphereKey): number {
  return clampIntensity(atmosphere?.[key]?.intensity ?? 0);
}

export function activeEffects(atmosphere: MonitorAtmosphere | null | undefined): AtmosphereKey[] {
  return EFFECT_ORDER.filter((key) => effectIntensity(atmosphere, key) > 0);
}

/** Ex.: "Névoa 60%, Chuva 30%" ou "Sem efeitos". */
export function describeAtmosphere(atmosphere: MonitorAtmosphere | null | undefined): string {
  const on = activeEffects(atmosphere);
  if (on.length === 0) return 'Sem efeitos';
  return on.map((key) => `${EFFECT_LABELS[key]} ${effectIntensity(atmosphere, key)}%`).join(', ');
}

/** Cópia só com os efeitos ligados (para guardar numa ambientação). */
export function snapshotAtmosphere(atmosphere: MonitorAtmosphere | null | undefined): MonitorAtmosphere {
  const out: MonitorAtmosphere = {};
  for (const key of activeEffects(atmosphere)) {
    (out as Record<string, unknown>)[key] = { ...atmosphere![key] };
  }
  return out;
}

/** Curva de opacidade comum: leve deixa a cena bem visível; o máximo ainda deixa entrever. */
export function levelOpacity(intensity: number, max = 0.88): number {
  const level = clampIntensity(intensity) / 100;
  return max * Math.pow(level, 1.1);
}
