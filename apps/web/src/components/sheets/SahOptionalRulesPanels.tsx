import { useState } from 'react';
import {
  NARRATIVE_ACTION_COMPLEXITY_INFO,
  NarrativeActionComplexity,
  ORDEM_COMPENDIUM_ENTRIES,
  ORDEM_NON_LETHAL_MADNESS_TABLE,
  ORDEM_RESOLUTE_INSPIRATION_TABLE,
  ORDEM_SKILLS_METADATA,
  OrdemAttributes,
  OrdemNonLethalMadnessState,
  OrdemSheetData,
  ResoluteInspirationEntry,
  SAH_DISTANCE_ZONES_7,
  SAH_NARRATIVE_ZONES_4,
  matchesContentSourceFilter,
  resolveEntrySourceId,
  resolveResoluteInspiration1d10,
} from '@totalrpg/shared';
import { Icon } from '../ui/Icon';

export interface ResoluteAllyTarget {
  id: string;
  name: string;
}

interface ResoluteInspirationPanelProps {
  deadCharacterName: string;
  allies: ResoluteAllyTarget[];
  pdActive?: boolean;
  onApplyToAlly: (
    allyId: string,
    entry: ResoluteInspirationEntry,
    rollValue: number,
    healNumbers?: { pv: number; peOrPd: number }
  ) => void;
  compact?: boolean;
  /** Rodada atual do combate: só uma rolagem por rodada (null = fora de combate) */
  roundKey?: number | null;
  applyLabel?: string;
  appliedText?: string;
}

