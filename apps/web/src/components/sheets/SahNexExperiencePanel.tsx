import { useState } from 'react';
import {
  NEX_EXPOSURE_INCREMENTS,
  NEX_TRANSCEND_MILESTONES,
  ORDEM_COMPENDIUM_ENTRIES,
  ORDEM_NEX_ALTERATIONS,
  ORDEM_NEX_ALTERATIONS_INTRO,
  ORDEM_NEX_GENERAL_ALTERATIONS,
  getEnergyChaosEffect,
  getMissingNexGeneralChoices,
  matchesContentSourceFilter,
  resolveEntrySourceId,
  type CharacterAbility,
  type CompendiumEntryData,
  type NexProgressionElement,
  type OrdemSheetData,
  type SceneEffect,
} from '@totalrpg/shared';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';
import { ElementBadge, elementChoiceClasses } from '../ui/ElementBadge';
import { NexGeneralChoicePicker, type NexProgChoices } from './SahTrilhasPowers';
import { SAH_BTN_AMBER, SAH_BTN_NEUTRAL } from './sahPowerKit';

const ELEMENTS: NexProgressionElement[] = ['Sangue', 'Morte', 'Conhecimento', 'Energia'];

interface SahNexExperiencePanelProps {
  sheet: OrdemSheetData;
  abilities: CharacterAbility[];
  compendiumEntries: CompendiumEntryData[];
  allowedSources?: string[] | null;
  canEditAttributes: boolean;
  canEditAbilities: boolean;
  onUpdateSheet: (updated: OrdemSheetData) => void;
  onUpdateAbilities?: (nextAbilities: CharacterAbility[]) => void;
  onUpdateSceneEffects?: (nextEffects: SceneEffect[]) => void;
  onTranscendAtMilestone?: (
    milestone: number,
    power: CharacterAbility,
    affinityElement?: string
  ) => void;
  onFeedback?: (msg: string) => void;
}

