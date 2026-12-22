import { ReactNode, useId } from 'react';
import { ExpandableText } from './ExpandableText';
import { Icon } from './Icon';

interface ChoiceCardProps {
  title: ReactNode;
  /** Selos ao lado do título (fonte, elemento) */
  badges?: ReactNode;
  /** Informação curta à direita (custo, círculo) */
  meta?: ReactNode;
  description?: string;
  selected: boolean;
  disabled?: boolean;
  /** Por que a opção está bloqueada; sempre visível, já que no toque não há dica ao passar o mouse */
  disabledReason?: ReactNode;
  onSelect: () => void;
  /** Conteúdo extra abaixo da descrição; pode ter os próprios botões */
  children?: ReactNode;
}

/**
 * Cartão de escolha dos assistentes. O cartão inteiro seleciona por um botão que fica por baixo
 * do conteúdo, para "Ler tudo" não ser um botão dentro de outro nem escolher a opção.
 */
export function ChoiceCard({
  title,
  badges,
  meta,
  description,
  selected,
  disabled = false,
  disabledReason,
  onSelect,
  children,
}: ChoiceCardProps) {
  const titleId = useId();
  return (
    <div
      className={`relative rounded-xl border p-3 transition ${
        disabled
          ? 'border-dashed border-zinc-800 bg-zinc-950'
          : selected
            ? 'border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/40'
            : 'border-zinc-800 bg-zinc-900 hover:border-zinc-600'
      }`}
    >
      <button
        type="button"
        aria-pressed={selected}
        aria-labelledby={titleId}
        disabled={disabled}
        onClick={onSelect}
        className="absolute inset-0 rounded-xl disabled:cursor-not-allowed"
      />
      <div className="pointer-events-none relative space-y-1.5 [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_select]:pointer-events-auto [&_summary]:pointer-events-auto">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span
              id={titleId}
              className={`text-sm font-bold break-words ${disabled ? 'text-zinc-400' : 'text-white'}`}
            >
              {selected && <Icon name="check-circle" size={15} className="mr-1 text-amber-300" />}
              {title}
            </span>
            {badges}
          </div>
          {meta && <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">{meta}</div>}
        </div>
        {disabled && disabledReason && <p className="text-xs font-semibold text-red-300">{disabledReason}</p>}
        {description && <ExpandableText text={description} className="text-zinc-300" />}
        {children}
      </div>
    </div>
  );
}
