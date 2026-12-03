import { useMemo, useState } from 'react';
import {
  AdvanceSurvivorStageChoices,
  CompendiumEntryData,
  ORDEM_CLASSES,
  ORDEM_COMPENDIUM_ENTRIES,
  ORDEM_SKILLS_METADATA,
  OrdemAttributes,
  OrdemElement,
  OrdemSheetData,
  SAH_SURVIVOR_STAGES,
  SAH_SURVIVOR_TRAILS,
  SURVIVOR_RECRUITMENT_BONUSES,
  SurvivorRecruitmentChoices,
  SurvivorStage,
  SurvivorTrailId,
  advanceSurvivorStage,
  createKnownRitualsKeySet,
  isEmpenhoAbility,
  isOrdemRitualAlreadyOwned,
  matchesContentSourceFilter,
  recruitSurvivorToOrdem,
  resolveEntrySourceId,
} from '@totalrpg/shared';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';
import { ElementBadge, elementChoiceClasses } from '../ui/ElementBadge';
import { ContentSourceFilterBar } from '../ui/ContentSourceFilterBar';
import { SAH_BTN_AMBER, SAH_BTN_NEUTRAL, SAH_USED, type SahPowerProps } from './sahPowerKit';

/**
 * Controles interativos na aba Poderes para as habilidades exclusivas da classe
 * Sobrevivente (Sobrevivendo ao Horror v1.3, Cap. 1, p. 30-32):
 * - Esotérico (Estágio 2): 1 PE + ação padrão para sentir energias paranormais em alcance curto;
 * - Cicatrizado (Estágio 5): trauma elemental (-1d20 em resistência) e sacrifício permanente 1x/sessão.
 */