export function SahNexExperiencePanel({
  sheet,
  abilities,
  compendiumEntries,
  allowedSources,
  canEditAttributes,
  canEditAbilities,
  onUpdateSheet,
  onUpdateAbilities,
  onUpdateSceneEffects,
  onTranscendAtMilestone,
  onFeedback,
}: SahNexExperiencePanelProps) {
  const [open, setOpen] = useState(false);
  const [chaos, setChaos] = useState<{ roll: number; title: string; text: string } | null>(null);
  const [draftChoices, setDraftChoices] = useState<NexProgChoices>({});
  const [selectedPowerId, setSelectedPowerId] = useState('');
  const [powerSearch, setPowerSearch] = useState('');

  const actualNex = Number(sheet.nex ?? 0);
  const monstro10 = abilities.find((a) => a.id === 'trail-monstruoso-10');
  const activeElement = (monstro10?.chosenElement ||
    sheet.nexProgElement ||
    (ELEMENTS.includes(sheet.affinity as NexProgressionElement) ? sheet.affinity : '') ||
    '') as NexProgressionElement | '';

  const choices: NexProgChoices = {
    ...(monstro10?.nexProgChoices || {}),
    ...(sheet.nexProgChoices || {}),
  };
  const missingKeys = getMissingNexGeneralChoices(actualNex, choices);

  const transcendedMilestones = Array.isArray(sheet.nexTranscendedMilestones)
    ? sheet.nexTranscendedMilestones
    : [];
  const reachedMilestones = NEX_TRANSCEND_MILESTONES.filter((m) => actualNex >= m);
  const pendingTranscendMilestones = reachedMilestones.filter(
    (m) => !transcendedMilestones.includes(m)
  );

  const list = activeElement ? ORDEM_NEX_ALTERATIONS[activeElement] || [] : [];
  const general = ORDEM_NEX_GENERAL_ALTERATIONS;
  const unlockedCount =
    general.filter((a) => actualNex >= a.nex).length +
    list.filter((a) => actualNex >= a.nex).length;
  const totalCount = general.length + (activeElement ? list.length : 3);
  const needsElementChoice = actualNex >= 50 && !activeElement && !monstro10;
  const hasAttention =
    missingKeys.length > 0 || pendingTranscendMilestones.length > 0 || needsElementChoice;

  const pool = compendiumEntries.length > 0 ? compendiumEntries : ORDEM_COMPENDIUM_ENTRIES;
  const paranormalPowerPool = pool.filter((e) => {
    if (e.category !== 'paranormal_power') return false;
    const src = resolveEntrySourceId(e, 'ordem-paranormal');
    return matchesContentSourceFilter(src, [], allowedSources, 'ordem-paranormal');
  });

  const filteredPowers = paranormalPowerPool.filter((e) => {
    if (!powerSearch.trim()) return true;
    const q = powerSearch.trim().toLowerCase();
    return e.name.toLowerCase().includes(q) || (e.metadata?.element || '').toLowerCase().includes(q);
  });

  const addExposure = (delta: number, label: string) => {
    const nextNex = Math.min(99, Math.max(0, actualNex + delta));
    if (nextNex === actualNex) return;
    onUpdateSheet({ ...sheet, nex: nextNex });
    onFeedback?.(`Exposição ao Outro Lado (${label}): NEX ${actualNex}% → ${nextNex}%.`);
  };

  const saveGeneralChoices = () => {
    const merged: NexProgChoices = { ...choices, ...draftChoices };
    onUpdateSheet({ ...sheet, nexProgChoices: merged });
    if (monstro10 && onUpdateAbilities) {
      onUpdateAbilities(
        abilities.map((a) => (a.id === monstro10.id ? { ...a, nexProgChoices: merged } : a))
      );
    }
    setDraftChoices({});
    onFeedback?.('Escolhas da Progressão de NEX salvas.');
  };

  const selectElement = (el: NexProgressionElement) => {
    if (monstro10) return;
    onUpdateSheet({
      ...sheet,
      nexProgElement: el,
      affinity: actualNex >= 50 && !sheet.affinity ? el : sheet.affinity,
    });
  };

  const ownsRitual = (ritualName: string) =>
    abilities.some(
      (a) =>
        a.category === 'ritual' &&
        a.name.toLowerCase().startsWith(ritualName.toLowerCase())
    );

  const addAlterationRitual = (ritualName: string) => {
    if (!onUpdateAbilities) return;
    const entry = pool.find(
      (e) => e.category === 'spell' && e.name.toLowerCase().startsWith(ritualName.toLowerCase())
    );
    if (!entry) {
      onFeedback?.(`Ritual ${ritualName} não encontrado no compêndio.`);
      return;
    }
    onUpdateAbilities([
      ...abilities,
      {
        id: `${entry.id}-nexprog-${Math.random().toString(36).slice(2, 7)}`,
        name: entry.name,
        category: 'ritual',
        cost: entry.cost,
        element: entry.metadata?.element,
        description: entry.description,
        damageFormula: entry.metadata?.damageFormula,
        isActive: false,
        sourceId: entry.metadata?.sourceId || 'ordem-base',
        modifiers: entry.modifiers || [],
      },
    ]);
    onFeedback?.(`${entry.name} adicionado aos seus rituais (Alteração de NEX).`);
  };

  const rollEnergyChaos = () => {
    if (!onUpdateSceneEffects) return;
    const roll = Math.floor(Math.random() * 6) + 1;
    const fx = getEnergyChaosEffect(roll, actualNex);
    const others = (sheet.sceneEffects || []).filter((e) => e.id !== 'nexprog-caos-energia');
    onUpdateSceneEffects([
      ...others,
      {
        id: 'nexprog-caos-energia',
        name: `Caos de Energia: ${fx.title}`,
        source: `1d6 = ${roll}`,
        description: fx.text,
        modifiers: fx.modifiers,
      },
    ]);
    setChaos({ roll, ...fx });
    onFeedback?.(`Caos de Energia (1d6 = ${roll}): ${fx.title}.`);
  };

  const handleTranscend = (milestone: number) => {
    const entry = paranormalPowerPool.find((p) => p.id === selectedPowerId);
    if (!entry || !onTranscendAtMilestone) return;
    const powerAbility: CharacterAbility = {
      id: `transc-nex${milestone}-${entry.id}-${Math.random().toString(36).slice(2, 6)}`,
      name: entry.name,
      category: 'poder_paranormal',
      cost: entry.cost,
      element: entry.metadata?.element,
      description: entry.description,
      isActive: entry.cost === 0,
      sourceId: entry.metadata?.sourceId || 'ordem-base',
      modifiers: entry.modifiers || [],
    };
    const grantAffinity =
      actualNex >= 50 && !sheet.affinity && activeElement ? activeElement : undefined;
    onTranscendAtMilestone(milestone, powerAbility, grantAffinity);
    setSelectedPowerId('');
  };

  return (
    <div className="mt-2 pt-2 border-t border-zinc-800/80 flex flex-wrap items-center gap-1.5">
      {canEditAttributes && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[10px] text-purple-300 font-bold mr-0.5">Exposição:</span>
          {NEX_EXPOSURE_INCREMENTS.map((inc) => (
            <button
              key={inc.id}
              type="button"
              disabled={actualNex >= 99}
              onClick={() => addExposure(inc.delta, inc.label)}
              title={`Adicionar exposição ${inc.label} (SaH p. 98–99)`}
              className="px-1.5 py-0.5 rounded bg-purple-950/60 hover:bg-purple-800/80 disabled:opacity-40 border border-purple-700/60 text-[10px] font-bold text-purple-200 transition cursor-pointer"
            >
              +{inc.delta}%
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          setChaos(null);
          setOpen(true);
        }}
        className={`px-2 py-0.5 rounded border text-[10px] font-bold transition cursor-pointer flex items-center gap-1 ${
          hasAttention
            ? 'bg-amber-950/60 hover:bg-amber-900/70 border-amber-500/80 text-amber-200'
            : 'bg-zinc-900 hover:bg-zinc-800 border-purple-700/60 text-purple-200'
        }`}
      >
        <Icon name="route" size={12} />
        Alterações de NEX ({unlockedCount}/{totalCount})
        {hasAttention && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
      </button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        size="md"
        title="NEX & Experiência — Progressão de NEX (SaH, p. 98–103)"
        description={`Exposição Paranormal atual: ${actualNex}%. ${
          actualNex >= 25
            ? 'Ocultismo liberado sem treino (+2 se treinado).'
            : 'Alterações físicas e mentais começam a partir de 25% de NEX.'
        }`}
      >
        <div className="flex flex-col gap-3">
          {ORDEM_NEX_ALTERATIONS_INTRO.text && (
            <details className="text-xs text-zinc-400">
              <summary className="cursor-pointer text-zinc-300">Sobre a regra</summary>
              <p className="mt-1.5">{ORDEM_NEX_ALTERATIONS_INTRO.text}</p>
            </details>
          )}

          {/* Elemento das Alterações (NEX 50%+) */}
          {actualNex >= 50 && (
            <div className="p-3 rounded-lg border border-purple-700/70 bg-purple-950/20 flex flex-col gap-2">
              <span className="text-xs font-bold text-purple-200">
                Elemento de Afinidade & Alterações (NEX 50%+)
              </span>
              {monstro10 ? (
                <p className="text-xs text-zinc-300">
                  Elemento vinculado à trilha Monstruoso: <strong>{monstro10.chosenElement}</strong>.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {ELEMENTS.map((el) => {
                    const selected = activeElement === el;
                    return (
                      <button
                        key={el}
                        type="button"
                        disabled={!canEditAttributes}
                        onClick={() => selectElement(el)}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer transition ${elementChoiceClasses(
                          el,
                          selected
                        )}`}
                      >
                        <ElementBadge element={el} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Escolhas pendentes de 25% e 35% */}
          {missingKeys.length > 0 && canEditAttributes && (
            <div className="p-3 rounded-lg border border-amber-600/70 bg-amber-950/20 flex flex-col gap-2.5">
              <span className="text-sm font-semibold text-amber-200">
                <Icon name="warning" /> Escolhas pendentes (Alterações Gerais)
              </span>
              <NexGeneralChoicePicker
                keys={missingKeys}
                value={draftChoices}
                onChange={setDraftChoices}
              />
              <button
                type="button"
                className={`${SAH_BTN_AMBER} self-start`}
                disabled={missingKeys.some((k) => !draftChoices[k])}
                onClick={saveGeneralChoices}
              >
                Salvar escolhas
              </button>
            </div>
          )}

          {/* Ritual de Conexão / Transcender por Marco de NEX */}
          {pendingTranscendMilestones.length > 0 && canEditAbilities && onTranscendAtMilestone && (
            <div className="p-3 rounded-lg border border-fuchsia-600/70 bg-fuchsia-950/20 flex flex-col gap-2.5">
              <div>
                <span className="text-sm font-bold text-fuchsia-200">
                  <Icon name="sparkles" /> Ritual de Conexão (Transcender — SaH p. 98)
                </span>
                <p className="text-xs text-zinc-300 mt-0.5">
                  Marcos disponíveis: {pendingTranscendMilestones.map((m) => `${m}%`).join(', ')}. Não reduz Sanidade máxima.
                </p>
              </div>
              <input
                type="text"
                value={powerSearch}
                onChange={(e) => setPowerSearch(e.target.value)}
                placeholder="Buscar poder paranormal..."
                className="trpg-input text-xs!"
              />
              <select
                value={selectedPowerId}
                onChange={(e) => setSelectedPowerId(e.target.value)}
                className="trpg-input text-xs!"
              >
                <option value="">-- Selecione um Poder Paranormal --</option>
                {filteredPowers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.metadata?.element || 'Paranormal'})
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-1.5">
                {pendingTranscendMilestones.map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={!selectedPowerId}
                    onClick={() => handleTranscend(m)}
                    className={`${SAH_BTN_AMBER} disabled:opacity-40`}
                  >
                    <Icon name="sigil" /> Transcender no marco {m}%
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Alterações Gerais */}
          {general.map((alt) => {
            const on = actualNex >= alt.nex;
            return (
              <div
                key={`g${alt.nex}`}
                className={`p-3 rounded-lg border flex flex-col gap-1.5 ${
                  on
                    ? 'border-purple-700/70 bg-purple-950/20'
                    : 'border-zinc-800 bg-zinc-950 opacity-60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-zinc-100">NEX {alt.nex}% (Geral)</span>
                  <span className={`trpg-badge ${on ? '' : 'opacity-70'}`}>
                    {on ? 'Ativa' : 'Bloqueada'}
                  </span>
                </div>
                <p className="text-xs text-zinc-300">{alt.summary}</p>
                {on && alt.nex === 25 && choices.pen25 && (
                  <span className="text-xs text-emerald-300">Penalidade escolhida: -5 em {choices.pen25}</span>
                )}
                {on && alt.nex === 35 && (choices.attr35 || choices.pen35) && (
                  <span className="text-xs text-emerald-300">
                    Escolhas: {choices.attr35 ? `+${choices.attr35.toUpperCase()} nos PE` : ''}
                    {choices.attr35 && choices.pen35 ? ' • ' : ''}
                    {choices.pen35 ? `-5 em ${choices.pen35}` : ''}
                  </span>
                )}
                {alt.fullText && (
                  <details className="text-xs text-zinc-400">
                    <summary className="cursor-pointer text-zinc-300">Texto completo</summary>
                    <p className="mt-1 whitespace-pre-line">{alt.fullText}</p>
                  </details>
                )}
              </div>
            );
          })}

          {/* Alterações Elementais */}
          {activeElement ? (
            list.map((alt) => {
              const on = actualNex >= alt.nex;
              return (
                <div
                  key={alt.nex}
                  className={`p-3 rounded-lg border flex flex-col gap-2 ${
                    on
                      ? 'border-purple-700/70 bg-purple-950/20'
                      : 'border-zinc-800 bg-zinc-950 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-zinc-100">
                      NEX {alt.nex}% ({activeElement})
                    </span>
                    <span className={`trpg-badge ${on ? '' : 'opacity-70'}`}>
                      {on ? 'Ativa' : 'Bloqueada'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">{alt.summary}</p>
                  {alt.fullText && (
                    <details className="text-xs text-zinc-400">
                      <summary className="cursor-pointer text-zinc-300">Texto completo</summary>
                      <p className="mt-1 whitespace-pre-line">{alt.fullText}</p>
                    </details>
                  )}
                  {on && alt.grantsRitual && onUpdateAbilities && (
                    ownsRitual(alt.grantsRitual) ? (
                      <span className="text-xs text-emerald-300">
                        ✓ {alt.grantsRitual} já está nos seus rituais
                      </span>
                    ) : (
                      <button
                        type="button"
                        className={`${SAH_BTN_AMBER} self-start`}
                        onClick={() => addAlterationRitual(alt.grantsRitual!)}
                      >
                        <Icon name="sigil" /> Adicionar {alt.grantsRitual} aos rituais
                      </button>
                    )
                  )}
                </div>
              );
            })
          ) : (
            <div className="p-3 rounded-lg border border-zinc-800 bg-zinc-950 text-xs text-zinc-400">
              As alterações elementais (60%, 75%, 90%) são exibidas após definir seu elemento em NEX 50%+.
            </div>
          )}

          {activeElement === 'Energia' && actualNex >= 60 && onUpdateSceneEffects && (
            <div className="p-3 rounded-lg border border-purple-700/70 bg-purple-950/20 flex flex-col gap-2">
              <span className="text-sm font-semibold text-zinc-100">
                Caos de Energia (início de cada cena)
              </span>
              {chaos ? (
                <p className="text-xs text-zinc-300">
                  <strong>1d6 = {chaos.roll}</strong> · {chaos.title}: {chaos.text}
                </p>
              ) : (
                <p className="text-xs text-zinc-400">
                  Role no início da cena; o efeito fica salvo na cena.
                </p>
              )}
              <button
                type="button"
                className={`${SAH_BTN_NEUTRAL} self-start`}
                onClick={rollEnergyChaos}
              >
                <Icon name="d20" /> Rolar Caos de Energia (1d6)
              </button>
            </div>
          )}
        </div>
      </Dialog>
    </div>
  );
}
