import { useEffect, useMemo, useState } from 'react';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';
import { FreeEditState, endFreeEdit, fetchFreeEdit, startFreeEdit } from '../../services/api';

interface FreeEditDialogProps {
  open: boolean;
  onClose: () => void;
  campaignId: string;
  characters: Array<{ id: string; name: string; owner?: { username: string } }>;
}

type Decision = 'restore' | 'keep';

function formatTime(iso: string | null | undefined) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/** Escudo do mestre: liga o modo de edição livre para quem ele escolher e, ao encerrar, restaura ou mantém cada ficha. */
export function FreeEditDialog({ open, onClose, campaignId, characters }: FreeEditDialogProps) {
  const [state, setState] = useState<FreeEditState | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const inMode = useMemo(() => state?.freeEditCharacterIds ?? [], [state]);
  const outside = useMemo(() => characters.filter((c) => !inMode.includes(c.id)), [characters, inMode]);
  const active = characters.filter((c) => inMode.includes(c.id));

  async function reload(resetSelection = false) {
    try {
      const next = await fetchFreeEdit(campaignId);
      setState(next);
      // Ao abrir, quem está fora vem todo marcado; depois, só tira da seleção quem entrou no modo
      setSelected((prev) =>
        resetSelection
          ? characters.filter((c) => !next.freeEditCharacterIds.includes(c.id)).map((c) => c.id)
          : prev.filter((id) => !next.freeEditCharacterIds.includes(id))
      );
    } catch (err: any) {
      setMessage({ tone: 'error', text: err.message });
    }
  }

  useEffect(() => {
    if (!open) return;
    setMessage(null);
    setDecisions({});
    reload(true);
    const onChange = () => reload();
    window.addEventListener('totalrpg:free-edit', onChange);
    return () => window.removeEventListener('totalrpg:free-edit', onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, campaignId]);

  const decisionOf = (id: string): Decision => decisions[id] ?? 'restore';

  async function handleStart() {
    if (selected.length === 0) return;
    setBusy(true);
    setMessage(null);
    try {
      await startFreeEdit(campaignId, selected);
      await reload();
      setMessage({
        tone: 'ok',
        text: `${selected.length === 1 ? 'Personagem entrou' : `${selected.length} personagens entraram`} no modo de edição livre. A ficha de cada um foi guardada.`,
      });
    } catch (err: any) {
      setMessage({ tone: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleEnd(ids: string[]) {
    if (ids.length === 0) return;
    const restore = active.filter((c) => ids.includes(c.id) && decisionOf(c.id) === 'restore').map((c) => c.name);
    const keep = active.filter((c) => ids.includes(c.id) && decisionOf(c.id) === 'keep').map((c) => c.name);
    const ok = window.confirm(
      'Encerrar o modo de edição livre?\n\n' +
        (restore.length ? `Voltam exatamente como estavam ao entrar: ${restore.join(', ')}.\n` : '') +
        (keep.length ? `Ficam com a build testada: ${keep.join(', ')}.\n` : '') +
        '\nIsso não pode ser desfeito.'
    );
    if (!ok) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await endFreeEdit(
        campaignId,
        Object.fromEntries(ids.map((id) => [id, decisionOf(id)]))
      );
      await reload();
      const parts = [
        result.restored.length ? `${result.restored.length} restaurada(s)` : '',
        result.kept.length ? `${result.kept.length} mantida(s)` : '',
      ].filter(Boolean);
      setMessage({ tone: 'ok', text: `Modo encerrado: ${parts.join(' · ') || 'nenhuma ficha alterada'}.` });
    } catch (err: any) {
      setMessage({ tone: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  const allOutsideSelected = outside.length > 0 && outside.every((c) => selected.includes(c.id));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <Icon name="wrench" size={18} /> Modo de edição livre
        </span>
      }
      description="Os jogadores mexem em tudo na ficha para testar builds, armas e efeitos. Ao encerrar, cada ficha volta exatamente como estava, a menos que você escolha manter."
      footer={
        <button type="button" onClick={onClose} className="trpg-btn-secondary trpg-btn-sm">
          Fechar
        </button>
      }
    >
      <div className="space-y-4">
        {message && (
          <p
            role="status"
            className={`text-xs rounded-lg px-3 py-2 border ${
              message.tone === 'ok'
                ? 'border-emerald-600/40 bg-emerald-950/30 text-emerald-200'
                : 'border-red-600/40 bg-red-950/30 text-red-200'
            }`}
          >
            {message.text}
          </p>
        )}

        {active.length > 0 && (
          <div className="rounded-xl border border-sky-600/40 bg-sky-950/20">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-sky-900/60">
              <span className="text-xs font-extrabold uppercase tracking-wider text-sky-300">No modo agora</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleEnd(active.map((c) => c.id))}
                className="trpg-btn-danger trpg-btn-sm"
              >
                Encerrar para todos
              </button>
            </div>
            <div className="divide-y divide-sky-900/40">
              {active.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
                  <div className="flex items-center gap-2 min-w-[11rem] flex-1">
                    <span className="text-sm font-bold text-white">{c.name}</span>
                    {c.owner && <span className="text-[11px] text-zinc-500">@{c.owner.username}</span>}
                  </div>
                  <span className="text-[11px] text-zinc-400">
                    Ficha guardada {formatTime(state?.takenAt?.[c.id])}
                  </span>
                  <div className="flex rounded-lg border border-zinc-700 overflow-hidden text-xs" role="radiogroup" aria-label={`Ao encerrar, ${c.name}`}>
                    {(['restore', 'keep'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        role="radio"
                        aria-checked={decisionOf(c.id) === d}
                        onClick={() => setDecisions((prev) => ({ ...prev, [c.id]: d }))}
                        className={`px-2.5 py-1 font-bold ${
                          decisionOf(c.id) === d
                            ? d === 'restore'
                              ? 'bg-sky-700 text-white'
                              : 'bg-amber-700 text-white'
                            : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {d === 'restore' ? 'Restaurar' : 'Manter'}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleEnd([c.id])}
                    className="trpg-btn-quiet trpg-btn-sm"
                  >
                    Encerrar
                  </button>
                </div>
              ))}
            </div>
            <p className="px-3 py-2 text-[11px] text-zinc-400 border-t border-sky-900/40">
              O que você fizer nessas fichas durante o modo (dano de cena, item do baú) também volta ao restaurar. Trocas de
              itens só funcionam entre personagens que estão no modo.
            </p>
          </div>
        )}

        <div className="rounded-xl border border-zinc-800 divide-y divide-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <label className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              <input
                type="checkbox"
                checked={allOutsideSelected}
                disabled={outside.length === 0}
                onChange={() => setSelected(allOutsideSelected ? [] : outside.map((c) => c.id))}
                className="accent-sky-500"
              />
              {active.length > 0 ? 'Fora do modo' : 'Todos'}
            </label>
            <button
              type="button"
              disabled={busy || selected.length === 0}
              onClick={handleStart}
              className="trpg-btn-primary trpg-btn-sm disabled:opacity-50"
            >
              <Icon name="wrench" size={14} /> {active.length > 0 ? 'Incluir' : 'Iniciar'}
            </button>
          </div>
          {characters.length === 0 && <p className="px-3 py-4 text-sm text-zinc-500">Nenhum personagem na mesa.</p>}
          {characters.length > 0 && outside.length === 0 && (
            <p className="px-3 py-3 text-sm text-zinc-500">Todos os personagens da mesa estão no modo.</p>
          )}
          {outside.map((c) => (
            <label key={c.id} className="flex items-center gap-2 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={selected.includes(c.id)}
                onChange={() =>
                  setSelected((prev) => (prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]))
                }
                className="accent-sky-500"
              />
              <span className="text-sm font-bold text-white">{c.name}</span>
              {c.owner && <span className="text-[11px] text-zinc-500">@{c.owner.username}</span>}
            </label>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
