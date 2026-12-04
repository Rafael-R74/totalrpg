import { useEffect, useMemo, useState } from 'react';
import {
  OrdemSeriesRules,
  ProgressionGrant,
  ProgressionGrantsMap,
  ProgressionMode,
  canUseProgressionGrant,
  capFromSteps,
  countStepsBetween,
  getNextProgressionValue,
  getProgressionLabel,
  getProgressionMode,
  getProgressionValue,
} from '@totalrpg/shared';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';
import {
  CampaignProgressionData,
  fetchCampaignProgression,
  undoLastProgression,
  updateProgressionGrants,
} from '../../services/api';

interface ProgressionGrantsDialogProps {
  open: boolean;
  onClose: () => void;
  campaignId: string;
  characters: Array<{ id: string; name: string; sheetData: any; owner?: { username: string } }>;
  seriesRules: OrdemSeriesRules | null | undefined;
  onLog?: (characterName: string, summary: string) => void;
}

const MODE_BLOCK_REASON: Partial<Record<ProgressionMode, string>> = {
  none: 'Sem progressão liberável (Mundano ou Evolução por Patentes)',
};

/** Valores possíveis para "até X" acima de `from`, no modo dado. */
function valuesAbove(from: number, mode: ProgressionMode): number[] {
  const out: number[] = [];
  let cur: number | null = from;
  while ((cur = cur === null ? null : getNextProgressionValue(cur, mode)) !== null) out.push(cur);
  return out;
}

