import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icon';

interface ExpandableTextProps {
  text: string;
  /** Linhas visíveis enquanto recolhido */
  lines?: 2 | 3 | 4;
  className?: string;
}

/**
 * Texto longo que mostra as primeiras linhas e abre inteiro em "Ler tudo".
 * O botão só existe quando o texto de fato não cabe.
 */
export function ExpandableText({ text, lines = 3, className = '' }: ExpandableTextProps) {
  const ref = useRef<HTMLParagraphElement>(null);
  const id = useId();
  const [openText, setOpenText] = useState<string | null>(null);
  const [clipped, setClipped] = useState(false);
  // Guardar o texto aberto (e não um booleano) recolhe sozinho quando o texto muda
  const open = openText === text;

  useEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const measure = () => setClipped(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, lines, open]);

  return (
    <div className={className}>
      <p
        ref={ref}
        id={id}
        className="text-sm leading-relaxed break-words"
        style={
          open
            ? undefined
            : { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines, overflow: 'hidden' }
        }
      >
        {text}
      </p>
      {(clipped || open) && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={(e) => {
            e.stopPropagation();
            setOpenText(open ? null : text);
          }}
          className="trpg-tap -ml-1 inline-flex items-center gap-1 px-1 py-1 text-sm font-semibold text-amber-300 hover:text-amber-200"
        >
          {open ? 'Recolher' : 'Ler tudo'}
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={15} />
        </button>
      )}
    </div>
  );
}
