import { useState } from 'react';
import {
  OrdemAttributes,
  OrdemSheetData,
  OrdemDebilitatingInjury,
  OrdemPermanentLesao,
  OrdemPdResolvedState,
  INJURY_ATTRIBUTE_LABELS,
  rollInjuryAttribute1d6,
  getOrdemDiceRollCount,
} from '@totalrpg/shared';
import { Icon } from '../ui/Icon';
import { TempVitalBar } from '../TempVitalBar';

const ATTR_KEYS: Array<keyof OrdemAttributes> = ['agi', 'for', 'int', 'pre', 'vig'];

interface SahSheetInjuriesBannerProps {
  sheetData: OrdemSheetData;
  injuriesActive: boolean;
  debilitatingInjuriesActive: boolean;
  allowEdit: boolean;
  canEditVitals: boolean;
  effectiveVig: number;
  vigExtraDice: number;
  effectiveExpLevel: number;
  onUpdateSheet: (changes: Partial<OrdemSheetData>) => void;
  onRoll: (
    label: string,
    diceCount: number,
    sides: number,
    modifier: number,
    cursePrompt?: any,
    extraOpts?: { fixedRolls?: number[] }
  ) => void;
  onLogActivity?: (entry: {
    category: 'condition' | 'vital' | 'system';
    summary: string;
    details?: string;
    tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'purple';
  }) => void;
}

/**
 * Painel de Ferimentos Debilitantes (SaH p. 105) e Lesões Permanentes (OPRPG p. 174),
 * além do banner automático de teste de Vigor DT 10 ao iniciar o 2º turno morrendo na cena.
 */
