import { useState } from 'react';
import {
  DEFAULT_HORROR_SCENE_STATE,
  HorrorChaseScore,
  HorrorSceneMode,
  HorrorSceneState,
  HorrorStealthScore,
  OrdemAttributes,
  SAH_CHASE_EVENTS_TABLE,
  SAH_FEAR_EFFECTS_TABLE,
  SAH_INVESTIGATION_EVENTS,
  SAH_STEALTH_EVENTS_TABLE,
  SahSceneTableEntry,
  SceneTableApplyPreset,
  adjustFearTextMentalDamageForPd,
} from '@totalrpg/shared';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';

export interface HorrorDirectorCharacter {
  id: string;
  name: string;
  portraitUrl?: string;
}

interface HorrorSceneDirectorProps {
  scene: HorrorSceneState | null | undefined;
  characters: HorrorDirectorCharacter[];
  onChangeScene: (next: HorrorSceneState) => void;
  onApplyPresetToCharacters: (
    targetCharacterIds: string[],
    preset: SceneTableApplyPreset,
    chosenAttribute?: keyof OrdemAttributes
  ) => Promise<string[] | void> | void;
  /** Desconta 1 rodada dos efeitos/condições com duração em rodadas; devolve o que mudou */
  onNextRound?: () => Promise<string[]>;
  /** Quantos personagens têm efeitos contando rodadas agora */
  timedEffectsCount?: number;
  /** Regra opcional Sem Sanidade (PD) ativa na mesa */
  determinationPoints?: boolean;
}

const MODE_TABS: Array<{
  id: HorrorSceneMode;
  label: string;
  icon: string;
  badge?: string;
}> = [
  { id: 'investigation', label: 'Investigação c/ Urgência', icon: 'search', badge: '2d6' },
  { id: 'chase', label: 'Perseguição', icon: 'footprints', badge: '1d20' },
  { id: 'stealth', label: 'Furtividade & Visibilidade', icon: 'eye-off', badge: '1d20' },
  { id: 'fear', label: 'Medo em Jogo', icon: 'skull', badge: '2d10' },
];

const ATTR_LABELS: Array<{ key: keyof OrdemAttributes; label: string; d10Range: string }> = [
  { key: 'agi', label: 'Agilidade (AGI)', d10Range: '1–2' },
  { key: 'for', label: 'Força (FOR)', d10Range: '3–4' },
  { key: 'int', label: 'Intelecto (INT)', d10Range: '5–6' },
  { key: 'pre', label: 'Presença (PRE)', d10Range: '7–8' },
  { key: 'vig', label: 'Vigor (VIG)', d10Range: '9–10' },
];

function ensureScene(raw?: HorrorSceneState | null): HorrorSceneState {
  if (!raw) return structuredClone(DEFAULT_HORROR_SCENE_STATE);
  return {
    ...DEFAULT_HORROR_SCENE_STATE,
    ...raw,
    investigation: {
      ...DEFAULT_HORROR_SCENE_STATE.investigation,
      ...(raw.investigation || {}),
    },
    chase: {
      ...DEFAULT_HORROR_SCENE_STATE.chase,
      ...(raw.chase || {}),
      groupScore: {
        ...DEFAULT_HORROR_SCENE_STATE.chase.groupScore,
        ...(raw.chase?.groupScore || {}),
      },
      perCharacter: { ...(raw.chase?.perCharacter || {}) },
    },
    stealth: {
      ...DEFAULT_HORROR_SCENE_STATE.stealth,
      ...(raw.stealth || {}),
      groupScore: {
        ...DEFAULT_HORROR_SCENE_STATE.stealth.groupScore,
        ...(raw.stealth?.groupScore || {}),
      },
      perCharacter: { ...(raw.stealth?.perCharacter || {}) },
    },
  };
}

function visibilityTone(vis: number): { label: string; className: string } {
  if (vis <= 0) {
    return {
      label: 'Escondido',
      className: 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60',
    };
  }
  if (vis === 1) {
    return {
      label: 'Atenção',
      className: 'bg-amber-950/70 text-amber-300 border-amber-700/60',
    };
  }
  if (vis === 2) {
    return {
      label: 'Quase visto',
      className: 'bg-orange-950/80 text-orange-200 border-orange-600/70',
    };
  }
  return {
    label: 'Visto / Exposto!',
    className: 'bg-red-950/90 text-red-200 border-red-500 animate-pulse',
  };
}