export function SahSurvivorPowerControls(
  p: SahPowerProps & {
    onSacrificePermanentVital?: (kind: 'pv' | 'pe', reason: string) => void;
    onResetCicatrizadoSession?: () => void;
  }
) {
  if (p.ab.id === 'surv-trail-esoterico-2') {
    return (
      <button
        type="button"
        className={SAH_BTN_AMBER}
        title="Ação padrão + 1 PE: sente energias paranormais em alcance curto (pistas ou alerta de perigo iminente)"
        onClick={() => {
          if (!p.onSpendResource(1)) return;
          p.onFeedback(
            'Esotérico (-1 PE): você sente as energias paranormais em alcance curto (o Mestre informa pistas ou perigos iminentes).'
          );
        }}
      >
        <Icon name="eye" /> Sentir Energias (-1 PE)
      </button>
    );
  }

  if (isEmpenhoAbility(p.ab)) {
    return (
      <span className="text-xs text-zinc-500">
        Use o botão +2 (-1 PE) ao lado da perícia na aba Perícias
      </span>
    );
  }

  if (p.ab.id === 'surv-cicatrizado') {
    const traumaEl = p.sheet.cicatrizadoElement || p.ab.chosenElement || 'Sangue';
    const usedSession = Boolean(p.sheet.cicatrizadoUsedInSession);
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className="px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-[11px] text-zinc-300 inline-flex items-center gap-1"
          title={`Trauma paranormal: sofre -1d20 em testes de resistência contra perigos de ${traumaEl}`}
        >
          Trauma: <ElementBadge element={traumaEl} /> <span className="text-red-300">(-1d20 Resist.)</span>
        </span>
        {usedSession ? (
          <>
            <span className={SAH_USED}>Sacrifício usado nesta sessão</span>
            {p.onResetCicatrizadoSession && (
              <button
                type="button"
                className={SAH_BTN_NEUTRAL}
                title="Liberar novamente o uso de Cicatrizado para uma nova sessão de jogo"
                onClick={() => {
                  p.onResetCicatrizadoSession?.();
                  p.onFeedback('Cicatrizado disponível novamente para a nova sessão.');
                }}
              >
                ↺ Nova Sessão
              </button>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              className={SAH_BTN_AMBER}
              title="Reação (1x/sessão): sacrifica 1 PV máximo permanentemente para ignorar um dano mental ou gasto de PE"
              onClick={() => {
                if (
                  !window.confirm(
                    'Cicatrizado: sacrificar 1 PV máximo PERMANENTEMENTE para ignorar um dano mental ou gasto de PE (1x por sessão)?'
                  )
                ) {
                  return;
                }
                p.onSacrificePermanentVital?.(
                  'pv',
                  'Cicatrizado (-1 PV Máx Permanente → ignorou dano mental / gasto de PE)'
                );
                p.onFeedback(
                  'Cicatrizado ativado (-1 PV Máx permanente): dano mental ou gasto de PE ignorado!'
                );
              }}
            >
              <Icon name="heart-crack" /> -1 PV Perm. (Ignorar Mental/PE)
            </button>
            <button
              type="button"
              className={SAH_BTN_AMBER}
              title="Reação (1x/sessão): sacrifica 1 PE máximo permanentemente para reduzir um dano físico à metade"
              onClick={() => {
                if (
                  !window.confirm(
                    'Cicatrizado: sacrificar 1 PE máximo PERMANENTEMENTE para reduzir um dano físico à metade (1x por sessão)?'
                  )
                ) {
                  return;
                }
                p.onSacrificePermanentVital?.(
                  'pe',
                  'Cicatrizado (-1 PE Máx Permanente → dano físico reduzido à metade)'
                );
                p.onFeedback(
                  'Cicatrizado ativado (-1 PE Máx permanente): dano físico reduzido à metade!'
                );
              }}
            >
              <Icon name="shield" /> -1 PE Perm. (Metade Dano Físico)
            </button>
          </>
        )}
      </div>
    );
  }

  return null;
}

const ATTR_OPTIONS: Array<{ key: keyof OrdemAttributes; code: string; label: string; hint: string }> = [
  { key: 'agi', code: 'AGI', label: 'Agilidade', hint: 'Defesa, Pontaria, Reflexos, Furtividade' },
  { key: 'for', code: 'FOR', label: 'Força', hint: 'Luta, Atletismo, Carga' },
  { key: 'int', code: 'INT', label: 'Intelecto', hint: '+1 nova perícia treinada!' },
  { key: 'pre', code: 'PRE', label: 'Presença', hint: '+1 PE máximo!' },
  { key: 'vig', code: 'VIG', label: 'Vigor', hint: '+1 PV máximo!' },
];

export interface SahSurvivorStageModalProps {
  open: boolean;
  onClose: () => void;
  sheet: OrdemSheetData;
  compendiumEntries: CompendiumEntryData[];
  allowedSources?: string[] | null;
  onConfirm: (nextSheet: OrdemSheetData, summary: string) => void;
}

export function SahSurvivorStageModal({
  open,
  onClose,
  sheet,
  compendiumEntries,
  allowedSources,
  onConfirm,
}: SahSurvivorStageModalProps) {
  const currentStage = Math.max(1, Math.min(4, Number(sheet.survivorStage || 1))) as 1 | 2 | 3 | 4;
  const nextStage = (currentStage + 1) as SurvivorStage;
  const milestone = SAH_SURVIVOR_STAGES.find((m) => m.stage === nextStage)!;

  const [trailId, setTrailId] = useState<SurvivorTrailId>(
    (sheet.survivorTrail as SurvivorTrailId) || 'durao'
  );
  const [extraSkillId, setExtraSkillId] = useState<string>('');
  const [attrKey, setAttrKey] = useState<keyof OrdemAttributes>('vig');
  const [entendidoIds, setEntendidoIds] = useState<string[]>([]);
  const [ritualSourceFilter, setRitualSourceFilter] = useState<string[]>([]);
  const [iniciadoRitualId, setIniciadoRitualId] = useState<string>('');
  const [amaldicoarPrompt, setAmaldicoarPrompt] = useState<boolean>(false);
  const [cicatrizadoEl, setCicatrizadoEl] = useState<OrdemElement>('Sangue');
  const [error, setError] = useState<string>('');

  const activeTrail = (nextStage === 2 ? trailId : sheet.survivorTrail || sheet.trail) as
    | SurvivorTrailId
    | undefined;
  const activeTrailDef = SAH_SURVIVOR_TRAILS.find((t) => t.id === activeTrail);

  const untrainedSkills = useMemo(
    () =>
      ORDEM_SKILLS_METADATA.filter((m) => {
        const sk = sheet.skills.find((s) => s.id === m.id);
        return !sk || sk.trainingDegree < 5;
      }),
    [sheet.skills]
  );

  const trainedNonCombatSkills = useMemo(
    () =>
      ORDEM_SKILLS_METADATA.filter((m) => {
        if (m.id === 'luta' || m.id === 'pontaria') return false;
        const sk = sheet.skills.find((s) => s.id === m.id);
        return Boolean(sk && sk.trainingDegree >= 5);
      }),
    [sheet.skills]
  );

  const firstCircleRituals = useMemo(() => {
    const pool =
      compendiumEntries.some((e) => e.category === 'spell')
        ? compendiumEntries
        : ORDEM_COMPENDIUM_ENTRIES;
    const known = createKnownRitualsKeySet(sheet.abilities || []);
    return pool
      .filter(
        (e) =>
          e.category === 'spell' &&
          (e.metadata?.circle || 1) === 1 &&
          !isOrdemRitualAlreadyOwned(e, sheet.abilities || [], known) &&
          matchesContentSourceFilter(
            resolveEntrySourceId(e, 'ordem-paranormal'),
            ritualSourceFilter,
            allowedSources,
            'ordem-paranormal'
          )
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [compendiumEntries, sheet.abilities, ritualSourceFilter, allowedSources]);

  const handleApply = () => {
    setError('');
    if (nextStage === 2) {
      if (!trailId) {
        setError('Escolha uma trilha de Sobrevivente.');
        return;
      }
      if (trailId === 'esperto' && untrainedSkills.length > 0 && !extraSkillId) {
        setError('Esperto: escolha 1 perícia adicional para treinar.');
        return;
      }
    }
    if (nextStage === 3) {
      if ((sheet.attributes[attrKey] || 0) >= 3) {
        setError('No 3º estágio não é possível elevar um atributo acima de 3.');
        return;
      }
      if (attrKey === 'int' && untrainedSkills.length > 0 && !extraSkillId) {
        setError('Ao aumentar Intelecto, escolha 1 nova perícia treinada.');
        return;
      }
    }
    if (nextStage === 4) {
      if (activeTrail === 'esperto') {
        const reqCount = Math.min(2, trainedNonCombatSkills.length);
        if (entendidoIds.length < reqCount) {
          setError(`Entendido: escolha ${reqCount} perícia(s) treinada(s) (exceto Luta e Pontaria).`);
          return;
        }
      }
      if (activeTrail === 'esoterico' && firstCircleRituals.length > 0 && !iniciadoRitualId) {
        setError('Iniciado: escolha 1 ritual de 1º círculo.');
        return;
      }
    }

    const choices: AdvanceSurvivorStageChoices = {
      trailId: nextStage === 2 ? trailId : undefined,
      extraTrainedSkillId:
        (nextStage === 2 && trailId === 'esperto') || (nextStage === 3 && attrKey === 'int')
          ? extraSkillId
          : undefined,
      attrKey: nextStage === 3 ? attrKey : undefined,
      entendidoSkillIds: nextStage === 4 && activeTrail === 'esperto' ? entendidoIds : undefined,
      iniciadoRitualId: nextStage === 4 && activeTrail === 'esoterico' ? iniciadoRitualId : undefined,
      cicatrizadoElement: nextStage === 5 ? cicatrizadoEl : undefined,
    };

    const pool =
      compendiumEntries.some((e) => e.category === 'spell')
        ? compendiumEntries
        : ORDEM_COMPENDIUM_ENTRIES;
    const updated = advanceSurvivorStage(sheet, choices, pool);
    onConfirm(
      updated,
      `Sobrevivente evoluiu para o Estágio ${nextStage} (${milestone.title})`
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={`Subir de Estágio — Sobrevivente (${currentStage} → ${nextStage})`}
      description={`Estágio ${nextStage}: ${milestone.title} • +2 PV, +1 PE, +2 SAN (Limite de PE permanece 1)`}
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-black text-white cursor-pointer"
          >
            Confirmar Estágio {nextStage}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-950/60 border border-red-700 text-xs font-semibold text-red-200">
            {error}
          </div>
        )}

        {nextStage === 2 && (
          <div className="space-y-3">
            <p className="text-xs text-zinc-300">
              No <strong>2º Estágio</strong>, escolha sua trilha de Sobrevivente e receba sua primeira habilidade:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {SAH_SURVIVOR_TRAILS.map((tr) => {
                const selected = trailId === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => setTrailId(tr.id)}
                    className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                      selected
                        ? 'bg-amber-600/20 border-amber-500 shadow'
                        : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <div className="font-black text-sm text-white mb-1">{tr.name}</div>
                    <p className="text-[11px] text-zinc-400 mb-2">{tr.description}</p>
                    <div className="text-[11px] text-amber-300 font-semibold">
                      {tr.id === 'durao' && 'Est. 2: +4 PV (+2 PV adicional no Est. 3)'}
                      {tr.id === 'esperto' && 'Est. 2: +1 perícia treinada à escolha'}
                      {tr.id === 'esoterico' && 'Est. 2: Sentir energias paranormais (1 PE)'}
                    </div>
                  </button>
                );
              })}
            </div>

            {trailId === 'esperto' && untrainedSkills.length > 0 && (
              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                <label className="block text-xs font-bold text-amber-300">
                  Esperto: escolha 1 nova perícia treinada:
                </label>
                <select
                  value={extraSkillId}
                  onChange={(e) => setExtraSkillId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-white"
                >
                  <option value="">-- Selecione a perícia --</option>
                  {untrainedSkills.map((sk) => (
                    <option key={sk.id} value={sk.id}>
                      {sk.name} ({sk.attribute.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {nextStage === 3 && (
          <div className="space-y-3">
            <p className="text-xs text-zinc-300">
              No <strong>3º Estágio</strong>, aumente 1 atributo à sua escolha em <strong>+1</strong> (máximo <strong>3</strong>).
              {activeTrail === 'durao' && (
                <span className="block mt-1 text-emerald-300 font-semibold">
                  ✓ Trilha Durão: você também recebe automaticamente +2 PV adicionais (total +6 PV da trilha)!
                </span>
              )}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {ATTR_OPTIONS.map((opt) => {
                const curr = sheet.attributes[opt.key] || 0;
                const capped = curr >= 3;
                const active = attrKey === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={capped}
                    onClick={() => setAttrKey(opt.key)}
                    className={`p-3 rounded-xl border text-center transition ${
                      capped
                        ? 'bg-zinc-950 border-zinc-800/50 opacity-40 cursor-not-allowed'
                        : active
                        ? 'bg-amber-600/20 border-amber-500 cursor-pointer'
                        : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700 cursor-pointer'
                    }`}
                  >
                    <div className="text-xs font-black text-amber-400">{opt.code}</div>
                    <div className="text-lg font-black text-white my-0.5">
                      {curr} → {Math.min(3, curr + 1)}
                    </div>
                    <div className="text-[10px] text-zinc-400">{opt.hint}</div>
                  </button>
                );
              })}
            </div>

            {attrKey === 'int' && (sheet.attributes.int || 0) < 3 && untrainedSkills.length > 0 && (
              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                <label className="block text-xs font-bold text-amber-300">
                  +1 Intelecto: escolha sua nova perícia treinada:
                </label>
                <select
                  value={extraSkillId}
                  onChange={(e) => setExtraSkillId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-white"
                >
                  <option value="">-- Selecione a perícia --</option>
                  {untrainedSkills.map((sk) => (
                    <option key={sk.id} value={sk.id}>
                      {sk.name} ({sk.attribute.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {nextStage === 4 && (
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-zinc-950 border border-amber-500/40">
              <div className="text-xs font-black uppercase text-amber-400">
                2ª Habilidade da Trilha {activeTrailDef?.name || ''}
              </div>
              <p className="text-xs text-zinc-300 mt-1">
                {activeTrail === 'durao' &&
                  'Pancada Forte: gaste 1 PE ao fazer um ataque para receber +1d20 no teste de ataque (se for recrutado como Combatente, vira -1 PE em Ataque Especial).'}
                {activeTrail === 'esperto' &&
                  'Entendido: escolha 2 perícias treinadas (exceto Luta e Pontaria); gaste 1 PE para somar +1d4 no teste (se for recrutado como Especialista, vira -1 PE em Perito).'}
                {activeTrail === 'esoterico' &&
                  'Iniciado: você aprende e pode conjurar 1 ritual de 1º círculo à sua escolha (mantido caso se torne Ocultista).'}
              </p>
            </div>

            {activeTrail === 'esperto' && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-zinc-200">
                  Escolha 2 perícias treinadas ({entendidoIds.length}/2):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {trainedNonCombatSkills.map((sk) => {
                    const picked = entendidoIds.includes(sk.id);
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        onClick={() =>
                          setEntendidoIds((prev) =>
                            picked
                              ? prev.filter((x) => x !== sk.id)
                              : prev.length < 2
                              ? [...prev, sk.id]
                              : prev
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                          picked
                            ? 'bg-blue-600 text-white border-blue-400'
                            : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                        }`}
                      >
                        {sk.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTrail === 'esoterico' && (
              <div className="space-y-2.5">
                <ContentSourceFilterBar
                  system="ordem-paranormal"
                  allowedSources={allowedSources}
                  selectedSources={ritualSourceFilter}
                  onChange={setRitualSourceFilter}
                  compact
                />
                {amaldicoarPrompt && (
                  <div className="p-3 rounded-xl bg-zinc-950 border border-purple-500/60 space-y-2">
                    <span className="text-xs font-bold text-purple-200 block">
                      Escolha o elemento de Amaldiçoar Arma:
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(['Sangue', 'Morte', 'Conhecimento', 'Energia'] as const).map((el) => (
                        <button
                          key={el}
                          type="button"
                          onClick={() => {
                            setIniciadoRitualId(`ord-rit-amaldicoar-arma:${el}`);
                            setAmaldicoarPrompt(false);
                          }}
                          className={`py-2 px-3 rounded-lg text-xs font-bold ${elementChoiceClasses(
                            el,
                            iniciadoRitualId === `ord-rit-amaldicoar-arma:${el}`
                          )}`}
                        >
                          {el}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                  {firstCircleRituals.map((rit) => {
                    const isAmald = rit.id === 'ord-rit-amaldicoar-arma';
                    const picked =
                      iniciadoRitualId === rit.id || iniciadoRitualId.startsWith(`${rit.id}:`);
                    return (
                      <button
                        key={rit.id}
                        type="button"
                        onClick={() => {
                          if (isAmald) setAmaldicoarPrompt(true);
                          else setIniciadoRitualId(rit.id);
                        }}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                          picked
                            ? 'bg-purple-600/20 border-purple-400'
                            : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white">{rit.name}</span>
                          <ElementBadge element={rit.metadata?.element} />
                        </div>
                        <p className="text-[11px] text-zinc-400 line-clamp-2 mt-1">
                          {rit.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {nextStage === 5 && (
          <div className="space-y-3">
            <p className="text-xs text-zinc-300">
              No <strong>5º Estágio (Cicatrizado)</strong>, escolha o elemento de um perigo paranormal que deixou marcas em você
              (você sofre <strong>-1d20</strong> em testes de resistência contra esse perigo, mas pode sacrificar 1 PV ou 1 PE permanentemente 1x/sessão como reação):
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['Sangue', 'Morte', 'Conhecimento', 'Energia'] as const).map((el) => (
                <button
                  key={el}
                  type="button"
                  onClick={() => setCicatrizadoEl(el)}
                  className={`py-2.5 px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${elementChoiceClasses(
                    el,
                    cicatrizadoEl === el
                  )}`}
                >
                  <Icon name={el.toLowerCase()} size={16} /> {el}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}

export interface SahSurvivorRecruitModalProps {
  open: boolean;
  onClose: () => void;
  sheet: OrdemSheetData;
  compendiumEntries: CompendiumEntryData[];
  allowedSources?: string[] | null;
  onConfirm: (nextSheet: OrdemSheetData, summary: string) => void;
}

export function SahSurvivorRecruitModal({
  open,
  onClose,
  sheet,
  compendiumEntries,
  allowedSources,
  onConfirm,
}: SahSurvivorRecruitModalProps) {
  const [targetClass, setTargetClass] = useState<'combatente' | 'especialista' | 'ocultista'>(
    'combatente'
  );
  const [combatAttack, setCombatAttack] = useState<'luta' | 'pontaria'>('luta');
  const [combatDefense, setCombatDefense] = useState<'fortitude' | 'reflexos'>('fortitude');
  const [freeSkillIds, setFreeSkillIds] = useState<string[]>([]);
  const [peritoIds, setPeritoIds] = useState<string[]>([]);
  const [ritualSourceFilter, setRitualSourceFilter] = useState<string[]>([]);
  const [chosenRituals, setChosenRituals] = useState<string[]>([]);
  const [amaldicoarPrompt, setAmaldicoarPrompt] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const alreadyTrainedSet = useMemo(
    () => new Set(sheet.skills.filter((s) => s.trainingDegree >= 5).map((s) => s.id)),
    [sheet.skills]
  );

  const mandatoryIds = useMemo(() => {
    if (targetClass === 'combatente') return [combatAttack, combatDefense];
    if (targetClass === 'ocultista') return ['ocultismo', 'vontade'];
    return [];
  }, [targetClass, combatAttack, combatDefense]);

  const collisionBonus = useMemo(
    () => mandatoryIds.filter((id) => alreadyTrainedSet.has(id)).length,
    [mandatoryIds, alreadyTrainedSet]
  );

  const requiredFreeCount = useMemo(() => {
    const base = SURVIVOR_RECRUITMENT_BONUSES[targetClass].freeSkills + collisionBonus;
    const availableCount = ORDEM_SKILLS_METADATA.filter(
      (m) => !alreadyTrainedSet.has(m.id) && !mandatoryIds.includes(m.id)
    ).length;
    return Math.min(base, availableCount);
  }, [targetClass, collisionBonus, alreadyTrainedSet, mandatoryIds]);

  const resultingTrainedNonCombat = useMemo(() => {
    const union = new Set<string>([
      ...Array.from(alreadyTrainedSet),
      ...mandatoryIds,
      ...freeSkillIds,
    ]);
    return ORDEM_SKILLS_METADATA.filter(
      (m) => m.id !== 'luta' && m.id !== 'pontaria' && union.has(m.id)
    );
  }, [alreadyTrainedSet, mandatoryIds, freeSkillIds]);

  const firstCircleRituals = useMemo(() => {
    const pool =
      compendiumEntries.some((e) => e.category === 'spell')
        ? compendiumEntries
        : ORDEM_COMPENDIUM_ENTRIES;
    const known = createKnownRitualsKeySet(sheet.abilities || []);
    return pool
      .filter(
        (e) =>
          e.category === 'spell' &&
          (e.metadata?.circle || 1) === 1 &&
          !isOrdemRitualAlreadyOwned(e, sheet.abilities || [], known) &&
          matchesContentSourceFilter(
            resolveEntrySourceId(e, 'ordem-paranormal'),
            ritualSourceFilter,
            allowedSources,
            'ordem-paranormal'
          )
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [compendiumEntries, sheet.abilities, ritualSourceFilter, allowedSources]);

  const handleClassSwitch = (next: 'combatente' | 'especialista' | 'ocultista') => {
    setTargetClass(next);
    setFreeSkillIds([]);
    setPeritoIds([]);
    setChosenRituals([]);
    setError('');
  };

  const handleConfirm = () => {
    setError('');
    if (freeSkillIds.length < requiredFreeCount) {
      setError(`Escolha ${requiredFreeCount} perícia(s) treinada(s) (${freeSkillIds.length}/${requiredFreeCount}).`);
      return;
    }
    if (targetClass === 'especialista') {
      const needPerito = Math.min(2, resultingTrainedNonCombat.length);
      if (peritoIds.length < needPerito) {
        setError(`Perito: escolha ${needPerito} perícia(s) treinada(s) (${peritoIds.length}/${needPerito}).`);
        return;
      }
    }
    if (targetClass === 'ocultista') {
      const needRituals = Math.min(3, firstCircleRituals.length);
      if (chosenRituals.length < needRituals) {
        setError(`Escolhido pelo Outro Lado: escolha ${needRituals} ritual(is) de 1º círculo (${chosenRituals.length}/${needRituals}).`);
        return;
      }
    }

    const clsDef = ORDEM_CLASSES.find((c) => c.id === targetClass)!;
    const choices: SurvivorRecruitmentChoices = {
      targetClass,
      combatAttackSkill: targetClass === 'combatente' ? combatAttack : undefined,
      combatDefenseSkill: targetClass === 'combatente' ? combatDefense : undefined,
      freeSkillIds: freeSkillIds.slice(0, requiredFreeCount),
      peritoSkillIds: targetClass === 'especialista' ? peritoIds : undefined,
      chosenRitualIds: targetClass === 'ocultista' ? chosenRituals : undefined,
    };
    const pool =
      compendiumEntries.some((e) => e.category === 'spell')
        ? compendiumEntries
        : ORDEM_COMPENDIUM_ENTRIES;
    const updated = recruitSurvivorToOrdem(sheet, choices, clsDef, pool);
    onConfirm(
      updated,
      `Treinamento Especial concluído: recrutado para a Ordem como ${clsDef.name} (NEX 5%)!`
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title="Treinamento Especial — Recrutar para a Ordo Realitas"
      description="Em vez de subir mais um estágio como sobrevivente, o personagem ingressa em NEX 5% mantendo suas habilidades conquistadas (SaH p. 32)."
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white cursor-pointer"
          >
            Concluir Recrutamento (NEX 5%)
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-950/60 border border-red-700 text-xs font-semibold text-red-200">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {(['combatente', 'especialista', 'ocultista'] as const).map((cId) => {
            const cDef = ORDEM_CLASSES.find((c) => c.id === cId)!;
            const bonus = SURVIVOR_RECRUITMENT_BONUSES[cId];
            const active = targetClass === cId;
            return (
              <button
                key={cId}
                type="button"
                onClick={() => handleClassSwitch(cId)}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  active
                    ? 'bg-emerald-600/20 border-emerald-400 shadow'
                    : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700'
                }`}
              >
                <div className="font-black text-sm text-white mb-1">{cDef.name}</div>
                <p className="text-[11px] text-emerald-300 font-semibold leading-snug">
                  {bonus.summary}
                </p>
              </button>
            );
          })}
        </div>

        {targetClass === 'combatente' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
            <div>
              <span className="block text-xs font-bold text-amber-300 mb-1.5">
                Perícia de Ataque:
              </span>
              <div className="flex gap-2">
                {(['luta', 'pontaria'] as const).map((sk) => (
                  <button
                    key={sk}
                    type="button"
                    onClick={() => setCombatAttack(sk)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      combatAttack === sk
                        ? 'bg-amber-600 text-white border-amber-400'
                        : 'bg-zinc-900 text-zinc-400 border-zinc-700'
                    }`}
                  >
                    {sk === 'luta' ? 'Luta' : 'Pontaria'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="block text-xs font-bold text-amber-300 mb-1.5">
                Perícia de Resistência:
              </span>
              <div className="flex gap-2">
                {(['fortitude', 'reflexos'] as const).map((sk) => (
                  <button
                    key={sk}
                    type="button"
                    onClick={() => setCombatDefense(sk)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      combatDefense === sk
                        ? 'bg-amber-600 text-white border-amber-400'
                        : 'bg-zinc-900 text-zinc-400 border-zinc-700'
                    }`}
                  >
                    {sk === 'fortitude' ? 'Fortitude' : 'Reflexos'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {requiredFreeCount > 0 && (
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
            <span className="block text-xs font-bold text-zinc-200">
              Escolha {requiredFreeCount} perícia(s) treinada(s) ({freeSkillIds.length}/{requiredFreeCount})
              {collisionBonus > 0 ? ` (inclui +${collisionBonus} por colisão com perícia já treinada)` : ''}:
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-h-48 overflow-y-auto pr-1">
              {ORDEM_SKILLS_METADATA.map((sk) => {
                const locked = alreadyTrainedSet.has(sk.id) || mandatoryIds.includes(sk.id);
                const picked = freeSkillIds.includes(sk.id);
                return (
                  <button
                    key={sk.id}
                    type="button"
                    disabled={locked}
                    onClick={() =>
                      setFreeSkillIds((prev) =>
                        picked
                          ? prev.filter((x) => x !== sk.id)
                          : prev.length < requiredFreeCount
                          ? [...prev, sk.id]
                          : prev
                      )
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-left text-xs border transition ${
                      locked
                        ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-300 cursor-default'
                        : picked
                        ? 'bg-amber-600/25 border-amber-500 text-white font-bold cursor-pointer'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700 cursor-pointer'
                    }`}
                  >
                    {sk.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {targetClass === 'especialista' && (
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-blue-500/40 space-y-2">
            <span className="block text-xs font-bold text-blue-200">
              Habilidade Perito: escolha 2 perícias treinadas (exceto Luta e Pontaria) ({peritoIds.length}/2):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {resultingTrainedNonCombat.map((sk) => {
                const picked = peritoIds.includes(sk.id);
                return (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() =>
                      setPeritoIds((prev) =>
                        picked
                          ? prev.filter((x) => x !== sk.id)
                          : prev.length < 2
                          ? [...prev, sk.id]
                          : prev
                      )
                    }
                    className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                      picked
                        ? 'bg-blue-600 text-white border-blue-400'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                    }`}
                  >
                    {sk.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {targetClass === 'ocultista' && (
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-purple-500/40 space-y-2.5">
            <span className="block text-xs font-bold text-purple-200">
              Escolhido pelo Outro Lado: escolha 3 rituais de 1º círculo ({chosenRituals.length}/3):
            </span>
            <ContentSourceFilterBar
              system="ordem-paranormal"
              allowedSources={allowedSources}
              selectedSources={ritualSourceFilter}
              onChange={setRitualSourceFilter}
              compact
            />
            {amaldicoarPrompt && (
              <div className="p-3 rounded-lg bg-zinc-900 border border-purple-500/60 space-y-2">
                <span className="text-xs font-bold text-purple-200 block">
                  Elemento para Amaldiçoar Arma:
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['Sangue', 'Morte', 'Conhecimento', 'Energia'] as const).map((el) => {
                    const key = `ord-rit-amaldicoar-arma:${el}`;
                    const has = chosenRituals.includes(key);
                    return (
                      <button
                        key={el}
                        type="button"
                        onClick={() => {
                          setChosenRituals((prev) =>
                            has
                              ? prev.filter((x) => x !== key)
                              : prev.length < 3
                              ? [...prev, key]
                              : prev
                          );
                          setAmaldicoarPrompt(false);
                        }}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold ${elementChoiceClasses(el, has)}`}
                      >
                        {el}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
              {firstCircleRituals.map((rit) => {
                const isAmald = rit.id === 'ord-rit-amaldicoar-arma';
                const matches = chosenRituals.filter(
                  (id) => id === rit.id || id.startsWith(`${rit.id}:`)
                );
                const picked = matches.length > 0;
                return (
                  <button
                    key={rit.id}
                    type="button"
                    onClick={() => {
                      if (isAmald) {
                        setAmaldicoarPrompt(true);
                        return;
                      }
                      setChosenRituals((prev) =>
                        picked
                          ? prev.filter((x) => x !== rit.id)
                          : prev.length < 3
                          ? [...prev, rit.id]
                          : prev
                      );
                    }}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      picked
                        ? 'bg-purple-600/20 border-purple-400'
                        : 'bg-zinc-900 border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{rit.name}</span>
                      <ElementBadge element={rit.metadata?.element} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
