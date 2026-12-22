import { Icon } from './Icon';

interface StepBarProps<T extends string | number> {
  steps: { id: T; label: string }[];
  current: T;
  onSelect: (id: T) => void;
  className?: string;
}

/** Etapas de um assistente: mostra onde o jogador está e deixa voltar a qualquer uma. */
export function StepBar<T extends string | number>({ steps, current, onSelect, className = '' }: StepBarProps<T>) {
  const currentIndex = steps.findIndex((s) => s.id === current);
  return (
    <ol
      className={`trpg-dialog-steps grid gap-1.5 px-5 sm:px-6 pb-3 border-b border-zinc-800 ${className}`}
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
    >
      {steps.map((item, i) => {
        const state = i === currentIndex ? 'current' : i < currentIndex ? 'done' : 'todo';
        return (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={state === 'current' ? 'step' : undefined}
              className="group w-full text-left"
            >
              <span
                className={`block h-1 rounded-full transition-colors ${
                  state === 'current'
                    ? 'bg-amber-500'
                    : state === 'done'
                      ? 'bg-zinc-400'
                      : 'bg-zinc-800 group-hover:bg-zinc-700'
                }`}
              />
              <span
                className={`mt-2 flex items-center gap-1.5 text-xs sm:text-sm ${
                  state === 'current'
                    ? 'text-zinc-100 font-semibold'
                    : state === 'done'
                      ? 'text-zinc-300'
                      : 'text-zinc-500'
                }`}
              >
                <span className="trpg-num hidden sm:inline">{i + 1}.</span>
                <span className="min-w-0 truncate">{item.label}</span>
                {state === 'done' && steps.length <= 4 && <Icon name="check" size={13} className="text-zinc-400" />}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