export function ResoluteInspirationPanel({
  deadCharacterName,
  allies,
  pdActive = false,
  onApplyToAlly,
  compact = false,
  roundKey = null,
  applyLabel = 'Aplicar em Aliado',
  appliedText = 'Aplicado em',
}: ResoluteInspirationPanelProps) {
  const [selectedAllyId, setSelectedAllyId] = useState<string>(() => allies[0]?.id || '');
  const [lastRoll, setLastRoll] = useState<{
    d10: number;
    entry: ResoluteInspirationEntry;
    healPv?: number;
    healPe?: number;
  } | null>(null);
  const [appliedNote, setAppliedNote] = useState('');
  const [rolledRound, setRolledRound] = useState<number | null>(null);
  const alreadyRolled = roundKey !== null && rolledRound === roundKey;

  function handleRoll1d10() {
    if (alreadyRolled) return;
    setRolledRound(roundKey);
    const d10 = Math.floor(Math.random() * 10) + 1;
    const entry = resolveResoluteInspiration1d10(d10);
    let healPv: number | undefined;
    let healPe: number | undefined;
    if (entry.effectKind === 'heal_vitals') {
      healPv =
        4 +
        Array.from({ length: 4 }, () => Math.floor(Math.random() * 8) + 1).reduce(
          (a, b) => a + b,
          0
        );
      healPe =
        Math.floor(Math.random() * 6) + 1 + (Math.floor(Math.random() * 6) + 1);
    }
    setLastRoll({ d10, entry, healPv, healPe });
    setAppliedNote('');
  }

  return (
    <div
      className={`rounded-xl border border-amber-600/50 bg-amber-950/25 ${
        compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Icon name="sparkles" size={14} /> Inspiração Resoluta ({deadCharacterName})
          </span>
          <p className="text-[11px] text-zinc-400">
            No início de cada rodada, até o fim da cena, role 1d10 e dê o bônus a outro personagem.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRoll1d10}
          disabled={alreadyRolled}
          title={alreadyRolled ? 'Já rolou nesta rodada.' : undefined}
          className="disabled:opacity-40 px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold border border-amber-400 cursor-pointer"
        >
          <Icon name="d20" size={13} /> Rolar 1d10
        </button>
      </div>

      {lastRoll && (
        <div className="bg-zinc-950/80 border border-amber-700/50 rounded-lg p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-amber-200">
              1d10 = {lastRoll.d10} → {lastRoll.entry.name}
            </span>
            {lastRoll.entry.effectKind === 'heal_vitals' && (
              <span className="text-[11px] font-mono text-emerald-300">
                +{lastRoll.healPv} PV e +{lastRoll.healPe} {pdActive ? 'PD' : 'PE'}
              </span>
            )}
          </div>
          <p className="text-[11px] text-zinc-300">{lastRoll.entry.summary}</p>
          {allies.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <select
                value={selectedAllyId || allies[0]?.id || ''}
                onChange={(e) => setSelectedAllyId(e.target.value)}
                className="px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-white"
              >
                {allies.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={Boolean(appliedNote)}
                onClick={() => {
                  const targetId = selectedAllyId || allies[0]?.id;
                  if (!targetId) return;
                  onApplyToAlly(
                    targetId,
                    lastRoll.entry,
                    lastRoll.d10,
                    lastRoll.healPv !== undefined && lastRoll.healPe !== undefined
                      ? { pv: lastRoll.healPv, peOrPd: lastRoll.healPe }
                      : undefined
                  );
                  const nm = allies.find((a) => a.id === targetId)?.name || 'Aliado';
                  setAppliedNote(`${appliedText} ${nm}.`);
                }}
                className="disabled:opacity-40 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                {applyLabel}
              </button>
              {appliedNote && (
                <span className="text-[11px] font-bold text-emerald-300">{appliedNote}</span>
              )}
            </div>
          ) : (
            <p className="text-[11px] text-zinc-500">
              Nenhum outro personagem vivo na campanha.
            </p>
          )}
        </div>
      )}

      {!compact && (
        <details className="text-[11px] text-zinc-400">
          <summary className="cursor-pointer hover:text-zinc-200 font-semibold">
            Ver tabela completa (1d10)
          </summary>
          <ul className="mt-1.5 space-y-1 pl-2">
            {ORDEM_RESOLUTE_INSPIRATION_TABLE.map((e) => (
              <li key={e.name}>
                <strong className="text-amber-300">
                  {e.minRoll}–{e.maxRoll}: {e.name}
                </strong>{' '}
                — {e.summary}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

interface NonLethalMadnessPanelProps {
  sheetData: OrdemSheetData;
  pdActive: boolean;
  insane: boolean;
  allowEdit: boolean;
  isMaster: boolean;
  onRollMadness: () => void;
  onPickMadness: (key: OrdemNonLethalMadnessState['key']) => void;
  onCure: () => void;
  onSetTarget: (name: string) => void;
  onTriggerSceneRoll: (kind: 'euforia_loss' | 'will_check' | 'd6_check') => void;
}

export function NonLethalMadnessPanel({
  sheetData,
  pdActive,
  insane,
  allowEdit,
  isMaster,
  onRollMadness,
  onPickMadness,
  onCure,
  onSetTarget,
  onTriggerSceneRoll,
}: NonLethalMadnessPanelProps) {
  const effect = sheetData.nonLethalMadnessEffect;
  const [allyInput, setAllyInput] = useState(effect?.targetAllyName || '');

  if (!effect && !insane) return null;

  return (
    <div className="rounded-xl border border-fuchsia-700/60 bg-fuchsia-950/25 p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-black uppercase tracking-wider text-fuchsia-300 flex items-center gap-1.5">
            <Icon name="brain" size={14} /> Loucura Não Letal (OPRPG p. 175)
          </span>
          <p className="text-[11px] text-zinc-400">
            Ao enlouquecer, o personagem não é perdido: sofre 1 efeito irreversível de 1d6.
          </p>
        </div>
        {allowEdit && (
          <div className="flex items-center gap-2">
            {!effect && (
              <button
                type="button"
                onClick={onRollMadness}
                className="px-3 py-1 rounded-lg bg-fuchsia-700 hover:bg-fuchsia-600 text-white text-xs font-bold cursor-pointer"
              >
                <Icon name="d20" size={13} /> Rolar 1d6 de insanidade
              </button>
            )}
            {effect && isMaster && (
              <button
                type="button"
                onClick={onCure}
                className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs cursor-pointer"
              >
                Curar (mestre)
              </button>
            )}
          </div>
        )}
      </div>

      {effect ? (
        <div className="bg-zinc-950/80 border border-fuchsia-800/60 rounded-lg p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-black text-fuchsia-200">
              [{effect.roll} no 1d6] {effect.name}
            </span>
            {effect.catatonic && (
              <span className="px-2 py-0.5 rounded bg-red-900/80 text-red-100 text-[10px] font-bold">
                Catatônico
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-300">
            {ORDEM_NON_LETHAL_MADNESS_TABLE.find((d) => d.key === effect.key)?.summary}
          </p>

          {effect.key === 'culpa_sua' && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={allyInput}
                onChange={(e) => setAllyInput(e.target.value)}
                onBlur={() => onSetTarget(allyInput)}
                placeholder="Aliado odiado (o mestre escolhe)"
                className="px-2.5 py-1 rounded bg-zinc-900 border border-zinc-700 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => onTriggerSceneRoll('d6_check')}
                className="px-2.5 py-1 rounded bg-fuchsia-800 hover:bg-fuchsia-700 text-white text-xs font-bold cursor-pointer"
              >
                Início de cena: rolar 1d6
              </button>
            </div>
          )}

          {effect.key === 'euforia_catatonica' && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-amber-300 font-semibold">
                Gasto de PE dobrado sem alterar DT • Recuperação de {pdActive ? 'PD' : 'PE'} bloqueada
              </span>
              <button
                type="button"
                onClick={() => onTriggerSceneRoll('euforia_loss')}
                className="px-2.5 py-1 rounded bg-red-700 hover:bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                Início de Cena: −1d10 {pdActive ? 'PD' : 'PE'}
              </button>
            </div>
          )}

          {(effect.key === 'alucinacoes' || effect.key === 'furia_homicida') && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onTriggerSceneRoll('will_check')}
                className="px-2.5 py-1 rounded bg-indigo-700 hover:bg-indigo-600 text-white text-xs font-bold cursor-pointer"
              >
                Início de cena: Vontade (DT {20 + effect.checksCount * 5})
              </button>
            </div>
          )}

          {effect.key === 'amnesia_paranormal' && (
            <div className="space-y-1.5">
              {effect.forgottenSkillIds && effect.forgottenSkillIds.length > 0 && (
                <p className="text-[11px] text-amber-300">
                  Perícias perdidas: {effect.forgottenSkillIds.join(', ')}
                </p>
              )}
              {effect.forgottenProficiencies && effect.forgottenProficiencies.length > 0 && (
                <p className="text-[11px] text-red-300">
                  Proficiências perdidas: {effect.forgottenProficiencies.join(', ')}
                </p>
              )}
            </div>
          )}

          {effect.key === 'descontrole_mortal' && (
            <button
              type="button"
              onClick={() => onTriggerSceneRoll('d6_check')}
              className="px-2.5 py-1 rounded bg-red-800 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
            >
              Início de cena ou rodada: rolar 1d6
            </button>
          )}
        </div>
      ) : (
        isMaster && (
          <div className="flex flex-wrap gap-1.5">
            {ORDEM_NON_LETHAL_MADNESS_TABLE.map((entry) => (
              <button
                key={entry.roll}
                type="button"
                onClick={() => onPickMadness(entry.key)}
                className="px-2 py-1 rounded bg-zinc-900 hover:bg-fuchsia-900/50 border border-zinc-800 text-[11px] text-zinc-300 cursor-pointer"
              >
                {entry.roll}. {entry.name}
              </button>
            ))}
          </div>
        )
      )}
    </div>
  );
}

interface NarrativeAndZonelessBarProps {
  narrativeCombatActive: boolean;
  playingWithoutMapActive: boolean;
  complexity: NarrativeActionComplexity;
  onChangeComplexity: (next: NarrativeActionComplexity) => void;
}

export function NarrativeAndZonelessBar({
  narrativeCombatActive,
  playingWithoutMapActive,
  complexity,
  onChangeComplexity,
}: NarrativeAndZonelessBarProps) {
  if (!narrativeCombatActive && !playingWithoutMapActive) return null;

  return (
    <div className="rounded-xl border border-cyan-800/50 bg-cyan-950/20 p-3 flex flex-wrap items-center justify-between gap-3">
      {narrativeCombatActive && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase text-cyan-300">
            Próxima ação:
          </span>
          {(['simple', 'complex', 'extreme'] as NarrativeActionComplexity[]).map((key) => {
            const info = NARRATIVE_ACTION_COMPLEXITY_INFO[key];
            const active = complexity === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChangeComplexity(key)}
                title={info.summary}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  active
                    ? 'bg-cyan-600 text-white border-cyan-400'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:border-cyan-500'
                }`}
              >
                {info.label}
                {info.diceDelta !== 0 ? ` (${info.diceDelta}d20, +${info.abilityPeExtra} PE)` : ''}
              </button>
            );
          })}
        </div>
      )}

      <details className="text-[11px] text-zinc-300">
        <summary className="cursor-pointer font-semibold text-cyan-200 hover:text-white">
          Distâncias ({playingWithoutMapActive ? '7 categorias' : '4 categorias'})
        </summary>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {(playingWithoutMapActive ? SAH_DISTANCE_ZONES_7 : SAH_NARRATIVE_ZONES_4).map((z) => (
            <span
              key={z.id}
              className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px]"
            >
              <strong>{z.label}</strong>: {z.rangeMeters}
            </span>
          ))}
        </div>
      </details>
    </div>
  );
}

