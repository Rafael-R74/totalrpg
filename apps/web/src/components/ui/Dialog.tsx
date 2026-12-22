import { ReactNode, useEffect, useId, useRef } from 'react';
import { Icon } from './Icon';

type DialogSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';

const SIZE_CLASS: Record<DialogSize, string> = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-xl',
  lg: 'sm:max-w-3xl',
  xl: 'sm:max-w-5xl',
  full: 'sm:max-w-[min(96rem,calc(100vw-3rem))]',
};

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  /** Conteúdo à direita do título (selos, contadores) */
  headerAside?: ReactNode;
  size?: DialogSize;
  footer?: ReactNode;
  children: ReactNode;
  /** Classe extra no painel (ex.: borda de destaque) */
  panelClassName?: string;
  bodyClassName?: string;
  closeLabel?: string;
  /** Falso quando fechar sem querer perderia escolhas */
  closeOnBackdrop?: boolean;
  /** Fica entre o título e o corpo, sem rolar (ex.: etapas) */
  subheader?: ReactNode;
  /** Aviso fixo acima do rodapé */
  notice?: ReactNode;
  /** Ao mudar, o corpo volta ao topo */
  scrollKey?: string;
}

/**
 * Diálogo do sistema: folha inferior no celular, cartão central a partir de 640px.
 * Fecha com Esc e clique no fundo, move o foco para dentro e devolve ao sair.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  headerAside,
  size = 'md',
  footer,
  children,
  panelClassName = '',
  bodyClassName = '',
  closeLabel = 'Fechar',
  closeOnBackdrop = true,
  subheader,
  notice,
  scrollKey,
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => panelRef.current?.focus());
    function onKey(ev: KeyboardEvent) {
      if (ev.key === 'Escape') {
        // Com janelas empilhadas, só a de cima responde
        const stack = document.querySelectorAll('.trpg-dialog-backdrop');
        if (stack[stack.length - 1] !== panelRef.current?.parentElement) return;
        ev.stopPropagation();
        onCloseRef.current();
      }
    }
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [scrollKey]);

  if (!open) return null;

  return (
    <div className="trpg-dialog-backdrop" onMouseDown={(e) => closeOnBackdrop && e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={`trpg-dialog relative ${SIZE_CLASS[size]} focus:outline-none ${panelClassName}`}
      >
        {(title || headerAside) && (
          <div className={`trpg-dialog-head flex items-start gap-3 px-5 sm:px-6 pt-4 sm:pt-5 pb-3 ${subheader ? '' : 'border-b border-zinc-800'}`}>
            <div className="min-w-0 flex-1">
              {title && (
                <h2 id={titleId} className="text-xl sm:text-2xl leading-tight">
                  {title}
                </h2>
              )}
              {description && <p className="text-sm text-zinc-400 mt-1">{description}</p>}
            </div>
            {headerAside}
            <button type="button" onClick={onClose} className="trpg-icon-btn -mr-2 -mt-1" aria-label={closeLabel}>
              <Icon name="x" size={20} />
            </button>
          </div>
        )}
        {!title && !headerAside && (
          <button
            type="button"
            onClick={onClose}
            className="trpg-icon-btn absolute right-2 top-2 z-10"
            aria-label={closeLabel}
          >
            <Icon name="x" size={20} />
          </button>
        )}
        {subheader}
        <div ref={bodyRef} className={`flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 ${bodyClassName}`}>
          {children}
        </div>
        {notice && (
          <div
            role="alert"
            className="shrink-0 flex gap-2 border-t border-red-800/80 bg-red-950/60 px-5 sm:px-6 py-2.5 text-sm text-red-100"
          >
            <Icon name="warning" size={16} className="mt-0.5 shrink-0" /> <span>{notice}</span>
          </div>
        )}
        {footer && (
          <div className="trpg-dialog-foot flex flex-wrap items-center justify-end gap-2 px-5 sm:px-6 py-3 border-t border-zinc-800 bg-zinc-950/40">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