export function SahSheetInjuriesBanner({
  sheetData,
  injuriesActive,
  debilitatingInjuriesActive,
  allowEdit,
  canEditVitals,
  effectiveVig,
  vigExtraDice,
  effectiveExpLevel,
  onUpdateSheet,
  onRoll,
  onLogActivity,
}: SahSheetInjuriesBannerProps) {
  const [selectedDebAttr, setSelectedDebAttr] = useState<keyof OrdemAttributes>('vig');
  const [selectedLesaoAttr, setSelectedLesaoAttr] = useState<keyof OrdemAttributes>('vig');
  const [feedback, setFeedback] = useState<string>('');

  const debInjuries = Array.isArray(sheetData.debilitatingInjuries)
    ? sheetData.debilitatingInjuries
    : [];
  const lesoes = Array.isArray(sheetData.permanentLesoes) ? sheetData.permanentLesoes : [];
  const lesaoPending = injuriesActive && Boolean(sheetData.lesaoCheckPending);

  const shouldRender =
    lesaoPending ||
    (debilitatingInjuriesActive && (debInjuries.length > 0 || allowEdit)) ||
    (injuriesActive && (lesoes.length > 0 || allowEdit)) ||
    Boolean(feedback);

  if (!shouldRender) return null;

  function showToast(msg: string) {
    setFeedback(msg);
    setTimeout(() => setFeedback((curr) => (curr === msg ? '' : curr)), 6000);
  }

  function addDebilitatingInjury(attr: keyof OrdemAttributes, sourceLabel?: string) {
    const nextItem: OrdemDebilitatingInjury = {
      id: `debinj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      attribute: attr,
      treatedInInterlude: false,
      createdAt: Date.now(),
      ...(sourceLabel ? { note: sourceLabel } : {}),
    };
    const nextList = [...debInjuries, nextItem];
    onUpdateSheet({ debilitatingInjuries: nextList });
    onLogActivity?.({
      category: 'condition',
      summary: `Ferimento Debilitante em ${INJURY_ATTRIBUTE_LABELS[attr]} (-1d20)`,
      details:
        attr === 'vig'
          ? `Também reduz PV máximos em -${effectiveExpLevel}`
          : undefined,
      tone: 'danger',
    });
  }

  function handleRollDebilitating1d6() {
    const d6 = Math.floor(Math.random() * 6) + 1;
    const attr = rollInjuryAttribute1d6(d6);
    onRoll(`Ferimento Debilitante (1d6)`, 1, 6, 0, undefined, { fixedRolls: [d6] });
    if (!attr) {
      showToast(`1d6 = ${d6}: Ferimento superficial (sem penalidade mecânica).`);
      onLogActivity?.({
        category: 'condition',
        summary: '1d6 = 6: Ferimento superficial (sem perda de atributo)',
        tone: 'success',
      });
      return;
    }
    addDebilitatingInjury(attr, `1d6 = ${d6}`);
    showToast(
      `1d6 = ${d6}: Ferimento Debilitante em ${INJURY_ATTRIBUTE_LABELS[attr]} (-1d20${
        attr === 'vig' ? ` e -${effectiveExpLevel} PV máx.` : ''
      }).`
    );
  }

  function handleRollVigorLesaoDt10() {
    const diceInput = effectiveVig + vigExtraDice;
    const rollCount = getOrdemDiceRollCount(diceInput);
    const rolls = Array.from({ length: rollCount }, () => Math.floor(Math.random() * 20) + 1);
    const kept = diceInput <= 0 ? Math.min(...rolls) : Math.max(...rolls);
    onRoll('Teste de Lesão (Vigor DT 10)', diceInput, 20, 0, undefined, { fixedRolls: rolls });

    if (kept >= 10) {
      onUpdateSheet({ lesaoCheckPending: false, lesaoCheckedInScene: true });
      showToast(`Sucesso em Vigor (${kept} vs DT 10): resistiu sem sofrer lesão.`);
      onLogActivity?.({
        category: 'condition',
        summary: `Passou no teste de Lesão (Vigor ${kept} vs DT 10)`,
        tone: 'success',
      });
      return;
    }

    const d6 = Math.floor(Math.random() * 6) + 1;
    const attr = rollInjuryAttribute1d6(d6);
    if (!attr) {
      onUpdateSheet({ lesaoCheckPending: false, lesaoCheckedInScene: true });
      showToast(`Falhou (${kept} vs DT 10), mas rolou 1d6 = ${d6}: escapou sem perder atributo.`);
      onLogActivity?.({
        category: 'condition',
        summary: `Falhou em Vigor DT 10 (${kept}), 1d6 = 6 (sem perda de atributo)`,
        tone: 'warning',
      });
      return;
    }

    const nextLesao: OrdemPermanentLesao = {
      id: `lesao-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      attribute: attr,
      createdAt: Date.now(),
      note: `Vigor ${kept} vs DT 10 • 1d6=${d6}`,
    };
    onUpdateSheet({
      lesaoCheckPending: false,
      lesaoCheckedInScene: true,
      permanentLesoes: [...lesoes, nextLesao],
    });
    showToast(
      `Falhou em Vigor (${kept} vs DT 10) → 1d6 = ${d6}: sofreu Lesão permanente (-1 ${INJURY_ATTRIBUTE_LABELS[attr]})!`
    );
    onLogActivity?.({
      category: 'condition',
      summary: `Sofreu Lesão permanente: -1 ${INJURY_ATTRIBUTE_LABELS[attr]} (Vigor ${kept} vs DT 10, 1d6=${d6})`,
      tone: 'danger',
    });
  }

  function addManualLesao(attr: keyof OrdemAttributes) {
    const nextLesao: OrdemPermanentLesao = {
      id: `lesao-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      attribute: attr,
      createdAt: Date.now(),
    };
    onUpdateSheet({ permanentLesoes: [...lesoes, nextLesao] });
  }

  return (
    <div className="flex flex-col gap-3">
      {lesaoPending && (
        <div
          role="alert"
          className="bg-red-950/60 border border-red-600/80 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow"
        >
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-red-200 flex items-center gap-1.5">
              <Icon name="skull" size={14} /> 2º Turno Morrendo na Cena — Teste de Lesão (OPRPG p. 174)
            </p>
            <p className="text-xs text-red-100/90 mt-0.5">
              Faça um teste de <strong>Vigor (DT 10)</strong>. Se falhar, perde 1 ponto permanente em um atributo sorteado (1d6).
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canEditVitals && (
              <button
                type="button"
                onClick={handleRollVigorLesaoDt10}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow"
              >
                <Icon name="d20" size={14} /> Rolar Vigor DT 10
              </button>
            )}
            {allowEdit && (
              <button
                type="button"
                onClick={() =>
                  onUpdateSheet({ lesaoCheckPending: false, lesaoCheckedInScene: true })
                }
                className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs text-zinc-300 cursor-pointer"
              >
                Dispensar
              </button>
            )}
          </div>
        </div>
      )}

      {feedback && (
        <div className="px-3.5 py-2 rounded-lg bg-amber-950/60 border border-amber-700/70 text-xs font-semibold text-amber-200">
          {feedback}
        </div>
      )}

      {((debilitatingInjuriesActive && (debInjuries.length > 0 || allowEdit)) ||
        (injuriesActive && (lesoes.length > 0 || allowEdit))) && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 flex flex-col gap-3">
          {debilitatingInjuriesActive && (debInjuries.length > 0 || allowEdit) && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-red-300 flex items-center gap-1 mr-1">
                  <Icon name="heart-pulse" size={13} /> Ferimentos Debilitantes:
                </span>
                {debInjuries.length === 0 ? (
                  <span className="text-xs text-zinc-500">Nenhum ativo</span>
                ) : (
                  debInjuries.map((inj) => (
                    <span
                      key={inj.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-950/60 border border-red-800/80 text-xs font-semibold text-red-200"
                    >
                      <span>
                        {INJURY_ATTRIBUTE_LABELS[inj.attribute]} (-1d20
                        {inj.attribute === 'vig' ? `, -${effectiveExpLevel} PV` : ''})
                      </span>
                      {inj.treatedInInterlude && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-700 text-[10px] text-emerald-300 font-bold">
                          ✓ Tratado (Dormir cura)
                        </span>
                      )}
                      {allowEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateSheet({
                                debilitatingInjuries: debInjuries.map((x) =>
                                  x.id === inj.id
                                    ? { ...x, treatedInInterlude: !x.treatedInInterlude }
                                    : x
                                ),
                              })
                            }
                            title="Alternar tratamento de Medicina DT 20 no interlúdio"
                            className="text-emerald-300 hover:text-emerald-200 cursor-pointer"
                          >
                            <Icon name="check" size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateSheet({
                                debilitatingInjuries: debInjuries.filter((x) => x.id !== inj.id),
                              })
                            }
                            aria-label="Remover ferimento debilitante"
                            className="text-red-300 hover:text-white cursor-pointer"
                          >
                            <Icon name="x" size={12} />
                          </button>
                        </>
                      )}
                    </span>
                  ))
                )}
              </div>

              {allowEdit && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleRollDebilitating1d6}
                    className="px-2 py-1 rounded bg-red-950/70 hover:bg-red-800 border border-red-700/70 text-[11px] font-bold text-red-200 cursor-pointer flex items-center gap-1"
                  >
                    <Icon name="d6" size={12} /> 1d6
                  </button>
                  <select
                    value={selectedDebAttr}
                    onChange={(e) => setSelectedDebAttr(e.target.value as keyof OrdemAttributes)}
                    aria-label="Atributo do ferimento debilitante"
                    className="bg-zinc-950 border border-zinc-700 rounded px-1.5 py-1 text-[11px] text-zinc-200"
                  >
                    {ATTR_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {INJURY_ATTRIBUTE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => addDebilitatingInjury(selectedDebAttr)}
                    className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] font-bold text-zinc-100 cursor-pointer flex items-center gap-1"
                  >
                    <Icon name="plus" size={11} /> Aplicar
                  </button>
                </div>
              )}
            </div>
          )}

          {injuriesActive && (lesoes.length > 0 || allowEdit) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/80 first:border-t-0 first:pt-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1 mr-1">
                  <Icon name="skull" size={13} /> Lesões Permanentes:
                </span>
                {lesoes.length === 0 ? (
                  <span className="text-xs text-zinc-500">Nenhuma</span>
                ) : (
                  lesoes.map((l) => (
                    <span
                      key={l.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-950/60 border border-amber-700/70 text-xs font-semibold text-amber-200"
                    >
                      <span>-1 {INJURY_ATTRIBUTE_LABELS[l.attribute]} permanente</span>
                      {allowEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSheet({
                              permanentLesoes: lesoes.filter((x) => x.id !== l.id),
                            })
                          }
                          aria-label="Remover lesão permanente"
                          className="text-amber-300 hover:text-white cursor-pointer"
                        >
                          <Icon name="x" size={12} />
                        </button>
                      )}
                    </span>
                  ))
                )}
              </div>

              {allowEdit && (
                <div className="flex items-center gap-1.5">
                  <select
                    value={selectedLesaoAttr}
                    onChange={(e) => setSelectedLesaoAttr(e.target.value as keyof OrdemAttributes)}
                    aria-label="Atributo da lesão permanente"
                    className="bg-zinc-950 border border-zinc-700 rounded px-1.5 py-1 text-[11px] text-zinc-200"
                  >
                    {ATTR_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {INJURY_ATTRIBUTE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => addManualLesao(selectedLesaoAttr)}
                    className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] font-bold text-zinc-100 cursor-pointer flex items-center gap-1"
                  >
                    <Icon name="plus" size={11} /> Lesão
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface SahPdVitalPanelProps {
  pdState: OrdemPdResolvedState;
  pdMaxOverride?: number | null;
  bonusFromPowers: number;
  isEditMode: boolean;
  canEditVitals: boolean;
  onAdjustSpendOrRecover: (delta: number) => void;
  onSetPdValues: (current: number, maxOverride: number | null) => void;
  onSufferMentalDamage: (amount: number) => void;
  onStabilizeMentalState: () => void;
}

/**
 * Cartão unificado de Pontos de Determinação (SaH p. 104–105),
 * substituindo visualmente SAN e PE na ficha preservando seus valores originais.
 */
export function SahPdVitalPanel({
  pdState,
  pdMaxOverride,
  bonusFromPowers,
  isEditMode,
  canEditVitals,
  onAdjustSpendOrRecover,
  onSetPdValues,
  onSufferMentalDamage,
  onStabilizeMentalState,
}: SahPdVitalPanelProps) {
  const [customMentalDmg, setCustomMentalDmg] = useState('');
  const percent = Math.max(
    0,
    Math.min(100, (pdState.pdCurrent / Math.max(1, pdState.effectivePdMax)) * 100)
  );
  const tick = 50; // metade do máximo

  return (
    <div
      className="trpg-vital md:col-span-2"
      style={{ ['--vital-color' as string]: 'var(--trpg-pe)' }}
    >
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <span className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ background: 'var(--trpg-pe)' }}
            aria-hidden="true"
          />
          <span className="text-sm font-semibold text-zinc-200">
            Pontos de Determinação (PD)
          </span>
          <span className="trpg-badge bg-amber-950/60! text-amber-200! text-[10px]">
            Sem Sanidade (PE + SAN preservados)
          </span>
          {pdState.isEnlouquecendo ? (
            <span className="trpg-badge bg-red-950! text-red-200!">Enlouquecendo</span>
          ) : pdState.isPerturbado ? (
            <span className="trpg-badge bg-amber-950! text-amber-200!">Perturbado</span>
          ) : (
            <span className="trpg-badge bg-emerald-950/70! text-emerald-300!">Determinado</span>
          )}
        </span>

        {isEditMode && canEditVitals ? (
          <div className="flex items-center gap-1 trpg-num text-sm">
            <input
              type="number"
              aria-label="PD atual"
              value={pdState.pdCurrent}
              onChange={(e) =>
                onSetPdValues(Number(e.target.value), pdMaxOverride ?? null)
              }
              className="w-16 trpg-input min-h-0! py-1! px-1.5! text-center"
            />
            <span className="text-zinc-500">/</span>
            <input
              type="number"
              aria-label="PD base máximo"
              value={pdMaxOverride ?? pdState.basePdMax}
              onChange={(e) => {
                const v = Number(e.target.value);
                onSetPdValues(
                  pdState.pdCurrent,
                  Number.isFinite(v) && v >= 1 ? Math.trunc(v) : null
                );
              }}
              className="w-16 trpg-input min-h-0! py-1! px-1.5! text-center"
            />
            {bonusFromPowers !== 0 && (
              <span className="text-emerald-300 text-xs">
                ({bonusFromPowers > 0 ? `+${bonusFromPowers}` : bonusFromPowers})
              </span>
            )}
            {typeof pdMaxOverride === 'number' && (
              <button
                type="button"
                onClick={() => onSetPdValues(pdState.pdCurrent, null)}
                title="Voltar ao PD automático da classe/NEX"
                className="px-1.5 py-0.5 rounded bg-zinc-800 text-[10px] text-zinc-300 cursor-pointer"
              >
                Auto
              </button>
            )}
          </div>
        ) : (
          <div className="text-right leading-none">
            <span className="trpg-num text-[1.75rem] font-semibold text-zinc-100">
              {pdState.pdCurrent}
            </span>
            <span className="trpg-num text-base text-zinc-500">
              {' '}
              / {pdState.effectivePdMax}
            </span>
            {bonusFromPowers !== 0 && (
              <span className="block text-xs text-emerald-300 mt-1">
                {bonusFromPowers > 0 ? `+${bonusFromPowers}` : bonusFromPowers} de poderes/itens
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <div
          className="trpg-meter h-3!"
          role="meter"
          aria-label="Pontos de Determinação"
          aria-valuemin={0}
          aria-valuemax={pdState.effectivePdMax}
          aria-valuenow={pdState.pdCurrent}
        >
          <div
            className="trpg-meter-fill"
            style={{ width: `${percent}%`, background: 'var(--trpg-pe)' }}
          />
          <div className="trpg-meter-ticks" style={{ ['--tick' as string]: `${tick}%` }} />
        </div>
        <TempVitalBar
          current={pdState.tempPd}
          max={pdState.tempPdMax}
          barId="pe"
          size="md"
        />
      </div>

      {canEditVitals && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-4 gap-1" role="group" aria-label="Gastar ou recuperar PD">
            {[-5, -1, +1, +5].map((delta) => (
              <button
                key={delta}
                type="button"
                onClick={() => onAdjustSpendOrRecover(delta)}
                title={
                  delta < 0
                    ? 'Gastar PD (uso de habilidades/rituais — não causa Perturbado/Enlouquecendo)'
                    : 'Recuperar PD (recuperar ≥1 PD encerra Enlouquecendo)'
                }
                className={`min-h-9 rounded-md trpg-num text-sm font-semibold border transition-colors cursor-pointer ${
                  delta < 0
                    ? 'border-zinc-800 text-amber-300 hover:bg-amber-950/60 hover:border-amber-800'
                    : 'border-zinc-800 text-emerald-300 hover:bg-emerald-950/60 hover:border-emerald-900'
                }`}
              >
                {delta > 0 ? `+${delta} PD` : `${delta} PD`}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-zinc-800/80">
            <span className="text-[11px] font-bold text-purple-300 flex items-center gap-1">
              <Icon name="brain" size={13} /> Dano Mental:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {[1, 2, 5, 10].map((dmg) => (
                <button
                  key={dmg}
                  type="button"
                  onClick={() => onSufferMentalDamage(dmg)}
                  title={`Sofrer ${dmg} de dano mental (abaixo da metade = Perturbado; > PD atuais = Enlouquecendo)`}
                  className="px-2 py-1 rounded bg-purple-950/70 hover:bg-purple-800 border border-purple-800/70 text-[11px] font-mono font-bold text-purple-200 cursor-pointer"
                >
                  -{dmg}
                </button>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = Math.trunc(Number(customMentalDmg));
                  if (val > 0) {
                    onSufferMentalDamage(val);
                    setCustomMentalDmg('');
                  }
                }}
                className="flex items-center gap-1"
              >
                <input
                  type="number"
                  min={1}
                  placeholder="Dano"
                  value={customMentalDmg}
                  onChange={(e) => setCustomMentalDmg(e.target.value)}
                  className="w-14 bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 text-[11px] font-mono text-zinc-100"
                />
                <button
                  type="submit"
                  className="px-2 py-0.5 rounded bg-red-950/80 hover:bg-red-800 border border-red-800 text-[11px] font-bold text-red-200 cursor-pointer"
                >
                  Aplicar
                </button>
              </form>
              {pdState.isEnlouquecendo && (
                <button
                  type="button"
                  onClick={onStabilizeMentalState}
                  title="Acalmar (Diplomacia/Religião DT 20) ou recuperar 1+ PD"
                  className="px-2 py-0.5 rounded bg-emerald-950/80 hover:bg-emerald-800 border border-emerald-700 text-[11px] font-bold text-emerald-200 cursor-pointer"
                >
                  Acalmar
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
