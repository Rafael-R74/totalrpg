import { lazy, type ComponentType } from 'react';

const RELOAD_FLAG = 'totalrpg_chunk_reload';

/**
 * React.lazy para módulos com export nomeado.
 *
 * Se o chunk não carregar (típico logo após um deploy: a aba aberta ainda aponta para
 * arquivos com hash antigo, que já não existem), recarrega a página uma vez para buscar
 * o index.html novo. Uma segunda falha seguida é repassada ao React como erro normal.
 */
export function lazyNamed<M, K extends keyof M>(loader: () => Promise<M>, name: K) {
  return lazy(async () => {
    try {
      const mod = await loader();
      sessionStorage.removeItem(RELOAD_FLAG);
      return { default: mod[name] as unknown as ComponentType<any> };
    } catch (err) {
      if (!sessionStorage.getItem(RELOAD_FLAG)) {
        sessionStorage.setItem(RELOAD_FLAG, '1');
        window.location.reload();
        return new Promise<never>(() => {});
      }
      throw err;
    }
  }) as unknown as M[K];
}