interface MundanoAgentTrainingModalProps {
  sheetData: OrdemSheetData;
  allowedSources?: string[] | null;
  attrCap: (k: keyof OrdemAttributes) => number;
  onClose: () => void;
  onComplete: (params: {
    nextClassId: 'combatente' | 'especialista' | 'ocultista';
    bonusAttr: keyof OrdemAttributes;
    trainedSkillIds: string[];
    chosenRitualIds: string[];
  }) => void;
}

export function MundanoAgentTrainingModal({
  sheetData,
  allowedSources,
  attrCap,
  onClose,
  onComplete,
}: MundanoAgentTrainingModalProps) {
  const [nextClassId, setNextClassId] = useState<'combatente' | 'especialista' | 'ocultista'>(
    'combatente'
  );
  const [bonusAttr, setBonusAttr] = useState<keyof OrdemAttributes>(
    () =>
      (['agi', 'for', 'int', 'pre', 'vig'] as Array<keyof OrdemAttributes>).find(
        (k) => Number(sheetData.attributes?.[k] ?? 1) < attrCap(k)
      ) || 'agi'
  );
  const [pickedSkills, setPickedSkills] = useState<string[]>([]);
  const [pickedRituals, setPickedRituals] = useState<string[]>([]);
  const [err, setErr] = useState('');

  const alreadyTrained = new Set(
    (sheetData.skills || []).filter((s) => s.trainingDegree > 0).map((s) => s.id)
  );
  // Perícias do treinamento (OPRPG p. 172)
  const pairs: string[][] =
    nextClassId === 'combatente'
      ? [
          ['fortitude', 'reflexos'],
          ['luta', 'pontaria'],
        ]
      : [];
  const [pairPicks, setPairPicks] = useState<string[]>(['', '']);
  const fixedSkills = nextClassId === 'ocultista' ? ['ocultismo', 'vontade'] : [];
  const pairValues = pairs.map((opts, i) =>
    opts.includes(pairPicks[i])
      ? pairPicks[i]
      : opts.find((o) => !alreadyTrained.has(o)) || opts[0]
  );
  const freeSkillCount = nextClassId === 'especialista' ? 6 : nextClassId === 'ocultista' ? 2 : 0;
  const skillName = (id: string) => ORDEM_SKILLS_METADATA.find((k) => k.id === id)?.name || id;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-zinc-900 border border-amber-600/60 p-5 space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <h3 className="text-base font-black text-white">
            Treinamento da Ordem (Mundano NEX 0% → Agente NEX 5%)
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded bg-zinc-800 text-zinc-300 cursor-pointer"
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-bold uppercase text-amber-300">Nova Classe</label>
          <div className="grid grid-cols-3 gap-2">
            {(['combatente', 'especialista', 'ocultista'] as const).map((cid) => (
              <button
                key={cid}
                type="button"
                onClick={() => {
                  setNextClassId(cid);
                  setPickedSkills([]);
                }}
                className={`p-2 rounded-lg border text-xs font-bold capitalize cursor-pointer ${
                  nextClassId === cid
                    ? 'bg-amber-600 text-white border-amber-400'
                    : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                }`}
              >
                {cid}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-bold uppercase text-amber-300">
            +1 ponto de atributo (até 3)
          </label>
          <div className="flex flex-wrap gap-2">
            {(['agi', 'for', 'int', 'pre', 'vig'] as Array<keyof OrdemAttributes>).map((k) => {
              const cur = Number(sheetData.attributes?.[k] ?? 1);
              const capped = cur >= attrCap(k);
              return (
                <button
                  key={k}
                  type="button"
                  disabled={capped}
                  onClick={() => setBonusAttr(k)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold uppercase cursor-pointer disabled:opacity-40 ${
                    bonusAttr === k
                      ? 'bg-indigo-600 text-white border-indigo-400'
                      : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                  }`}
                >
                  {k} ({cur} → {cur + 1})
                </button>
              );
            })}
          </div>
        </div>

        {pairs.map((opts, i) => (
          <div key={opts.join('-')} className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase text-amber-300">Perícia</span>
            {opts.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setPairPicks((prev) => prev.map((p, j) => (j === i ? id : p)))}
                className={`px-3 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                  pairValues[i] === id
                    ? 'bg-emerald-700/60 text-white border-emerald-400'
                    : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                }`}
              >
                {skillName(id)}
                {alreadyTrained.has(id) ? ' (já treinada)' : ''}
              </button>
            ))}
          </div>
        ))}
        {fixedSkills.length > 0 && (
          <p className="text-xs text-zinc-300">Perícias da classe: {fixedSkills.map(skillName).join(' e ')}.</p>
        )}

        {freeSkillCount > 0 && (
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase text-amber-300">
              Perícias à sua escolha ({pickedSkills.length}/{freeSkillCount})
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto">
              {ORDEM_SKILLS_METADATA.filter(
                (s) => !alreadyTrained.has(s.id) && !fixedSkills.includes(s.id)
              ).map((sk) => {
                const picked = pickedSkills.includes(sk.id);
                return (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() =>
                      setPickedSkills((prev) =>
                        prev.includes(sk.id)
                          ? prev.filter((x) => x !== sk.id)
                          : prev.length < freeSkillCount
                          ? [...prev, sk.id]
                          : prev
                      )
                    }
                    className={`px-2 py-1 rounded border text-left text-[11px] cursor-pointer ${
                      picked
                        ? 'bg-emerald-700/60 border-emerald-400 text-white font-bold'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    {sk.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {nextClassId === 'ocultista' && (
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase text-purple-300">
              3 Rituais Iniciais de 1º Círculo ({pickedRituals.length}/3)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
              {ORDEM_COMPENDIUM_ENTRIES.filter(
                (e) =>
                  e.category === 'spell' &&
                  (e.metadata?.circle || 1) === 1 &&
                  matchesContentSourceFilter(
                    resolveEntrySourceId(e, 'ordem-paranormal'),
                    [],
                    allowedSources,
                    'ordem-paranormal'
                  )
              ).map((r) => {
                const picked = pickedRituals.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() =>
                      setPickedRituals((prev) =>
                        prev.includes(r.id)
                          ? prev.filter((x) => x !== r.id)
                          : prev.length < 3
                          ? [...prev, r.id]
                          : prev
                      )
                    }
                    className={`px-2 py-1 rounded border text-left text-[11px] cursor-pointer ${
                      picked
                        ? 'bg-purple-700/60 border-purple-400 text-white font-bold'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    {r.name} ({r.metadata?.element})
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {err && <p className="text-xs text-red-300">{err}</p>}

        <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
          <button type="button" onClick={onClose} className="trpg-btn-quiet trpg-btn-sm">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              if ((sheetData.attributes?.[bonusAttr] ?? 1) >= attrCap(bonusAttr)) {
                setErr('Escolha um atributo que ainda possa subir.');
                return;
              }
              if (pickedSkills.length < freeSkillCount) {
                setErr(`Escolha ${freeSkillCount} perícias.`);
                return;
              }
              if (nextClassId === 'ocultista' && pickedRituals.length < 3) {
                setErr('Como Ocultista, escolha 3 rituais iniciais de 1º círculo.');
                return;
              }
              onComplete({
                nextClassId,
                bonusAttr,
                trainedSkillIds: [...pairValues, ...fixedSkills, ...pickedSkills],
                chosenRitualIds: nextClassId === 'ocultista' ? pickedRituals : [],
              });
            }}
            className="trpg-btn-primary trpg-btn-sm"
          >
            Concluir Treinamento (NEX 5%)
          </button>
        </div>
      </div>
    </div>
  );
}
