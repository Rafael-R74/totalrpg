import { useEffect, useState } from 'react';
import { API_URL } from '../../config';

/** Família registrada no documento para a fonte dos Sigilos de Conhecimento. */
export const SIGIL_FONT_FAMILY = 'TotalRPG Sigilos de Conhecimento';

/** Cada letra da fonte é um sigilo diferente (maiúsculas e minúsculas são distintas). */
export const SIGIL_GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/** Cor do elemento Conhecimento. */
export const SIGIL_COLOR = '#e8bd4f';

export type SigilFontStatus = 'loading' | 'ready' | 'missing';

let loadPromise: Promise<SigilFontStatus> | null = null;

/**
 * A fonte fica na pasta de packs do servidor (fora do Git) e só é entregue com login,
 * por isso é baixada com o token e registrada via FontFace em vez de @font-face.
 */
function loadSigilFont(): Promise<SigilFontStatus> {
  if (!loadPromise) {
    loadPromise = (async () => {
      try {
        const token = localStorage.getItem('totalrpg_token');
        if (!token) return 'missing';
        const res = await fetch(`${API_URL}/content-pack/sigil-font`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return 'missing';
        const face = new FontFace(SIGIL_FONT_FAMILY, await res.arrayBuffer());
        await face.load();
        document.fonts.add(face);
        return 'ready';
      } catch {
        return 'missing';
      }
    })();
    // Sem fonte (ou sem login): permite tentar de novo numa próxima montagem.
    loadPromise.then((status) => {
      if (status !== 'ready') loadPromise = null;
    });
  }
  return loadPromise;
}

export function useSigilFont(enabled = true): SigilFontStatus {
  const [status, setStatus] = useState<SigilFontStatus>('loading');
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    loadSigilFont().then((s) => {
      if (alive) setStatus(s);
    });
    return () => {
      alive = false;
    };
  }, [enabled]);
  return status;
}