export function HorrorSceneDirector({
  scene: rawScene,
  characters,
  onChangeScene,
  onApplyPresetToCharacters,
  onNextRound,
  timedEffectsCount = 0,
  determinationPoints = false,
}: HorrorSceneDirectorProps) {
  const [roundBusy, setRoundBusy] = useState(false);
  const current = ensureScene(rawScene);
  const [viewingTab, setViewingTab] = useState<Exclude<HorrorSceneMode, 'none'>>(
    current.activeMode !== 'none' ? current.activeMode : 'investigation'
  );

  // Modal de escolha de alvo (e atributo, se necessário) para aplicar efeito da tabela na ficha
  const [applyModal, setApplyModal] = useState<{
    entry: SahSceneTableEntry;
    preset: SceneTableApplyPreset;
  } | null>(null);
  const [selectedCharIds, setSelectedCharIds] = useState<string[]>([]);
  const [chosenAttr, setChosenAttr] = useState<keyof OrdemAttributes>('agi');
  const [applyBusy, setApplyBusy] = useState(false);
  const [toast, setToast] = useState('');

  // Modal rápido para aplicar ajuste de Visibilidade da Tabela 2.4 em 1 alvo
  const [stealthVisModal, setStealthVisModal] = useState<{
    entry: SahSceneTableEntry;
    amount: number;
  } | null>(null);

  function flash(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? '' : prev)), msg.length > 80 ? 6000 : 2800);
  }

  function update(patch: Partial<HorrorSceneState>) {
    onChangeScene({ ...current, ...patch });
  }

  function activateTabAsLiveScene(tab: Exclude<HorrorSceneMode, 'none'>) {
    setViewingTab(tab);
    if (tab === 'fear') return;
    update({ activeMode: tab, showOnMonitor: true });
  }

  function updateChaseChar(charId: string, fn: (prev: HorrorChaseScore) => HorrorChaseScore) {
    const prevScore = current.chase.perCharacter[charId] || { successes: 0, failures: 0 };
    const nextScore = fn(prevScore);
    update({
      activeMode: current.activeMode === 'none' ? 'chase' : current.activeMode,
      chase: {
        ...current.chase,
        perCharacter: {
          ...current.chase.perCharacter,
          [charId]: {
            successes: Math.max(0, nextScore.successes),
            failures: Math.max(0, nextScore.failures),
          },
        },
      },
    });
  }

  function updateStealthChar(charId: string, fn: (prev: HorrorStealthScore) => HorrorStealthScore) {
    const prevScore = current.stealth.perCharacter[charId] || { visibility: 0, advances: 0 };
    const nextScore = fn(prevScore);
    update({
      activeMode: current.activeMode === 'none' ? 'stealth' : current.activeMode,
      stealth: {
        ...current.stealth,
        perCharacter: {
          ...current.stealth.perCharacter,
          [charId]: {
            visibility: Math.max(0, nextScore.visibility),
            advances: Math.max(0, nextScore.advances),
          },
        },
      },
    });
  }

  function applyVisibilityEventToGroup(amount: number, label: string) {
    if (characters.length === 0) {
      update({
        activeMode: 'stealth',
        stealth: {
          ...current.stealth,
          groupScore: {
            ...current.stealth.groupScore,
            visibility: Math.max(0, current.stealth.groupScore.visibility + amount),
          },
        },
      });
    } else {
      const nextMap: Record<string, HorrorStealthScore> = { ...current.stealth.perCharacter };
      for (const ch of characters) {
        const prev = nextMap[ch.id] || { visibility: 0, advances: 0 };
        nextMap[ch.id] = {
          ...prev,
          visibility: Math.max(0, prev.visibility + amount),
        };
      }
      update({
        activeMode: 'stealth',
        stealth: {
          ...current.stealth,
          perCharacter: nextMap,
        },
      });
    }
    flash(`${label}: Visibilidade ${amount >= 0 ? `+${amount}` : amount} aplicada ao grupo.`);
  }

  function openApplyPreset(entry: SahSceneTableEntry, preset: SceneTableApplyPreset) {
    if (characters.length === 0) {
      flash('Nenhum personagem vinculado à mesa ainda.');
      return;
    }
    if (preset.targetMode === 'group' && !preset.requiresAttributeChoice) {
      setSelectedCharIds(characters.map((c) => c.id));
    } else {
      setSelectedCharIds([characters[0].id]);
    }
    setChosenAttr('agi');
    setApplyModal({ entry, preset });
  }

  async function confirmApplyPreset() {
    if (!applyModal || selectedCharIds.length === 0) return;
    setApplyBusy(true);
    try {
      const notes = await onApplyPresetToCharacters(
        selectedCharIds,
        applyModal.preset,
        applyModal.preset.requiresAttributeChoice ? chosenAttr : undefined
      );
      const extra = Array.isArray(notes) && notes.length ? ` ${notes.join(' • ')}` : '';
      flash(`"${applyModal.preset.effectName}" aplicado em ${selectedCharIds.length} ficha(s).${extra}`);
      setApplyModal(null);
    } finally {
      setApplyBusy(false);
    }
  }

  function renderTableRows(entries: SahSceneTableEntry[], diceHeader: string) {
    return (
      <div className="rounded-xl border border-zinc-800 overflow-hidden bg-zinc-950/60">
        <div className="grid grid-cols-[4.5rem_1fr] sm:grid-cols-[5rem_12rem_1fr_auto] gap-3 px-3.5 py-2 bg-zinc-900/90 border-b border-zinc-800 text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
          <span>{diceHeader}</span>
          <span className="hidden sm:block">Evento / Efeito</span>
          <span>Descrição</span>
          <span className="hidden sm:block text-right">Ficha / Placar</span>
        </div>
        <div className="divide-y divide-zinc-800/80">
          {entries.map((row) => (
            <div
              key={row.id}
              className="grid grid-cols-1 sm:grid-cols-[5rem_12rem_1fr_auto] gap-2.5 sm:gap-3 px-3.5 py-3 items-start hover:bg-zinc-900/40 transition"
            >
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-700 font-mono text-xs font-extrabold text-amber-300">
                  {row.rollLabel}
                </span>
                <strong className="sm:hidden text-xs font-bold text-zinc-100">{row.title}</strong>
              </div>

              <div className="hidden sm:flex flex-col gap-0.5">
                <strong className="text-xs font-bold text-zinc-100 leading-snug">
                  {row.title}
                </strong>
                {row.checkLabel && (
                  <span className="text-[10px] font-mono text-amber-400/90">{row.checkLabel}</span>
                )}
              </div>

              <div className="text-xs text-zinc-300 leading-relaxed">
                {row.checkLabel && (
                  <span className="sm:hidden block text-[10px] font-mono text-amber-400 mb-0.5">
                    {row.checkLabel}
                  </span>
                )}
                {determinationPoints
                  ? adjustFearTextMentalDamageForPd(row.description).replace(/\bSAN\b/g, 'PD')
                  : row.description}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {row.effects?.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => openApplyPreset(row, preset)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap ${
                      preset.buttonLabel.toLowerCase().includes('passou') ||
                      preset.buttonLabel.includes('+')
                        ? 'bg-emerald-950/70 hover:bg-emerald-700 text-emerald-200 hover:text-white border-emerald-700/70'
                        : 'bg-red-950/70 hover:bg-red-700 text-red-200 hover:text-white border-red-800/70'
                    }`}
                  >
                    <Icon name="zap" size={12} /> {preset.buttonLabel}
                  </button>
                ))}

                {row.visibilityDelta && (
                  <button
                    type="button"
                    onClick={() => {
                      if (row.visibilityDelta!.target === 'group') {
                        applyVisibilityEventToGroup(row.visibilityDelta!.amount, row.title);
                      } else if (characters.length > 0) {
                        setStealthVisModal({
                          entry: row,
                          amount: row.visibilityDelta!.amount,
                        });
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-950/70 hover:bg-amber-600 text-amber-200 hover:text-white border border-amber-700/70 transition cursor-pointer whitespace-nowrap"
                  >
                    <Icon name="eye" size={12} />{' '}
                    {row.visibilityDelta.target === 'group'
                      ? `Grupo ${row.visibilityDelta.amount > 0 ? `+${row.visibilityDelta.amount}` : row.visibilityDelta.amount} Vis.`
                      : `Alvo ${row.visibilityDelta.amount > 0 ? `+${row.visibilityDelta.amount}` : row.visibilityDelta.amount} Vis.`}
                  </button>
                )}

                {row.id === 'sah-tbl-inv-3' && (
                  <button
                    type="button"
                    onClick={() => {
                      update({
                        activeMode: 'investigation',
                        investigation: {
                          ...current.investigation,
                          roundsRemaining: Math.max(0, current.investigation.roundsRemaining - 1),
                        },
                      });
                      flash('Rodadas disponíveis reduzidas em -1.');
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-zinc-900 hover:bg-amber-700 text-amber-300 hover:text-white border border-zinc-700 transition cursor-pointer whitespace-nowrap"
                  >
                    -1 Rodada
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const groupTotalVisibility =
    characters.length > 0
      ? characters.reduce(
          (sum, ch) => sum + (current.stealth.perCharacter[ch.id]?.visibility || 0),
          0
        )
      : current.stealth.groupScore.visibility;

  const isThisTabLive = current.activeMode !== 'none' && current.activeMode === viewingTab;

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col gap-5 shadow-lg">
      {/* CABEÇALHO GLOBAL DO DIRETOR DE CENAS */}
      <div className="flex flex-col gap-3 border-b border-zinc-800 pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-zinc-100 flex items-center gap-2">
              <Icon name="eye" /> Diretor de Cenas de Horror
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Controle exclusivo do Mestre para placares na TV e fichas individuais, com consulta completa às tabelas e aplicação em 1 clique nas fichas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onNextRound && (
              <button
                type="button"
                disabled={roundBusy}
                onClick={async () => {
                  setRoundBusy(true);
                  try {
                    const notes = await onNextRound();
                    flash(notes.length ? `Próxima rodada: ${notes.join(' • ')}` : 'Próxima rodada: nenhum efeito de rodada ativo.');
                  } finally {
                    setRoundBusy(false);
                  }
                }}
                title="Desconta 1 rodada dos efeitos aplicados pelas tabelas e remove os que terminaram (ex.: obstáculo, atordoado, paralisado → abalado)"
                className="px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-zinc-100 border border-zinc-600 text-xs font-bold transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                <Icon name="refresh" size={13} /> Próxima rodada
                {timedEffectsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-600 text-white text-[10px]" aria-label={`${timedEffectsCount} ficha(s) com efeitos de rodada`}>
                    {timedEffectsCount}
                  </span>
                )}
              </button>
            )}
            {current.activeMode !== 'none' ? (
              <>
                <span className="px-3 py-1.5 rounded-xl bg-emerald-950/70 border border-emerald-700/70 text-xs font-bold text-emerald-200 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Cena ativa:{' '}
                  {MODE_TABS.find((m) => m.id === current.activeMode)?.label || current.activeMode}
                </span>
                <button
                  type="button"
                  onClick={() => update({ activeMode: 'none' })}
                  className="px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-red-950 text-zinc-300 hover:text-red-200 border border-zinc-700 text-xs font-bold transition cursor-pointer"
                >
                  Desativar Placar Ativo
                </button>
              </>
            ) : (
              <span className="px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-400">
                Nenhum placar transmitido no momento
              </span>
            )}
          </div>
        </div>

        {/* CONTROLES DE TRANSMISSÃO NA TV & VINHETA OPCIONAL */}
        <div className="flex flex-wrap items-center gap-4 bg-zinc-950/80 border border-zinc-800 rounded-xl px-3.5 py-2.5">
          <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={current.showOnMonitor}
              onChange={(e) => update({ showOnMonitor: e.target.checked })}
              className="w-4 h-4 accent-amber-500"
            />
            <span>Exibir faixa compacta no topo do 2º Monitor (TV)</span>
          </label>

          <span className="hidden sm:block w-px h-4 bg-zinc-800" />

          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={current.linkVignetteToTension}
              onChange={(e) => update({ linkVignetteToTension: e.target.checked })}
              className="w-4 h-4 accent-red-500"
            />
            <span>
              Vincular vinheta de tensão da TV às falhas / visibilidade / urgência{' '}
              <em className="text-zinc-500 not-italic">(opcional)</em>
            </span>
          </label>
        </div>

        {/* SUB-ABAS DAS 4 MECÂNICAS */}
        <div className="flex flex-wrap gap-2">
          {MODE_TABS.map((tab) => {
            const selected = viewingTab === tab.id;
            const live = current.activeMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewingTab(tab.id as Exclude<HorrorSceneMode, 'none'>)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer flex items-center gap-1.5 ${
                  selected
                    ? 'bg-amber-600 text-white border-amber-400 shadow'
                    : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
                }`}
              >
                <Icon name={tab.icon} size={14} />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span className="px-1.5 py-0.5 rounded bg-black/30 font-mono text-[10px]">
                    {tab.badge}
                  </span>
                )}
                {live && (
                  <span
                    className="w-2 h-2 rounded-full bg-emerald-300"
                    title="Transmitindo agora"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="rounded-xl bg-emerald-950/60 border border-emerald-700/70 px-3.5 py-2 text-xs font-semibold text-emerald-200 flex items-center gap-2"
        >
          <Icon name="check" size={14} /> {toast}
        </div>
      )}

      {/* ==================== 1. INVESTIGAÇÃO COM URGÊNCIA ==================== */}
      {viewingTab === 'investigation' && (
        <div className="flex flex-col gap-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-zinc-100">
                  Contador de Rodadas Disponíveis (Exibido apenas no 2º Monitor)
                </h4>
                <p className="text-[11px] text-zinc-400">
                  Os jogadores acompanham a contagem na TV; não aparece nas fichas individuais.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  isThisTabLive
                    ? update({ activeMode: 'none' })
                    : activateTabAsLiveScene('investigation')
                }
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  isThisTabLive
                    ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                    : 'bg-amber-600 hover:bg-amber-500 text-white'
                }`}
              >
                {isThisTabLive ? 'Transmitindo na TV ✓' : 'Ativar Investigação na TV'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-6">
                <label className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
                  Rótulo na TV
                </label>
                <input
                  type="text"
                  value={current.investigation.label}
                  onChange={(e) =>
                    update({
                      investigation: { ...current.investigation, label: e.target.value },
                    })
                  }
                  placeholder="Ex: Investigação com Urgência — A polícia chega em..."
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[10px] uppercase text-amber-400 font-bold mb-1">
                  Rodadas Restantes
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        activeMode: 'investigation',
                        investigation: {
                          ...current.investigation,
                          roundsRemaining: Math.max(0, current.investigation.roundsRemaining - 1),
                        },
                      })
                    }
                    className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg text-sm font-bold text-white cursor-pointer"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={current.investigation.roundsRemaining}
                    onChange={(e) =>
                      update({
                        investigation: {
                          ...current.investigation,
                          roundsRemaining: Math.max(0, Number(e.target.value)),
                        },
                      })
                    }
                    className="w-16 bg-zinc-900 border border-amber-600/70 rounded-lg px-2 py-1.5 text-center font-mono text-sm font-extrabold text-amber-300"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        activeMode: 'investigation',
                        investigation: {
                          ...current.investigation,
                          roundsRemaining: current.investigation.roundsRemaining + 1,
                          roundsTotal: Math.max(
                            current.investigation.roundsTotal,
                            current.investigation.roundsRemaining + 1
                          ),
                        },
                      })
                    }
                    className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg text-sm font-bold text-white cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
                  Rodadas Totais
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={current.investigation.roundsTotal}
                    onChange={(e) => {
                      const nextTotal = Math.max(1, Number(e.target.value));
                      update({
                        investigation: {
                          ...current.investigation,
                          roundsTotal: nextTotal,
                          roundsRemaining: nextTotal,
                        },
                      });
                    }}
                    className="w-20 bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-center font-mono text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        investigation: {
                          ...current.investigation,
                          roundsRemaining: current.investigation.roundsTotal,
                        },
                      })
                    }
                    className="px-2.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg text-xs text-zinc-300 cursor-pointer"
                  >
                    Reiniciar
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
              Eventos de Investigação (2d6 — SaH, p. 82)
            </h4>
            {renderTableRows(SAH_INVESTIGATION_EVENTS, '2d6')}
          </div>
        </div>
      )}

      {/* ==================== 2. PERSEGUIÇÃO ==================== */}
      {viewingTab === 'chase' && (
        <div className="flex flex-col gap-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-zinc-100">
                  Placar de Perseguição (2º Monitor {current.chase.trackingMode === 'individual' ? '+ Ficha Individual' : '— Modo Grupo'})
                </h4>
                <p className="text-[11px] text-zinc-400">
                  Acumular {current.chase.targetSuccesses} sucessos antes de {current.chase.maxFailures} falhas.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    update({
                      chase: {
                        ...current.chase,
                        groupScore: { successes: 0, failures: 0 },
                        perCharacter: {},
                      },
                    })
                  }
                  className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs text-zinc-300 cursor-pointer"
                >
                  Zerar Placar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    isThisTabLive ? update({ activeMode: 'none' }) : activateTabAsLiveScene('chase')
                  }
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    isThisTabLive
                      ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                      : 'bg-amber-600 hover:bg-amber-500 text-white'
                  }`}
                >
                  {isThisTabLive ? 'Transmitindo ✓' : 'Ativar Perseguição'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-12 gap-3 items-end">
              <div className="col-span-2 sm:col-span-4">
                <label className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
                  Título da Perseguição
                </label>
                <input
                  type="text"
                  value={current.chase.label}
                  onChange={(e) =>
                    update({ chase: { ...current.chase, label: e.target.value } })
                  }
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-white"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
                  Modo do Contador
                </label>
                <select
                  value={current.chase.trackingMode}
                  onChange={(e) =>
                    update({
                      chase: {
                        ...current.chase,
                        trackingMode: e.target.value as 'group' | 'individual',
                      },
                    })
                  }
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="individual">Individual (TV + Ficha)</option>
                  <option value="group">Grupo Único (TV)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
                  Papel
                </label>
                <select
                  value={current.chase.role}
                  onChange={(e) =>
                    update({
                      chase: { ...current.chase, role: e.target.value as 'prey' | 'hunter' },
                    })
                  }
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="prey">Presas (Fuga)</option>
                  <option value="hunter">Caçadores</option>
                </select>
              </div>

              <div className="sm:col-span-3 flex gap-2">
                <div className="flex-1">
                  <label className="block text-[10px] uppercase text-emerald-400 font-bold mb-1">
                    Meta Suc.
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={current.chase.targetSuccesses}
                    onChange={(e) =>
                      update({
                        chase: {
                          ...current.chase,
                          targetSuccesses: Math.max(1, Number(e.target.value)),
                        },
                      })
                    }
                    className="w-full bg-zinc-900 border border-emerald-800/70 rounded-lg px-2 py-1.5 text-center font-mono text-xs text-emerald-300"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-[10px] uppercase text-red-400 font-bold mb-1">
                    Máx Falhas
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={current.chase.maxFailures}
                    onChange={(e) =>
                      update({
                        chase: {
                          ...current.chase,
                          maxFailures: Math.max(1, Number(e.target.value)),
                        },
                      })
                    }
                    className="w-full bg-zinc-900 border border-red-800/70 rounded-lg px-2 py-1.5 text-center font-mono text-xs text-red-300"
                  />
                </div>
              </div>
            </div>

            {/* PLACAR DO GRUPO OU POR PERSONAGEM */}
            {current.chase.trackingMode === 'group' ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-zinc-900/70 border border-zinc-800 p-3.5">
                <span className="text-sm font-bold text-zinc-100">Placar Coletivo do Grupo</span>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-emerald-300">Sucessos:</span>
                    <button
                      type="button"
                      onClick={() =>
                        update({
                          activeMode: 'chase',
                          chase: {
                            ...current.chase,
                            groupScore: {
                              ...current.chase.groupScore,
                              successes: Math.max(0, current.chase.groupScore.successes - 1),
                            },
                          },
                        })
                      }
                      className="w-7 h-7 rounded-lg bg-zinc-950 border border-zinc-700 text-white font-bold cursor-pointer"
                    >
                      −
                    </button>
                    <span className="font-mono text-sm font-extrabold text-emerald-300 min-w-[3rem] text-center">
                      {current.chase.groupScore.successes} / {current.chase.targetSuccesses}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        update({
                          activeMode: 'chase',
                          chase: {
                            ...current.chase,
                            groupScore: {
                              ...current.chase.groupScore,
                              successes: current.chase.groupScore.successes + 1,
                            },
                          },
                        })
                      }
                      className="w-7 h-7 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-red-300">Falhas:</span>
                    <button
                      type="button"
                      onClick={() =>
                        update({
                          activeMode: 'chase',
                          chase: {
                            ...current.chase,
                            groupScore: {
                              ...current.chase.groupScore,
                              failures: Math.max(0, current.chase.groupScore.failures - 1),
                            },
                          },
                        })
                      }
                      className="w-7 h-7 rounded-lg bg-zinc-950 border border-zinc-700 text-white font-bold cursor-pointer"
                    >
                      −
                    </button>
                    <span className="font-mono text-sm font-extrabold text-red-300 min-w-[3rem] text-center">
                      {current.chase.groupScore.failures} / {current.chase.maxFailures}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        update({
                          activeMode: 'chase',
                          chase: {
                            ...current.chase,
                            groupScore: {
                              ...current.chase.groupScore,
                              failures: current.chase.groupScore.failures + 1,
                            },
                          },
                        })
                      }
                      className="w-7 h-7 rounded-lg bg-red-800 hover:bg-red-700 text-white font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            ) : characters.length === 0 ? (
              <p className="text-xs text-zinc-500">Nenhum personagem na mesa.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {characters.map((ch) => {
                  const sc = current.chase.perCharacter[ch.id] || { successes: 0, failures: 0 };
                  const won = sc.successes >= current.chase.targetSuccesses;
                  const lost = sc.failures >= current.chase.maxFailures;
                  return (
                    <div
                      key={ch.id}
                      className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3 ${
                        won
                          ? 'bg-emerald-950/30 border-emerald-600/70'
                          : lost
                          ? 'bg-red-950/30 border-red-600/70'
                          : 'bg-zinc-900/70 border-zinc-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {ch.portraitUrl ? (
                          <img
                            src={ch.portraitUrl}
                            alt=""
                            className="w-9 h-9 rounded-lg object-cover border border-zinc-700 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-zinc-800 flex items-center justify-center text-xs font-bold text-zinc-300 shrink-0">
                            {ch.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{ch.name}</p>
                          {won && (
                            <span className="text-[10px] font-bold text-emerald-300">
                              {current.chase.role === 'prey' ? 'Escapou!' : 'Alcançou!'}
                            </span>
                          )}
                          {lost && !won && (
                            <span className="text-[10px] font-bold text-red-300">
                              {current.chase.role === 'prey' ? 'Alcançado!' : 'Perdeu o alvo!'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateChaseChar(ch.id, (p) => ({
                                ...p,
                                successes: p.successes - 1,
                              }))
                            }
                            className="w-6 h-6 rounded bg-zinc-950 border border-zinc-700 text-xs text-zinc-300 cursor-pointer"
                          >
                            −
                          </button>
                          <span className="font-mono text-xs font-bold text-emerald-300 min-w-[2.6rem] text-center">
                            ✓ {sc.successes}/{current.chase.targetSuccesses}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateChaseChar(ch.id, (p) => ({
                                ...p,
                                successes: p.successes + 1,
                              }))
                            }
                            className="w-6 h-6 rounded bg-emerald-800 hover:bg-emerald-700 text-xs text-white font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateChaseChar(ch.id, (p) => ({
                                ...p,
                                failures: p.failures - 1,
                              }))
                            }
                            className="w-6 h-6 rounded bg-zinc-950 border border-zinc-700 text-xs text-zinc-300 cursor-pointer"
                          >
                            −
                          </button>
                          <span className="font-mono text-xs font-bold text-red-300 min-w-[2.6rem] text-center">
                            ✕ {sc.failures}/{current.chase.maxFailures}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateChaseChar(ch.id, (p) => ({
                                ...p,
                                failures: p.failures + 1,
                              }))
                            }
                            className="w-6 h-6 rounded bg-red-800 hover:bg-red-700 text-xs text-white font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
              Tabela 2.3: Eventos de Perseguição (1d20 — SaH, p. 91)
            </h4>
            {renderTableRows(SAH_CHASE_EVENTS_TABLE, '1d20')}
          </div>
        </div>
      )}

      {/* ==================== 3. FURTIVIDADE & VISIBILIDADE ==================== */}
      {viewingTab === 'stealth' && (
        <div className="flex flex-col gap-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-zinc-100">
                  Marcador de Visibilidade (2º Monitor{' '}
                  {current.stealth.trackingMode === 'individual'
                    ? '+ Ficha Individual — visto em 3+'
                    : `— Soma do Grupo ≥ ${current.stealth.groupThreshold}`}
                  )
                </h4>
                <p className="text-[11px] text-zinc-400">
                  Todos começam em Visibilidade 0. Em modo grupo, se a soma chegar a{' '}
                  {current.stealth.groupThreshold}+, todos com Visibilidade ≥ 1 são descobertos.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    update({
                      stealth: {
                        ...current.stealth,
                        groupScore: { visibility: 0, advances: 0 },
                        perCharacter: {},
                      },
                    })
                  }
                  className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs text-zinc-300 cursor-pointer"
                >
                  Zerar Visibilidade
                </button>
                <button
                  type="button"
                  onClick={() =>
                    isThisTabLive
                      ? update({ activeMode: 'none' })
                      : activateTabAsLiveScene('stealth')
                  }
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    isThisTabLive
                      ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                      : 'bg-amber-600 hover:bg-amber-500 text-white'
                  }`}
                >
                  {isThisTabLive ? 'Transmitindo ✓' : 'Ativar Furtividade'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-12 gap-3 items-end">
              <div className="col-span-2 sm:col-span-5">
                <label className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
                  Título da Cena
                </label>
                <input
                  type="text"
                  value={current.stealth.label}
                  onChange={(e) =>
                    update({ stealth: { ...current.stealth, label: e.target.value } })
                  }
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-white"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
                  Modo de Visibilidade
                </label>
                <select
                  value={current.stealth.trackingMode}
                  onChange={(e) =>
                    update({
                      stealth: {
                        ...current.stealth,
                        trackingMode: e.target.value as 'group' | 'individual',
                      },
                    })
                  }
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="individual">Individual (TV + Ficha)</option>
                  <option value="group">Visibilidade do Grupo (TV)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] uppercase text-amber-400 font-bold mb-1">
                  Limite Grupo
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={current.stealth.groupThreshold}
                  onChange={(e) =>
                    update({
                      stealth: {
                        ...current.stealth,
                        groupThreshold: Math.max(1, Number(e.target.value)),
                      },
                    })
                  }
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-center font-mono text-xs text-amber-300"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] uppercase text-sky-400 font-bold mb-1">
                  Meta Avanços (0=off)
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={current.stealth.targetAdvances}
                  onChange={(e) =>
                    update({
                      stealth: {
                        ...current.stealth,
                        targetAdvances: Math.max(0, Number(e.target.value)),
                      },
                    })
                  }
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-center font-mono text-xs text-sky-300"
                />
              </div>
            </div>

            {current.stealth.trackingMode === 'group' && (
              <div
                className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3 ${
                  groupTotalVisibility >= current.stealth.groupThreshold
                    ? 'bg-red-950/40 border-red-600'
                    : 'bg-zinc-900/80 border-zinc-800'
                }`}
              >
                <div>
                  <span className="text-xs font-bold text-zinc-200">
                    Visibilidade Total do Grupo:{' '}
                  </span>
                  <strong className="font-mono text-sm text-amber-300">
                    {groupTotalVisibility} / {current.stealth.groupThreshold}
                  </strong>
                  {groupTotalVisibility >= current.stealth.groupThreshold && (
                    <span className="ml-2 px-2 py-0.5 rounded bg-red-900 text-red-100 text-[10px] font-extrabold">
                      GRUPO DESCOBERTO! (Vis. ≥ 1 vistos)
                    </span>
                  )}
                </div>

                {characters.length === 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyVisibilityEventToGroup(-1, 'Ajuste manual')}
                      className="w-7 h-7 rounded bg-zinc-950 border border-zinc-700 text-white font-bold cursor-pointer"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => applyVisibilityEventToGroup(1, 'Ajuste manual')}
                      className="w-7 h-7 rounded bg-amber-700 text-white font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>
            )}

            {characters.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {characters.map((ch) => {
                  const st = current.stealth.perCharacter[ch.id] || { visibility: 0, advances: 0 };
                  const tone = visibilityTone(st.visibility);
                  return (
                    <div
                      key={ch.id}
                      className="rounded-xl bg-zinc-900/70 border border-zinc-800 p-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {ch.portraitUrl ? (
                          <img
                            src={ch.portraitUrl}
                            alt=""
                            className="w-9 h-9 rounded-lg object-cover border border-zinc-700 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-zinc-800 flex items-center justify-center text-xs font-bold text-zinc-300 shrink-0">
                            {ch.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{ch.name}</p>
                          <span
                            className={`inline-block mt-0.5 px-2 py-0.5 rounded border text-[10px] font-bold ${tone.className}`}
                          >
                            Vis. {st.visibility} — {tone.label}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateStealthChar(ch.id, (p) => ({
                                ...p,
                                visibility: p.visibility - 1,
                              }))
                            }
                            className="px-2 py-1 rounded bg-zinc-950 hover:bg-emerald-900 border border-zinc-700 text-xs font-mono font-bold text-emerald-300 cursor-pointer"
                          >
                            −1
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateStealthChar(ch.id, (p) => ({
                                ...p,
                                visibility: p.visibility + 1,
                              }))
                            }
                            className="px-2 py-1 rounded bg-zinc-950 hover:bg-amber-800 border border-zinc-700 text-xs font-mono font-bold text-amber-300 cursor-pointer"
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateStealthChar(ch.id, (p) => ({
                                ...p,
                                visibility: p.visibility + 2,
                              }))
                            }
                            className="px-2 py-1 rounded bg-zinc-950 hover:bg-red-800 border border-zinc-700 text-xs font-mono font-bold text-red-300 cursor-pointer"
                          >
                            +2
                          </button>
                        </div>

                        {current.stealth.targetAdvances > 0 && (
                          <div className="flex items-center gap-1 pl-2 border-l border-zinc-800">
                            <button
                              type="button"
                              onClick={() =>
                                updateStealthChar(ch.id, (p) => ({
                                  ...p,
                                  advances: p.advances - 1,
                                }))
                              }
                              className="w-6 h-6 rounded bg-zinc-950 border border-zinc-700 text-xs text-zinc-300 cursor-pointer"
                            >
                              −
                            </button>
                            <span className="font-mono text-xs text-sky-300 min-w-[2.4rem] text-center">
                              {st.advances}/{current.stealth.targetAdvances}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateStealthChar(ch.id, (p) => ({
                                  ...p,
                                  advances: p.advances + 1,
                                }))
                              }
                              className="w-6 h-6 rounded bg-sky-800 text-xs text-white font-bold cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
              Tabela 2.4: Eventos de Furtividade (1d20 — SaH, p. 93)
            </h4>
            {renderTableRows(SAH_STEALTH_EVENTS_TABLE, '1d20')}
          </div>
        </div>
      )}

      {/* ==================== 4. MEDO EM JOGO ==================== */}
      {viewingTab === 'fear' && (
        <div className="flex flex-col gap-2.5">
          {determinationPoints && (
            <div className="px-3.5 py-2 rounded-xl bg-purple-950/40 border border-purple-700/60 text-xs text-purple-200">
              <strong>Modo Sem Sanidade (PD) ativo:</strong> danos mentais por medo descem 1 passo no dado (sem dividir a quantidade) e <em>Encorajamento</em> recupera PD em vez de SAN.
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
              Tabela 2.2: Efeitos de Medo (2d10 — SaH, p. 88–89)
            </h4>
            <span className="text-[11px] text-zinc-400">
              Consulta manual • Clique no botão da linha para aplicar condição ou modificador direto na ficha
            </span>
          </div>
          {renderTableRows(SAH_FEAR_EFFECTS_TABLE, '2d10')}
        </div>
      )}

      {/* MODAL DE ESCOLHA DO(S) JOGADOR(ES) PARA APLICAR EFEITO DA TABELA */}
      <Dialog
        open={Boolean(applyModal)}
        onClose={() => !applyBusy && setApplyModal(null)}
        size="md"
        title={applyModal ? `Aplicar: ${applyModal.preset.effectName}` : 'Aplicar na Ficha'}
        description={applyModal?.preset.summary}
        footer={
          <>
            <button
              type="button"
              disabled={applyBusy}
              onClick={() => setApplyModal(null)}
              className="trpg-btn-quiet"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={applyBusy || selectedCharIds.length === 0}
              onClick={confirmApplyPreset}
              className="trpg-btn-primary"
            >
              <Icon name="zap" size={15} />{' '}
              {applyBusy ? 'Aplicando…' : `Aplicar em ${selectedCharIds.length} ficha(s)`}
            </button>
          </>
        }
      >
        {applyModal && (
          <div className="flex flex-col gap-4">
            {applyModal.preset.requiresAttributeChoice && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-zinc-200">
                    Atributo afetado (-2 nos testes)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const idx = Math.floor(Math.random() * ATTR_LABELS.length);
                      setChosenAttr(ATTR_LABELS[idx].key);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-amber-700 border border-zinc-700 text-[11px] font-bold text-amber-300 hover:text-white cursor-pointer"
                  >
                    Sortear 1d10
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {ATTR_LABELS.map((a) => (
                    <button
                      key={a.key}
                      type="button"
                      onClick={() => setChosenAttr(a.key)}
                      className={`px-2 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                        chosenAttr === a.key
                          ? 'bg-amber-600 text-white border-amber-400'
                          : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-600'
                      }`}
                    >
                      <span className="block font-mono text-[10px] opacity-80">{a.d10Range}</span>
                      {a.key.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-zinc-200">Personagens Alvo</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const rand = characters[Math.floor(Math.random() * characters.length)];
                      if (rand) setSelectedCharIds([rand.id]);
                    }}
                    className="text-[11px] font-bold text-amber-400 hover:text-amber-300 cursor-pointer"
                  >
                    Sortear 1 alvo
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCharIds(characters.map((c) => c.id))}
                    className="text-[11px] font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
                  >
                    Selecionar todos
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {characters.map((ch) => {
                  const checked = selectedCharIds.includes(ch.id);
                  return (
                    <label
                      key={ch.id}
                      className={`rounded-xl border p-2.5 flex items-center gap-2.5 cursor-pointer transition ${
                        checked
                          ? 'bg-amber-950/40 border-amber-500 text-white'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedCharIds((prev) =>
                            checked ? prev.filter((id) => id !== ch.id) : [...prev, ch.id]
                          )
                        }
                        className="w-4 h-4 accent-amber-500"
                      />
                      <span className="text-xs font-bold truncate">{ch.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Dialog>

      {/* MODAL RÁPIDO PARA EVENTO INDIVIDUAL DE VISIBILIDADE (TABELA 2.4) */}
      <Dialog
        open={Boolean(stealthVisModal)}
        onClose={() => setStealthVisModal(null)}
        size="sm"
        title={stealthVisModal ? stealthVisModal.entry.title : 'Ajustar Visibilidade'}
        description={stealthVisModal?.entry.description}
        footer={
          <button
            type="button"
            onClick={() => setStealthVisModal(null)}
            className="trpg-btn-quiet"
          >
            Fechar
          </button>
        }
      >
        {stealthVisModal && (
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => {
                const rand = characters[Math.floor(Math.random() * characters.length)];
                if (!rand) return;
                updateStealthChar(rand.id, (p) => ({
                  ...p,
                  visibility: p.visibility + stealthVisModal.amount,
                }));
                flash(
                  `${rand.name} (sorteado): Visibilidade ${
                    stealthVisModal.amount > 0
                      ? `+${stealthVisModal.amount}`
                      : stealthVisModal.amount
                  }.`
                );
                setStealthVisModal(null);
              }}
              className="trpg-btn-primary justify-center"
            >
              <Icon name="d20" size={15} /> Sortear Alvo Aleatório (
              {stealthVisModal.amount > 0 ? `+${stealthVisModal.amount}` : stealthVisModal.amount}{' '}
              Vis.)
            </button>

            <div className="flex flex-col gap-1.5 pt-1">
              {characters.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    updateStealthChar(ch.id, (p) => ({
                      ...p,
                      visibility: p.visibility + stealthVisModal.amount,
                    }));
                    flash(
                      `${ch.name}: Visibilidade ${
                        stealthVisModal.amount > 0
                          ? `+${stealthVisModal.amount}`
                          : stealthVisModal.amount
                      }.`
                    );
                    setStealthVisModal(null);
                  }}
                  className="px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-left text-xs font-bold text-zinc-200 flex items-center justify-between cursor-pointer"
                >
                  <span>{ch.name}</span>
                  <span className="font-mono text-amber-300">
                    {stealthVisModal.amount > 0
                      ? `+${stealthVisModal.amount}`
                      : stealthVisModal.amount}{' '}
                    Vis.
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
