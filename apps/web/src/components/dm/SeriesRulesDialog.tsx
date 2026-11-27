import { useEffect, useState } from 'react';
import {
  ORDEM_SERIES_PRESETS,
  ORDEM_SERIES_RULE_DEFS,
  OrdemComprehensionLimitsMode,
  OrdemSeriesRules,
  buildSeriesPresetRules,
  countActiveSeriesRules,
  detectSeriesPreset,
  getSeriesRulesNotices,
  isSahSourceAllowed,
  normalizeOrdemSeriesRules,
} from '@totalrpg/shared';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';

interface SeriesRulesSelectorProps {
  value: OrdemSeriesRules;
  allowedSources?: string[] | null;
  readOnly?: boolean;
  compactHeader?: boolean;
  onChange?: (next: OrdemSeriesRules) => void;
}

export function SeriesRulesSelector({
  value,
  allowedSources,
  readOnly = false,
  compactHeader = false,
  onChange,
}: SeriesRulesSelectorProps) {
  const sahAllowed = isSahSourceAllowed(allowedSources);
  const rules = normalizeOrdemSeriesRules(value, allowedSources);
  const activePreset = detectSeriesPreset(rules, allowedSources);
  const activeCount = countActiveSeriesRules(rules, allowedSources);
  const notices = getSeriesRulesNotices(rules);

  const baseDefs = ORDEM_SERIES_RULE_DEFS.filter((d) => d.sourceId === 'ordem-base');
  const sahDefs = ORDEM_SERIES_RULE_DEFS.filter((d) => d.sourceId === 'sobrevivendo-ao-horror');

  function toggleRule(key: (typeof ORDEM_SERIES_RULE_DEFS)[number]['key']) {
    if (readOnly || !onChange) return;
    onChange(normalizeOrdemSeriesRules({ ...rules, [key]: !rules[key] }, allowedSources));
  }

  function setComprehensionMode(mode: OrdemComprehensionLimitsMode) {
    if (readOnly || !onChange) return;
    onChange(normalizeOrdemSeriesRules({ ...rules, comprehensionLimitsMode: mode }, allowedSources));
  }

  return (
    <div className="space-y-4">
      {/* Cabeçalho resumo / Presets (Estilos de Jogo da Ficha de Série, SaH p. 224) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
            Estilos de Jogo (Presets — Ficha de Série)
          </span>
          <span className="text-[11px] font-mono text-zinc-400">
            {activePreset === 'custom'
              ? `Personalizado (${activeCount} ativa${activeCount === 1 ? '' : 's'})`
              : `${ORDEM_SERIES_PRESETS.find((p) => p.id === activePreset)?.label} • ${activeCount} regra${
                  activeCount === 1 ? '' : 's'
                }`}
          </span>
        </div>

        {!readOnly && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ORDEM_SERIES_PRESETS.map((preset) => {
              const isSelected = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChange?.(buildSeriesPresetRules(preset.id, allowedSources))}
                  title={preset.subtitle}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    isSelected
                      ? 'bg-amber-950/50 border-amber-500 text-white shadow'
                      : 'bg-zinc-950 border-zinc-800 hover:border-zinc-600 text-zinc-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-extrabold">{preset.label}</span>
                    {isSelected && <Icon name="check" size={12} className="text-amber-400" />}
                  </div>
                  {!compactHeader && (
                    <span className="block text-[10px] text-zinc-400 mt-0.5 leading-snug">
                      {preset.subtitle}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Avisos de coexistência / adaptação entre regras */}
      {notices.length > 0 && (
        <div className="space-y-2">
          {notices.map((n) => (
            <div
              key={n.id}
              className={`p-2.5 rounded-xl border text-xs leading-relaxed ${
                n.tone === 'amber'
                  ? 'bg-amber-950/35 border-amber-700/70 text-amber-200'
                  : 'bg-sky-950/35 border-sky-700/70 text-sky-200'
              }`}
            >
              <strong className="block text-[11px] font-extrabold mb-0.5">
                <Icon name="info" size={13} /> {n.title}
              </strong>
              <span className="text-[11px] opacity-90">{n.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* Checklist 1: Livro Básico */}
      <div className="space-y-2">
        <span className="text-[11px] font-black uppercase tracking-wider text-zinc-300 block">
          Regras Opcionais do Livro Básico (OPRPG v1.3)
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {baseDefs.map((def) => {
            const on = rules[def.key];
            return (
              <button
                key={def.key}
                type="button"
                disabled={readOnly}
                aria-pressed={on}
                onClick={() => toggleRule(def.key)}
                className={`p-2.5 rounded-xl border text-left transition flex items-start gap-2.5 ${
                  readOnly ? 'cursor-default' : 'cursor-pointer'
                } ${
                  on
                    ? 'bg-emerald-950/35 border-emerald-600/80 text-zinc-100'
                    : 'bg-zinc-950/80 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <span
                  aria-hidden
                  className={`mt-0.5 w-4 h-4 shrink-0 rounded border flex items-center justify-center ${
                    on ? 'bg-emerald-600 border-emerald-400 text-white' : 'border-zinc-600 bg-zinc-900'
                  }`}
                >
                  {on && <Icon name="check" size={11} />}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-zinc-100">
                    {def.title}{' '}
                    <span className="text-[10px] font-normal text-zinc-500">({def.bookRef})</span>
                  </span>
                  <span className="block text-[11px] text-zinc-400 leading-snug mt-0.5">
                    {def.summary}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Checklist 2: Sobrevivendo ao Horror */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-red-300">
            Regras Opcionais — Sobrevivendo ao Horror v1.3
          </span>
          {!sahAllowed && (
            <span className="text-[10px] font-bold text-amber-300 bg-amber-950/50 border border-amber-800/70 px-2 py-0.5 rounded-full">
              Suplemento desativado na mesa
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {sahDefs.map((def) => {
            const on = sahAllowed && rules[def.key];
            const disabled = readOnly || !sahAllowed;
            return (
              <div
                key={def.key}
                className={`p-2.5 rounded-xl border transition ${
                  !sahAllowed
                    ? 'bg-zinc-950/40 border-zinc-800/60 opacity-45'
                    : on
                    ? 'bg-red-950/35 border-red-600/80'
                    : 'bg-zinc-950/80 border-zinc-800 hover:border-zinc-700'
                }`}
              >
                <button
                  type="button"
                  disabled={disabled}
                  aria-pressed={on}
                  onClick={() => toggleRule(def.key)}
                  className={`w-full text-left flex items-start gap-2.5 ${
                    disabled ? 'cursor-default' : 'cursor-pointer'
                  }`}
                >
                  <span
                    aria-hidden
                    className={`mt-0.5 w-4 h-4 shrink-0 rounded border flex items-center justify-center ${
                      on ? 'bg-red-600 border-red-400 text-white' : 'border-zinc-600 bg-zinc-900'
                    }`}
                  >
                    {on && <Icon name="check" size={11} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-zinc-100">
                      {def.title}{' '}
                      <span className="text-[10px] font-normal text-zinc-500">({def.bookRef})</span>
                    </span>
                    <span className="block text-[11px] text-zinc-400 leading-snug mt-0.5">
                      {def.summary}
                    </span>
                    {def.dmNote && (
                      <span className="block text-[10px] text-amber-300 mt-0.5">{def.dmNote}</span>
                    )}
                  </span>
                </button>

                {def.key === 'comprehensionLimits' && on && (
                  <div className="mt-2 pt-2 border-t border-red-900/50 flex flex-wrap items-center gap-1.5 pl-6">
                    <span className="text-[10px] font-bold text-zinc-300 mr-1">Modo:</span>
                    {(
                      [
                        ['slow', 'A: Aprendizado lento'],
                        ['field', 'B: Aprendizado em campo'],
                      ] as const
                    ).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        disabled={readOnly}
                        onClick={() => setComprehensionMode(m)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          readOnly ? 'cursor-default' : 'cursor-pointer'
                        } ${
                          rules.comprehensionLimitsMode === m
                            ? 'bg-red-700 text-white border-red-400'
                            : 'bg-zinc-900 text-zinc-400 border-zinc-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface SeriesRulesDialogProps {
  open: boolean;
  onClose: () => void;
  campaignName?: string;
  initialRules?: OrdemSeriesRules | null;
  allowedSources?: string[] | null;
  readOnly?: boolean;
  isSaving?: boolean;
  onSave?: (nextRules: OrdemSeriesRules) => Promise<void> | void;
}

export function SeriesRulesDialog({
  open,
  onClose,
  campaignName,
  initialRules,
  allowedSources,
  readOnly = false,
  isSaving = false,
  onSave,
}: SeriesRulesDialogProps) {
  const [draft, setDraft] = useState<OrdemSeriesRules>(() =>
    normalizeOrdemSeriesRules(initialRules, allowedSources)
  );

  useEffect(() => {
    if (open) {
      setDraft(normalizeOrdemSeriesRules(initialRules, allowedSources));
    }
  }, [open, initialRules, allowedSources]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title="Ficha de Série — Regras Opcionais"
      description={
        campaignName
          ? `${readOnly ? 'Regras ativas na mesa' : 'Combine livremente regras do Livro Básico e do Sobrevivendo ao Horror'}: ${campaignName}`
          : undefined
      }
      footer={
        readOnly ? (
          <button type="button" onClick={onClose} className="trpg-btn-primary">
            Fechar
          </button>
        ) : (
          <>
            <button type="button" onClick={onClose} className="trpg-btn-quiet">
              Cancelar
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={async () => {
                await onSave?.(normalizeOrdemSeriesRules(draft, allowedSources));
                onClose();
              }}
              className="trpg-btn-primary"
            >
              <Icon name="save" size={15} />
              {isSaving ? 'Salvando...' : 'Salvar Ficha de Série'}
            </button>
          </>
        )
      }
    >
      <div className="max-h-[68vh] overflow-y-auto pr-1">
        <SeriesRulesSelector
          value={draft}
          allowedSources={allowedSources}
          readOnly={readOnly}
          onChange={setDraft}
        />
      </div>
    </Dialog>
  );
}
