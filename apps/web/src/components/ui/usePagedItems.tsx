import { Fragment, Key, ReactNode, useState } from 'react';
import { hiddenSelections, pageItems } from '@totalrpg/shared';

interface PagedOptions<T> {
  pageSize?: number;
  /** Muda junto com a busca e os filtros: a lista volta à primeira página */
  resetKey?: string;
  isSelected?: (item: T) => boolean;
}

export function usePagedItems<T>(items: T[], { pageSize = 12, resetKey = '', isSelected }: PagedOptions<T>) {
  const [page, setPage] = useState({ key: resetKey, count: pageSize });
  const count = page.key === resetKey ? page.count : pageSize;
  const visible = pageItems(items, count, isSelected);
  return {
    visible,
    hiddenCount: items.length - visible.length,
    showMore: () => setPage({ key: resetKey, count: count + pageSize }),
  };
}

interface PagedListProps<T> extends PagedOptions<T> {
  items: T[];
  itemKey: (item: T) => Key;
  children: (item: T) => ReactNode;
  /** Nome do escolhido: aparece no topo quando a busca ou o filtro o tirou da lista */
  selectedLabel?: string;
  /** Seleção múltipla: os que a busca ou o filtro tirou da lista aparecem no topo */
  selectedEntries?: { id: string; name: string }[];
  /** Por que o escolhido não está na lista */
  selectedOutNote?: string;
  emptyText?: string;
  className?: string;
}

/** Lista dos assistentes: cresce em "Mostrar mais", nunca rola por dentro. */
export function PagedList<T>({
  items,
  itemKey,
  children,
  selectedLabel,
  selectedEntries,
  selectedOutNote = 'fora da busca ou do filtro atual',
  emptyText = 'Nada encontrado com esta busca e estes filtros.',
  className = 'space-y-2',
  ...paging
}: PagedListProps<T>) {
  const { visible, hiddenCount, showMore } = usePagedItems(items, paging);
  const outNames = selectedEntries
    ? hiddenSelections(selectedEntries, items.map((item) => String(itemKey(item))))
    : selectedLabel && !(paging.isSelected && items.some(paging.isSelected))
      ? [selectedLabel]
      : [];
  return (
    <div className="space-y-2">
      {outNames.length > 0 && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          {outNames.length > 1 ? 'Escolhidos' : 'Escolhido'}: <strong>{outNames.join(', ')}</strong> ({selectedOutNote})
        </p>
      )}
      {items.length === 0 && <p className="py-3 text-sm text-zinc-400">{emptyText}</p>}
      <div className={className}>
        {visible.map((item) => (
          <Fragment key={itemKey(item)}>{children(item)}</Fragment>
        ))}
      </div>
      {hiddenCount > 0 && (
        <button type="button" onClick={showMore} className="trpg-btn-secondary w-full">
          Mostrar mais ({hiddenCount})
        </button>
      )}
    </div>
  );
}
