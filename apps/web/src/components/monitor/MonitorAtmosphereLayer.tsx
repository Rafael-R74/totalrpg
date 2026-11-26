import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { MonitorAtmosphere } from '@totalrpg/shared';
import {
  FOG_TINTS,
  VIGNETTE_TINTS,
  clampIntensity,
  levelOpacity,
} from './atmosphere';
import { SIGIL_COLOR, SIGIL_FONT_FAMILY, SIGIL_GLYPHS, useSigilFont } from './sigilFont';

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

interface SigilStream {
  /** false = coluna apagada, esperando `wait` segundos para tentar acender */
  active: boolean;
  /** 1 = descendo, -1 = subindo */
  dir: 1 | -1;
  /** posição da cabeça, em linhas (contínua) */
  head: number;
  speed: number;
  trail: number;
  wait: number;
}

/**
 * Colunas de Sigilos de Conhecimento caindo e subindo, como código na tela.
 * Quanto maior a intensidade, mais colunas ao mesmo tempo e mais brilho.
 */
function SigilRainCanvas({ intensity, reduced }: { intensity: number; reduced: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const intensityRef = useRef(intensity);
  intensityRef.current = intensity;
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let w = 0;
    let h = 0;
    let cell = 24;
    let cols = 0;
    let rows = 0;
    let streams: SigilStream[] = [];
    let glyphs: string[][] = [];

    const randomGlyph = () => SIGIL_GLYPHS[Math.floor(Math.random() * SIGIL_GLYPHS.length)];

    const newStream = (first: boolean): SigilStream => ({
      active: false,
      dir: Math.random() < 0.35 ? -1 : 1,
      head: 0,
      speed: 5 + Math.random() * 9,
      trail: 8 + Math.floor(Math.random() * 16),
      // No início, espalha os nascimentos para as colunas não começarem juntas.
      wait: first ? Math.random() * 3 : 0.4 + Math.random() * 2.5,
    });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cell = Math.max(18, Math.min(36, Math.round(w / 52)));
      cols = Math.ceil(w / cell);
      rows = Math.ceil(h / cell) + 1;
      streams = Array.from({ length: cols }, () => newStream(true));
      glyphs = Array.from({ length: cols }, () => Array.from({ length: rows }, randomGlyph));
    };
    resize();
    window.addEventListener('resize', resize);

    const spawn = (s: SigilStream, level: number) => {
      // A chance de uma coluna acender acompanha a intensidade.
      if (Math.random() > 0.12 + level * 0.83) {
        s.wait = 0.5 + Math.random() * 2.5;
        return;
      }
      s.active = true;
      s.dir = Math.random() < 0.35 ? -1 : 1;
      s.speed = 5 + Math.random() * 9;
      s.trail = 8 + Math.floor(Math.random() * 16);
      s.head = s.dir === 1 ? -Math.random() * 6 : rows + Math.random() * 6;
    };

    let raf = 0;
    let last = performance.now();
    let mutateClock = 0;

    const frame = (now: number) => {
      const still = reducedRef.current;
      const dt = still ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      const level = clampIntensity(intensityRef.current) / 100;
      const peak = 0.22 + level * 0.7;

      // Alguns sigilos trocam de forma o tempo todo, como no código correndo.
      mutateClock += dt;
      while (mutateClock > 0.03) {
        mutateClock -= 0.03;
        const c = Math.floor(Math.random() * cols);
        const r = Math.floor(Math.random() * rows);
        if (glyphs[c]) glyphs[c][r] = randomGlyph();
      }

      ctx.clearRect(0, 0, w, h);
      ctx.font = `${Math.round(cell * 0.9)}px '${SIGIL_FONT_FAMILY}'`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let c = 0; c < cols; c++) {
        const s = streams[c];
        if (!s.active) {
          s.wait -= dt;
          if (s.wait <= 0 || still) spawn(s, level);
          if (!s.active) continue;
        }
        s.head += s.dir * s.speed * dt;
        const headRow = Math.floor(s.head);
        const gone = s.dir === 1 ? headRow - s.trail > rows : headRow + s.trail < 0;
        if (gone) {
          s.active = false;
          s.wait = 0.3 + Math.random() * 2;
          continue;
        }
        const x = c * cell + cell / 2;
        for (let k = 0; k <= s.trail; k++) {
          const row = headRow - s.dir * k;
          if (row < 0 || row >= rows) continue;
          const y = row * cell + cell / 2;
          const glyph = glyphs[c][row];
          if (k === 0) {
            // Cabeça da coluna: mais clara e com brilho.
            ctx.globalAlpha = Math.min(1, peak + 0.15);
            ctx.fillStyle = '#fff3cf';
            ctx.shadowColor = SIGIL_COLOR;
            ctx.shadowBlur = cell * 0.6;
            ctx.fillText(glyph, x, y);
            ctx.shadowBlur = 0;
          } else {
            ctx.globalAlpha = peak * Math.pow(1 - k / (s.trail + 1), 1.6);
            ctx.fillStyle = SIGIL_COLOR;
            ctx.fillText(glyph, x, y);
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

function SignsEffect({ signs, reduced }: { signs: MonitorAtmosphere['signs']; reduced: boolean }) {
  const { shown, on } = useLinger(signs);
  // Só os sigilos da fonte: sem ela (ou ainda carregando), nada aparece.
  const font = useSigilFont(Boolean(shown));
  if (!shown || font !== 'ready') return null;
  return (
    <FxLayer on={on} className="mon-signs">
      <SigilRainCanvas intensity={shown.intensity} reduced={reduced} />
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