export function ProgressionGrantsDialog({
  open,
  onClose,
  campaignId,
  characters,
  seriesRules,
  onLog,
}: ProgressionGrantsDialogProps) {
  const [data, setData] = useState<CampaignProgressionData | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [grantKind, setGrantKind] = useState<'steps' | 'cap'>('steps');
  const [steps, setSteps] = useState(1);
  const [capValue, setCapValue] = useState<number | ''>('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  // Modo principal da mesa (NEX ou Nível), para o "até X"; Sobreviventes seguem o próprio Estágio
  const mainMode = getProgressionMode({ characterClass: 'combatente', nex: 5 }, seriesRules, true);

  const rows = useMemo(
    () =>
      characters.map((c) => {
        const sheet = c.sheetData || {};
        const mode = getProgressionMode(sheet, seriesRules, true);
        const value = mode === 'none' ? 0 : getProgressionValue(sheet, mode, seriesRules, true);
        return { id: c.id, name: c.name, owner: c.owner?.username, mode, value };
      }),
    [characters, seriesRules]
  );

  async function reload() {
    try {
      setData(await fetchCampaignProgression(campaignId));
    } catch (err: any) {
      setMessage({ tone: 'error', text: err.message });
    }
  }

  useEffect(() => {
    if (!open) return;
    setMessage(null);
    reload();
    // O jogador evoluiu (ou outra aba do mestre mudou a liberação): recarrega
    const onGrants = () => reload();
    window.addEventListener('totalrpg:progression-grants', onGrants);
    return () => window.removeEventListener('totalrpg:progression-grants', onGrants);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, campaignId]);

  const grants: ProgressionGrantsMap = data?.progressionGrants ?? {};
  const history = data?.progressionHistory ?? {};
  const selectable = rows.filter((r) => r.mode !== 'none');
  const allSelected = selectable.length > 0 && selectable.every((r) => selected.includes(r.id));

  // Opções de "até X": acima do menor valor atual entre os selecionados do modo principal
  const capOptions = useMemo(() => {
    const base = rows.filter((r) => selected.includes(r.id) && r.mode === mainMode);
    if (mainMode === 'none') return [];
    const minValue = base.length > 0 ? Math.min(...base.map((r) => r.value)) : mainMode === 'nex' ? 0 : 1;
    return valuesAbove(minValue, mainMode);
  }, [rows, selected, mainMode]);

  async function saveGrants(
    changes: Record<string, ProgressionGrant | null>,
    successText: string,
    logs: Array<[string, string]>
  ) {
    setBusy(true);
    setMessage(null);
    try {
      const saved = await updateProgressionGrants(campaignId, changes);
      setData((prev) => ({ progressionGrants: saved, progressionHistory: prev?.progressionHistory ?? {} }));
      setMessage({ tone: 'ok', text: successText });
      for (const [name, summary] of logs) onLog?.(name, summary);
    } catch (err: any) {
      setMessage({ tone: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  function handleGrant() {
    const changes: Record<string, ProgressionGrant> = {};
    const logs: Array<[string, string]> = [];
    const now = new Date().toISOString();
    const granted: string[] = [];
    const skipped: string[] = [];
    for (const row of rows) {
      if (!selected.includes(row.id) || row.mode === 'none') continue;
      let cap: number;
      if (grantKind === 'steps') {
        cap = capFromSteps(row.value, steps, row.mode);
      } else {
        if (capValue === '' || row.mode !== mainMode) {
          skipped.push(row.name);
          continue;
        }
        cap = Number(capValue);
      }
      const remaining = countStepsBetween(row.value, cap, row.mode);
      if (remaining <= 0) {
        skipped.push(row.name);
        continue;
      }
      changes[row.id] = { remaining, cap, grantedAt: now, mode: row.mode };
      granted.push(`${row.name} (${remaining}× até ${getProgressionLabel(cap, row.mode)})`);
      logs.push([row.name, `Liberou evolução: ${remaining}× até ${getProgressionLabel(cap, row.mode)}`]);
    }
    if (granted.length === 0) {
      setMessage({
        tone: 'error',
        text: skipped.length > 0 ? `Ninguém pode subir com essa escolha: ${skipped.join(', ')}.` : 'Selecione ao menos um personagem.',
      });
      return;
    }
    saveGrants(
      changes,
      `Liberado: ${granted.join(' · ')}${skipped.length > 0 ? ` — ignorados (já no limite ou Estágio): ${skipped.join(', ')}` : ''}`,
      logs
    );
  }

  function handleRevoke(row: (typeof rows)[number]) {
    saveGrants({ [row.id]: null }, `Liberação de ${row.name} revogada.`, [
      [row.name, 'Revogou a liberação de evolução'],
    ]);
  }

  async function handleUndo(row: (typeof rows)[number]) {
    const last = history[row.id]?.[history[row.id].length - 1];
    if (!last) return;
    const ok = window.confirm(
      `Desfazer a subida de ${row.name} (${getProgressionLabel(last.from, last.mode)} → ${getProgressionLabel(last.to, last.mode)})?\n\n` +
        'Voltam ao estado de antes da evolução: o NEX/Nível, os atributos, poderes, trilha e escolhas feitas no assistente, ' +
        'e o máximo de PV/PE/SAN. Dano, condições e o que mudou depois (como poderes dados depois) continuam.' +
        (last.consumed ? '\n\nA liberação gasta nessa subida é devolvida.' : '')
    );
    if (!ok) return;
    setBusy(true);
    setMessage(null);
    try {
      let result;
      try {
        result = await undoLastProgression(campaignId, row.id);
      } catch (err: any) {
        if (!err?.conflicts?.length) throw err;
        // Campos que mudaram de novo depois da subida: o mestre decide se volta mesmo assim
        const force = window.confirm(
          `Depois dessa subida, ${row.name} teve mudanças em: ${err.conflicts.join(', ')}.

` +
            'Desfazer mesmo assim volta esses campos ao que eram antes da evolução (as mudanças posteriores neles se perdem).'
        );
        if (!force) {
          setMessage({ tone: 'error', text: 'Desfazer cancelado.' });
          return;
        }
        result = await undoLastProgression(campaignId, row.id, true);
      }
      setData(result);
      onLog?.(row.name, `Desfez a subida ${getProgressionLabel(last.from, last.mode)} → ${getProgressionLabel(last.to, last.mode)}`);
      setMessage({ tone: 'ok', text: `Subida de ${row.name} desfeita.` });
    } catch (err: any) {
      setMessage({ tone: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <Icon name="trending" size={18} /> Progressão da mesa
        </span>
      }
      description="Libere quem pode evoluir, quantas vezes e até onde. O jogador sobe pelo assistente guiado da ficha; cada subida gasta uma liberação."
      footer={
        <button type="button" onClick={onClose} className="trpg-btn-secondary trpg-btn-sm">
          Fechar
        </button>
      }
    >
      <div className="space-y-4">
        {/* Concessão para os selecionados */}
        <div className="rounded-xl border border-amber-600/40 bg-amber-950/20 p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-extrabold uppercase tracking-wider text-amber-300">Liberar para os selecionados</span>
            <label className="flex items-center gap-1.5 text-zinc-300">
              <input
                type="radio"
                checked={grantKind === 'steps'}
                onChange={() => setGrantKind('steps')}
                className="accent-amber-500"
              />
              Subir
              <input
                type="number"
                min={1}
                max={20}
                value={steps}
                onChange={(e) => setSteps(Math.max(1, Math.min(20, Math.trunc(Number(e.target.value) || 1))))}
                onFocus={() => setGrantKind('steps')}
                aria-label="Quantidade de subidas"
                className="w-14 bg-zinc-950 border border-zinc-700 rounded px-2 py-1 font-mono text-center text-white"
              />
              {steps === 1 ? 'vez' : 'vezes'}
            </label>
            {mainMode !== 'none' && (
              <label className="flex items-center gap-1.5 text-zinc-300">
                <input
                  type="radio"
                  checked={grantKind === 'cap'}
                  onChange={() => setGrantKind('cap')}
                  className="accent-amber-500"
                />
                Até
                <select
                  value={capValue}
                  onChange={(e) => {
                    setCapValue(e.target.value === '' ? '' : Number(e.target.value));
                    setGrantKind('cap');
                  }}
                  aria-label="Limite da liberação"
                  className="bg-zinc-950 border border-zinc-700 rounded px-2 py-1 font-mono text-white"
                >
                  <option value="">escolha…</option>
                  {capOptions.map((v) => (
                    <option key={v} value={v}>
                      {getProgressionLabel(v, mainMode)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              disabled={busy || selected.length === 0}
              onClick={handleGrant}
              className="trpg-btn-primary trpg-btn-sm disabled:opacity-50"
            >
              <Icon name="trending" size={14} /> Liberar
            </button>
          </div>
          <p className="text-[11px] text-zinc-400">
            Liberar de novo substitui a liberação anterior do personagem. Sobreviventes contam por Estágio (use “Subir N
            vezes”).
          </p>
        </div>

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

        {/* Personagens da mesa */}
        <div className="rounded-xl border border-zinc-800 divide-y divide-zinc-800">
          <label className="flex items-center gap-2 px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => setSelected(allSelected ? [] : selectable.map((r) => r.id))}
              className="accent-amber-500"
            />
            Todos
          </label>
          {rows.length === 0 && <p className="px-3 py-4 text-sm text-zinc-500">Nenhum personagem na mesa.</p>}
          {rows.map((row) => {
            const grant = grants[row.id];
            const usable = row.mode !== 'none' && canUseProgressionGrant(grant, row.mode, row.value);
            const last = history[row.id]?.[history[row.id].length - 1];
            return (
              <div key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
                <label className="flex items-center gap-2 min-w-[11rem] flex-1 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={row.mode === 'none'}
                    checked={selected.includes(row.id)}
                    onChange={() => toggle(row.id)}
                    className="accent-amber-500"
                  />
                  <span className="text-sm font-bold text-white">{row.name}</span>
                  {row.owner && <span className="text-[11px] text-zinc-500">@{row.owner}</span>}
                </label>
                <span className="text-xs font-mono text-zinc-300 w-24">
                  {row.mode === 'none' ? '—' : getProgressionLabel(row.value, row.mode)}
                </span>
                <span className="text-xs w-44" title={row.mode === 'none' ? MODE_BLOCK_REASON.none : undefined}>
                  {row.mode === 'none' ? (
                    <span className="text-zinc-500">{MODE_BLOCK_REASON.none}</span>
                  ) : grant ? (
                    <span className={usable ? 'text-amber-200 font-bold' : 'text-zinc-500'}>
                      {grant.remaining}× · até {getProgressionLabel(grant.cap, row.mode)}
                      {!usable && ' (no limite)'}
                    </span>
                  ) : (
                    <span className="text-zinc-500">Sem liberação</span>
                  )}
                </span>
                <div className="flex items-center gap-1.5">
                  {grant && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRevoke(row)}
                      className="trpg-btn-quiet trpg-btn-sm"
                      title="Remove a liberação deste personagem"
                    >
                      Revogar
                    </button>
                  )}
                  {last && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleUndo(row)}
                      className="trpg-btn-danger trpg-btn-sm"
                      title={`Desfaz a última subida (${getProgressionLabel(last.from, last.mode)} → ${getProgressionLabel(last.to, last.mode)})`}
                    >
                      <Icon name="undo" size={13} /> Desfazer {getProgressionLabel(last.to, last.mode)}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Dialog>
  );
}
