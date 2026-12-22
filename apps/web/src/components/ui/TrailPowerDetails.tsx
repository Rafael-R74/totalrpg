import type { OrdemTrailPower } from '@totalrpg/shared';
import { Icon } from './Icon';

/** "40%, 65% e 99%" */
function listNex(powers: OrdemTrailPower[]): string {
  const parts = powers.map((p) => `${p.nex}%`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}` : parts.join('');
}

/** Poderes de uma trilha com a descrição inteira, para ler antes de escolher. */
export function TrailPowerDetails({ powers }: { powers: OrdemTrailPower[] }) {
  if (powers.length === 0) return null;
  return (
    <details className="group">
      <summary className="trpg-tap inline-flex cursor-pointer list-none items-center gap-1 py-1 text-sm font-semibold text-amber-300 hover:text-amber-200 [&::-webkit-details-marker]:hidden">
        {powers.length > 1 ? 'Ver poderes de' : 'Ver poder de'} {listNex(powers)}
        <Icon name="chevron-down" size={15} className="transition-transform group-open:rotate-180" />
      </summary>
      <ul className="mt-1 space-y-2">
        {powers.map((p) => (
          <li key={p.nex} className="rounded-lg border border-zinc-800 bg-zinc-950 p-2.5">
            <p className="text-sm font-semibold text-zinc-100">
              {p.nex}%: {p.name}{' '}
              <span className="font-normal text-zinc-400">({p.cost > 0 ? `${p.cost} PE` : 'passivo'})</span>
            </p>
            <p className="mt-0.5 text-sm leading-relaxed text-zinc-300 break-words">{p.description}</p>
          </li>
        ))}
      </ul>
    </details>
  );
}
