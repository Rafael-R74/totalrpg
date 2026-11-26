import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { MonitorAtmosphere } from '@totalrpg/shared';
import {
  FOG_TINTS,
  SIGN_ELEMENTS,
  VIGNETTE_TINTS,
  clampIntensity,
  levelOpacity,
} from './atmosphere';

const FADE_MS = 2400;

function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/**
 * Mantém o último ajuste ligado durante o esmaecimento, para o efeito sumir aos poucos
 * em vez de desaparecer de uma vez quando o mestre desliga.
 */
function useLinger<T extends { intensity: number }>(value: T | null | undefined): { shown: T | null; on: boolean } {
  const on = Boolean(value && clampIntensity(value.intensity) > 0);
  const [shown, setShown] = useState<T | null>(on ? value! : null);
  useEffect(() => {
    if (on) {
      setShown(value!);
      return;
    }
    const timer = window.setTimeout(() => setShown(null), FADE_MS + 100);
    return () => window.clearTimeout(timer);
  }, [on, JSON.stringify(value ?? null)]);
  return { shown, on };
}

function FxLayer({ on, opacity = 1, className = '', style, children }: {
  on: boolean;
  opacity?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  return (
    <div className={`mon-fx ${className}${on ? ' is-on' : ''}`} style={{ ...style, opacity: on ? opacity : 0 }} aria-hidden="true">
      {children}
    </div>
  );
}

/* ---------------------------------- Névoa --------------------------------- */

function FogEffect({ fog }: { fog: MonitorAtmosphere['fog'] }) {
  const { shown, on } = useLinger(fog);
  if (!shown) return null;
  const color = FOG_TINTS[shown.tint]?.color ?? FOG_TINTS.gray.color;
  return (
    <FxLayer on={on} opacity={levelOpacity(shown.intensity)} className="mon-fog" style={{ '--fog-color': color } as CSSProperties}>
      <div className="mon-fog-haze" />
      <div className="mon-fog-layer is-far" />
      <div className="mon-fog-layer is-near" />
      <div className="mon-fog-layer is-ground" />
    </FxLayer>
  );
}

/* --------------------------- Chuva e cinzas/neve --------------------------- */

interface Drop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
  width: number;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  sway: number;
  phase: number;
  rot: number;
  alpha: number;
  ember: boolean;
}

type PrecipConfig =
  | { mode: 'rain'; intensity: number }
  | { mode: 'snow' | 'ash'; intensity: number };

function PrecipitationCanvas({ config, reduced }: { config: PrecipConfig; reduced: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const configRef = useRef(config);
  configRef.current = config;
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const drops: Drop[] = [];
    const flakes: Flake[] = [];
    let flakeMode: 'snow' | 'ash' | null = null;

    const newDrop = (anywhere: boolean): Drop => ({
      x: Math.random() * (w + 300) - 150,
      y: anywhere ? Math.random() * h : -40 - Math.random() * 120,
      len: 12 + Math.random() * 16,
      speed: 950 + Math.random() * 550,
      alpha: 0.16 + Math.random() * 0.3,
      width: Math.random() < 0.25 ? 1.6 : 1,
    });

    const newFlake = (mode: 'snow' | 'ash', anywhere: boolean): Flake => {
      const ember = mode === 'ash' && Math.random() < 0.12;
      return {
        x: Math.random() * (w + 100) - 50,
        y: anywhere ? Math.random() * h : -10 - Math.random() * 60,
        r: mode === 'snow' ? 1 + Math.random() * 2.4 : ember ? 0.8 + Math.random() : 0.9 + Math.random() * 1.8,
        vy: mode === 'snow' ? 25 + Math.random() * 45 : 12 + Math.random() * 28,
        vx: mode === 'snow' ? -6 + Math.random() * 12 : -8 + Math.random() * 30,
        sway: mode === 'snow' ? 14 + Math.random() * 22 : 18 + Math.random() * 34,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI,
        alpha: mode === 'snow' ? 0.5 + Math.random() * 0.45 : ember ? 0.7 + Math.random() * 0.3 : 0.3 + Math.random() * 0.45,
        ember,
      };
    };

    let raf = 0;
    let last = performance.now();
    let elapsed = 0;

    const frame = (now: number) => {
      const dt = reducedRef.current ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      const cfg = configRef.current;
      const level = clampIntensity(cfg.intensity) / 100;
      ctx.clearRect(0, 0, w, h);

      if (cfg.mode === 'rain') {
        const target = Math.round(30 + level * 560);
        while (drops.length < target) drops.push(newDrop(true));
        if (drops.length > target) drops.length = target;
        const slant = 0.18 + level * 0.16;
        const stretch = 0.8 + level * 0.6;
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgb(206 219 238)';
        for (let i = 0; i < drops.length; i++) {
          const d = drops[i];
          d.y += d.speed * dt;
          d.x += d.speed * slant * dt;
          const len = d.len * stretch;
          if (d.y - len > h || d.x - len * slant > w + 150) drops[i] = newDrop(false);
          ctx.globalAlpha = d.alpha;
          ctx.lineWidth = d.width;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - len * slant, d.y - len);
          ctx.stroke();
        }
      } else {
        if (flakeMode !== cfg.mode) {
          flakes.length = 0;
          flakeMode = cfg.mode;
        }
        const target = Math.round(15 + level * 220);
        while (flakes.length < target) flakes.push(newFlake(cfg.mode, true));
        if (flakes.length > target) flakes.length = target;
        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];
          f.y += f.vy * dt;
          f.x += f.vx * dt;
          f.rot += dt * 0.8;
          const x = f.x + Math.sin(elapsed * 0.9 + f.phase) * f.sway;
          if (f.y - 10 > h || x < -80 || x > w + 80) {
            flakes[i] = newFlake(cfg.mode, false);
            continue;
          }
          if (cfg.mode === 'snow') {
            ctx.globalAlpha = f.alpha;
            ctx.fillStyle = '#f4f6fb';
            ctx.beginPath();
            ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
            ctx.fill();
          } else if (f.ember) {
            const flicker = 0.6 + 0.4 * Math.sin(elapsed * 6 + f.phase);
            ctx.globalAlpha = 0.18 * flicker;
            ctx.fillStyle = '#ff7a2e';
            ctx.beginPath();
            ctx.arc(x, f.y, f.r * 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = f.alpha * flicker;
            ctx.fillStyle = '#ffb15e';
            ctx.beginPath();
            ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.globalAlpha = f.alpha;
            ctx.fillStyle = '#8f8d92';
            ctx.beginPath();
            ctx.ellipse(x, f.y, f.r * 1.7, f.r * 0.8, f.rot, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="mon-fx-canvas" />;
}

function RainEffect({ rain, reduced }: { rain: MonitorAtmosphere['rain']; reduced: boolean }) {
  const { shown, on } = useLinger(rain);
  const [flash, setFlash] = useState(0);
  const lightning = Boolean(on && shown?.lightning && !reduced);
  const intensity = shown?.intensity ?? 0;

  useEffect(() => {
    if (!lightning) return;
    let timer = 0;
    const schedule = () => {
      // Relâmpagos espaçados (7 a 25 s): clarão suave, nunca uma sequência de piscadas.
      const delay = 7000 + Math.random() * (18000 - intensity * 90);
      timer = window.setTimeout(() => {
        setFlash((n) => n + 1);
        schedule();
      }, delay);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [lightning, intensity]);

  if (!shown) return null;
  return (
    <>
      <FxLayer on={on} className="mon-rain">
        <div className="mon-rain-tint" style={{ opacity: levelOpacity(shown.intensity, 0.5) }} />
        <PrecipitationCanvas config={{ mode: 'rain', intensity: shown.intensity }} reduced={reduced} />
      </FxLayer>
      {lightning && flash > 0 && <div key={flash} className="mon-lightning" aria-hidden="true" />}
    </>
  );
}

function ParticlesEffect({ particles, reduced }: { particles: MonitorAtmosphere['particles']; reduced: boolean }) {
  const { shown, on } = useLinger(particles);
  if (!shown) return null;
  return (
    <FxLayer on={on}>
      <PrecipitationCanvas config={{ mode: shown.kind === 'snow' ? 'snow' : 'ash', intensity: shown.intensity }} reduced={reduced} />
    </FxLayer>
  );
}

/* ---------------------------- Vinheta de tensão ---------------------------- */

function VignetteEffect({ vignette }: { vignette: MonitorAtmosphere['vignette'] }) {
  const { shown, on } = useLinger(vignette);
  if (!shown) return null;
  const level = clampIntensity(shown.intensity) / 100;
  const rgb = VIGNETTE_TINTS[shown.tint]?.rgb ?? VIGNETTE_TINTS.dark.rgb;
  const style = {
    '--vig-rgb': rgb,
    '--vig-clear': `${Math.round(68 - level * 40)}%`,
    '--vig-alpha': (0.45 + level * 0.5).toFixed(2),
    // Batimento acelera com a tensão: ~45 bpm no mínimo, ~110 bpm no máximo.
    '--vig-beat': `${(1.35 - level * 0.8).toFixed(2)}s`,
  } as CSSProperties;
  return (
    <FxLayer on={on} className={`mon-vignette${shown.pulse ? ' is-pulse' : ''}`} style={style}>
      <div className="mon-vignette-ring" />
    </FxLayer>
  );
}

/* ------------------------- Sinais do Outro Lado ---------------------------- */

function seeded(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sigilo abstrato gerado a partir de uma semente: anéis, raios e marcas. */
function Sigil({ seed }: { seed: number }) {
  const rand = seeded(seed);
  const parts: ReactNode[] = [];
  const ringBroken = rand() < 0.45;
  if (ringBroken) {
    const gap = 0.5 + rand() * 0.9;
    const start = rand() * Math.PI * 2;
    const end = start + Math.PI * 2 - gap;
    const p = (a: number, r: number) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
    parts.push(<path key="ring" d={`M ${p(start, 40)} A 40 40 0 1 1 ${p(end, 40)}`} />);
  } else {
    parts.push(<circle key="ring" r={40} />);
  }
  if (rand() < 0.5) parts.push(<circle key="ring2" r={33} strokeDasharray={rand() < 0.5 ? '4 6' : undefined} />);

  const spokes = 3 + Math.floor(rand() * 4);
  const offset = rand() * Math.PI * 2;
  for (let i = 0; i < spokes; i++) {
    const a = offset + (i / spokes) * Math.PI * 2 + (rand() - 0.5) * 0.4;
    const inner = rand() * 14;
    const outer = 26 + rand() * 18;
    const x1 = Math.cos(a) * inner;
    const y1 = Math.sin(a) * inner;
    const x2 = Math.cos(a) * outer;
    const y2 = Math.sin(a) * outer;
    parts.push(<line key={`s${i}`} x1={x1} y1={y1} x2={x2} y2={y2} />);
    if (rand() < 0.4) parts.push(<circle key={`d${i}`} cx={x2} cy={y2} r={2.5 + rand() * 2} />);
    if (rand() < 0.35) {
      const b = a + Math.PI / 2;
      const m = inner + (outer - inner) * (0.4 + rand() * 0.4);
      const mx = Math.cos(a) * m;
      const my = Math.sin(a) * m;
      parts.push(
        <line key={`c${i}`} x1={mx - Math.cos(b) * 5} y1={my - Math.sin(b) * 5} x2={mx + Math.cos(b) * 5} y2={my + Math.sin(b) * 5} />
      );
    }
  }

  const shape = rand();
  if (shape < 0.35) {
    const pts = [0, 1, 2].map((i) => {
      const a = offset + (i / 3) * Math.PI * 2;
      return `${(Math.cos(a) * 16).toFixed(1)},${(Math.sin(a) * 16).toFixed(1)}`;
    });
    parts.push(<polygon key="tri" points={pts.join(' ')} />);
  } else if (shape < 0.6) {
    parts.push(<rect key="sq" x={-10} y={-10} width={20} height={20} transform={`rotate(${Math.round(rand() * 90)})`} />);
  } else {
    parts.push(<circle key="core" r={6 + rand() * 6} />);
  }

  return (
    <svg viewBox="-50 -50 100 100" className="mon-sign-svg" fill="none" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      {parts}
    </svg>
  );
}

interface SignInstance {
  id: number;
  seed: number;
  left: number;
  top: number;
  size: number;
  rot: number;
  life: number;
}

function SignsEffect({ signs, reduced }: { signs: MonitorAtmosphere['signs']; reduced: boolean }) {
  const { shown, on } = useLinger(signs);
  const [items, setItems] = useState<SignInstance[]>([]);
  const intensity = on && signs ? clampIntensity(signs.intensity) : 0;

  useEffect(() => {
    if (intensity === 0) return;
    const level = intensity / 100;
    const maxAlive = 2 + Math.round(level * 4);
    let timer = 0;
    let nextId = Date.now();
    const spawn = () => {
      const life = 6000 + Math.random() * 3500;
      const leftSide = Math.random() < 0.5;
      const item: SignInstance = {
        id: nextId++,
        seed: Math.floor(Math.random() * 1e9),
        left: leftSide ? 3 + Math.random() * 20 : 77 + Math.random() * 20,
        top: 8 + Math.random() * 78,
        size: 5 + Math.random() * 7,
        rot: Math.round(Math.random() * 360),
        life,
      };
      setItems((prev) => (prev.length >= maxAlive ? prev : [...prev, item]));
      window.setTimeout(() => setItems((prev) => prev.filter((s) => s.id !== item.id)), life);
      timer = window.setTimeout(spawn, 7000 - level * 5200 + Math.random() * 1500);
    };
    timer = window.setTimeout(spawn, 600);
    return () => window.clearTimeout(timer);
  }, [intensity]);

  if (!shown) return null;
  const element = SIGN_ELEMENTS[shown.element] ?? SIGN_ELEMENTS.sangue;
  const peak = (0.3 + (clampIntensity(shown.intensity) / 100) * 0.45).toFixed(2);
  return (
    <FxLayer on={on} className={`mon-signs${reduced ? ' is-still' : ''}`} style={{ '--sign-color': element.color, '--sign-peak': peak } as CSSProperties}>
      {items.map((s) => (
        <div
          key={s.id}
          className="mon-sign"
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: `${s.size}em`,
            height: `${s.size}em`,
            animationDuration: `${s.life}ms`,
            '--sign-rot': `${s.rot}deg`,
          } as CSSProperties}
        >
          <Sigil seed={s.seed} />
        </div>
      ))}
    </FxLayer>
  );
}

/* --------------------------- Interferência / estática ---------------------- */

function StaticEffect({ staticFx, reduced }: { staticFx: MonitorAtmosphere['static']; reduced: boolean }) {
  const { shown, on } = useLinger(staticFx);
  const [tear, setTear] = useState<{ id: number; top: number; height: number } | null>(null);
  const intensity = on && staticFx ? clampIntensity(staticFx.intensity) : 0;

  useEffect(() => {
    if (intensity === 0 || reduced) return;
    const level = intensity / 100;
    let timer = 0;
    let clear = 0;
    const schedule = () => {
      timer = window.setTimeout(() => {
        setTear({ id: Date.now(), top: 5 + Math.random() * 85, height: 2 + Math.random() * 9 });
        clear = window.setTimeout(() => setTear(null), 320);
        schedule();
      }, 11000 - level * 8000 + Math.random() * 2500);
    };
    schedule();
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clear);
    };
  }, [intensity, reduced]);

  if (!shown) return null;
  const level = clampIntensity(shown.intensity) / 100;
  return (
    <FxLayer on={on} className={`mon-static${reduced ? ' is-still' : ''}`}>
      <div className="mon-static-grain" style={{ opacity: 0.06 + level * 0.26 }} />
      <div className="mon-static-lines" style={{ opacity: 0.25 + level * 0.55 }} />
      <div className="mon-static-roll" style={{ opacity: 0.25 + level * 0.5 }} />
      {tear && <div key={tear.id} className="mon-static-tear" style={{ top: `${tear.top}%`, height: `${tear.height}%` }} />}
    </FxLayer>
  );
}

/* --------------------------------- Conjunto -------------------------------- */

/**
 * Efeitos da TV, acima do conteúdo e abaixo das projeções e rolagens.
 * Nenhum captura cliques; com "reduzir movimento" ligado, ficam parados.
 */
export function MonitorAtmosphereLayer({ atmosphere }: { atmosphere?: MonitorAtmosphere | null }) {
  const reduced = useReducedMotion();
  const a = atmosphere ?? {};
  return (
    <>
      <FogEffect fog={a.fog} />
      <ParticlesEffect particles={a.particles} reduced={reduced} />
      <RainEffect rain={a.rain} reduced={reduced} />
      <SignsEffect signs={a.signs} reduced={reduced} />
      <StaticEffect staticFx={a.static} reduced={reduced} />
      <VignetteEffect vignette={a.vignette} />
    </>
  );
}
