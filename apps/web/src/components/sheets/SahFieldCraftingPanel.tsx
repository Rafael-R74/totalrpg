import { useMemo, useState } from 'react';
import {
  CompendiumEntryData,
  ComputedBonuses,
  ORDEM_COMPENDIUM_ENTRIES,
  OrdemElement,
  OrdemSheetData,
  RPGItem,
  SAH_FIELD_CRAFTING_TEXTS,
  SahFieldCraftSelection,
  SAH_CRAFT_PROFESSION_META,
  SahCraftProfession,
  classifyCraftableCompendiumItem,
  computeFieldCraftingCheck,
  detectMuambeiroCraftingCapabilities,
  detectOwnedProfessionKit,
  formatOrdemDiceLabel,
  matchesContentSourceFilter,
  resolveEntrySourceId,
} from '@totalrpg/shared';
import { Icon } from '../ui/Icon';
import { SourceTagBadge } from '../ui/ContentSourceFilterBar';

export interface SahFieldCraftingPanelProps {
  sheetData: OrdemSheetData;
  inventory: RPGItem[];
  bonuses: ComputedBonuses;
  compendiumEntries: CompendiumEntryData[];
  allowedSources?: string[] | null;
  actionsRemaining: number;
  selection: SahFieldCraftSelection;
  onChangeSelection: (patch: Partial<SahFieldCraftSelection>) => void;
  onToggleSpecialty: (prof: SahCraftProfession) => void;
}

const PROFESSIONS: SahCraftProfession[] = ['armeiro', 'quimico', 'engenheiro'];
const ELEMENTS_FOUR: Exclude<OrdemElement, 'Medo'>[] = [
  'Sangue',
  'Morte',
  'Conhecimento',
  'Energia',
];

export function SahFieldCraftingPanel({
  sheetData,
  inventory,
  bonuses,
  compendiumEntries,
  allowedSources,
  actionsRemaining,
  selection,
  onChangeSelection,
  onToggleSpecialty,
}: SahFieldCraftingPanelProps) {
  const selectedActionsToSpend = selection.actionsToSpend;
  const selectedEntryId = selection.entryId;
  const selectedProfession = selection.profession;
  const isImprovised = selection.isImprovised;
  const chosenElement = selection.element;
  const hasWorkshopOverride = selection.hasWorkshop;
  const onChangeActionsToSpend = (n: number) => onChangeSelection({ actionsToSpend: n });
  const onSelectEntry = (entryId: string, defaultProf: SahCraftProfession) =>
    onChangeSelection({ entryId, profession: defaultProf, isImprovised: false });
  const onSelectProfession = (prof: SahCraftProfession) => onChangeSelection({ profession: prof });
  const onToggleImprovised = (v: boolean) => onChangeSelection({ isImprovised: v });
  const onChangeElement = (el: OrdemElement) => onChangeSelection({ element: el });
  const onToggleWorkshopOverride = (v: boolean) => onChangeSelection({ hasWorkshop: v });
  const onAbandonProject = () => onChangeSelection({ abandonPending: true, entryId: '' });
  const [search, setSearch] = useState('');
  const [profFilter, setProfFilter] = useState<'ALL' | SahCraftProfession>('ALL');
  const [catFilter, setCatFilter] = useState<'ALL' | number>('ALL');
  const [showFullRule, setShowFullRule] = useState(false);

  const abilities = sheetData.abilities || [];
  const caps = useMemo(
    () => detectMuambeiroCraftingCapabilities(abilities, sheetData, inventory),
    [abilities, sheetData, inventory]
  );

  const profSkill = sheetData.skills.find((s) => s.id === 'profissao');
  const isTrainedInProfissao = (profSkill?.trainingDegree || 0) >= 5;
  const effectiveSpecialties = useMemo(
    () => new Set<SahCraftProfession>(caps.trainedSpecialties),
    [caps.trainedSpecialties]
  );

  const catalogPool = compendiumEntries.length > 0 ? compendiumEntries : ORDEM_COMPENDIUM_ENTRIES;

  const craftableCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalogPool
      .filter((entry) => {
        if (entry.category !== 'item') return false;
        const src = resolveEntrySourceId(entry, 'ordem-paranormal');
        if (!matchesContentSourceFilter(src, [], allowedSources, 'ordem-paranormal')) return false;
        const cls = classifyCraftableCompendiumItem(entry, caps);
        if (!cls.craftable) return false;
        if (profFilter !== 'ALL' && !cls.allowedProfessions.includes(profFilter)) return false;
        if (catFilter !== 'ALL' && cls.baseCategory !== catFilter) return false;
        if (q && !entry.name.toLowerCase().includes(q) && !entry.description.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .map((entry) => ({
        entry,
        classification: classifyCraftableCompendiumItem(entry, caps),
        sourceId: resolveEntrySourceId(entry, 'ordem-paranormal'),
      }))
      .sort(
        (a, b) =>
          a.classification.baseCategory - b.classification.baseCategory ||
          a.entry.name.localeCompare(b.entry.name, 'pt-BR')
      );
  }, [catalogPool, allowedSources, caps, profFilter, catFilter, search]);

  const pending = sheetData.pendingCraftProject || null;
  const activeEntry = useMemo(() => {
    const idToFind = pending?.entryId || selectedEntryId;
    return (
      catalogPool.find((e) => e.id === idToFind) ||
      craftableCatalog[0]?.entry ||
      null
    );
  }, [pending, selectedEntryId, catalogPool, craftableCatalog]);

  const activeClassification = useMemo(
    () => (activeEntry ? classifyCraftableCompendiumItem(activeEntry, caps) : null),
    [activeEntry, caps]
  );

  const effectiveProfession: SahCraftProfession = pending
    ? pending.profession
    : activeClassification && !activeClassification.allowedProfessions.includes(selectedProfession)
    ? activeClassification.allowedProfessions[0]
    : selectedProfession;

  const effectiveImprovised = pending
    ? pending.isImprovised
    : Boolean(isImprovised && activeClassification?.canBeImprovised);

  const ownedKit = detectOwnedProfessionKit(effectiveProfession, inventory);
  const hasKitOrWorkshop = ownedKit || hasWorkshopOverride;
  const check = activeClassification
    ? computeFieldCraftingCheck({
        classification: activeClassification,
        isImprovised: effectiveImprovised,
        hasKitOrWorkshop,
        caps,
      })
    : null;

  const profAttrKey = (profSkill?.attribute || 'int') as keyof OrdemSheetData['attributes'];
  const profAttrVal = Number(sheetData.attributes?.[profAttrKey] || 0) + (bonuses.attributes[profAttrKey] || 0);
  const profDice = profAttrVal + bonuses.skillDiceAll + (bonuses.skillDice['profissao'] || 0);
  const hasSpecForTarget = effectiveSpecialties.has(effectiveProfession);
  const profBaseMod =
    (profSkill?.trainingDegree || 0) +
    (profSkill?.otherModifier || 0) +
    bonuses.skillBonusAll +
    (bonuses.skillBonus['profissao'] || 0);
  const totalRollMod = profBaseMod + (check?.extraSkillMod || 0);

  const actionsAlreadyDone = pending ? pending.actionsDone : 0;
  const actionsNeededTotal = pending ? pending.actionsTotal : (activeClassification?.actionsRequired ?? 1);
  const remainingProjectActions = Math.max(1, actionsNeededTotal - actionsAlreadyDone);
  const maxSpendNow = Math.max(1, Math.min(remainingProjectActions, Math.max(1, actionsRemaining)));
  const clampedSpendNow = Math.max(1, Math.min(maxSpendNow, selectedActionsToSpend));
  const willCompleteNow = actionsAlreadyDone + clampedSpendNow >= actionsNeededTotal;
  const ruleRef = SAH_FIELD_CRAFTING_TEXTS.fabricacao_em_campo;

  return (
    <div className="space-y-3 pt-2 border-t border-zinc-800/80">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] text-zinc-400">
          <span className="font-bold text-amber-300">Fabricação em Campo (SaH, p. 94):</span>{' '}
          1 ação p/ consumíveis ou 2 p/ equipamentos duráveis. Teste rolado na ação que conclui o item.
        </div>
        <button
          type="button"
          onClick={() => setShowFullRule((v) => !v)}
          className="text-[11px] text-indigo-300 hover:text-indigo-200 underline cursor-pointer"
        >
          {showFullRule ? 'Ocultar regra' : 'Ver regra completa'}
        </button>
      </div>

      {showFullRule && ruleRef && (
        <div className="p-2.5 rounded-lg bg-zinc-900/90 border border-zinc-800 text-[11px] text-zinc-300 leading-relaxed whitespace-pre-wrap">
          {ruleRef.description || ruleRef.summary}
        </div>
      )}

      {/* Badges de Muambeiro & Chave de Fenda */}
      {(caps.hasMascate || caps.hasFabricacaoPropria || caps.hasLaboratorioDeCampo || caps.hasUniversalScrewdriver) && (
        <div className="flex flex-wrap gap-1.5">
          {caps.hasMascate && (
            <span className="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-700/70 text-[10px] font-bold text-amber-200">
              Mascate (10%): Improvisado -10 DT
            </span>
          )}
          {caps.hasFabricacaoPropria && (
            <span className="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-700/70 text-[10px] font-bold text-emerald-200">
              Fabricação Própria (40%): 2x consumíveis ou 1 ação duráveis mundanos
            </span>
          )}
          {caps.hasLaboratorioDeCampo && (
            <span className="px-2 py-0.5 rounded bg-purple-950/70 border border-purple-700/70 text-[10px] font-bold text-purple-200">
              Laboratório de Campo (65%): Itens paranormais (3 ações)
            </span>
          )}
          {caps.hasUniversalScrewdriver && (
            <span className="px-2 py-0.5 rounded bg-cyan-950/70 border border-cyan-700/70 text-[10px] font-bold text-cyan-200">
              Chave de Fenda Universal: +2 no teste
            </span>
          )}
        </div>
      )}

      {/* Projeto em andamento (ações não consecutivas) */}
      {pending && (
        <div className="p-3 rounded-xl bg-amber-950/35 border border-amber-600/70 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 block">
              Projeto em Andamento ({pending.actionsDone}/{pending.actionsTotal} ações concluídas)
            </span>
            <p className="text-xs font-bold text-white">
              {pending.itemName}
              {pending.isImprovised ? ' (Improvisado)' : ''} •{' '}
              {SAH_CRAFT_PROFESSION_META[pending.profession].label} • DT {pending.dt}
            </p>
          </div>
          <button
            type="button"
            onClick={onAbandonProject}
            className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-red-950 text-zinc-400 hover:text-red-300 border border-zinc-700 text-[11px] font-bold cursor-pointer"
          >
            Abandonar Projeto
          </button>
        </div>
      )}

      {/* Especialidades em Profissão do agente */}
      <div className="p-2.5 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-zinc-300">
            Especialidades de Profissão treinadas ({isTrainedInProfissao ? 'Treinado em Profissão' : 'Não treinado em Profissão'}):
          </span>
          <div className="flex flex-wrap gap-1.5">
            {PROFESSIONS.map((prof) => {
              const active = effectiveSpecialties.has(prof);
              return (
                <button
                  key={prof}
                  type="button"
                  onClick={() => onToggleSpecialty(prof)}
                  title={SAH_CRAFT_PROFESSION_META[prof].scopeSummary}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold border cursor-pointer ${
                    active
                      ? 'bg-emerald-950/80 text-emerald-200 border-emerald-600'
                      : 'bg-zinc-950 text-zinc-400 border-zinc-700 hover:border-zinc-500'
                  }`}
                >
                  {active ? '✓ ' : ''}
                  {SAH_CRAFT_PROFESSION_META[prof].label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Catálogo de itens fabricáveis (oculto quando há projeto em andamento travado) */}
      {!pending && (
        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar arma, munição, explosivo, medicamento..."
              className="sm:col-span-6 bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
            />
            <select
              value={profFilter}
              onChange={(e) => setProfFilter(e.target.value as 'ALL' | SahCraftProfession)}
              className="sm:col-span-3 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-white"
            >
              <option value="ALL">Todas Profissões</option>
              {PROFESSIONS.map((p) => (
                <option key={p} value={p}>
                  {SAH_CRAFT_PROFESSION_META[p].label}
                </option>
              ))}
            </select>
            <select
              value={catFilter === 'ALL' ? 'ALL' : String(catFilter)}
              onChange={(e) =>
                setCatFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
              }
              className="sm:col-span-3 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-xs text-white"
            >
              <option value="ALL">Cat. 0–IV</option>
              {[0, 1, 2, 3, 4].map((c) => (
                <option key={c} value={c}>
                  Cat. {c === 0 ? '0' : ['I', 'II', 'III', 'IV'][c - 1]} (DT {15 + c * 5})
                </option>
              ))}
            </select>
          </div>

          <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
            {craftableCatalog.length === 0 ? (
              <p className="text-xs text-zinc-500 p-2 text-center">
                Nenhum item fabricável encontrado com esses filtros.
              </p>
            ) : (
              craftableCatalog.map(({ entry, classification, sourceId }) => {
                const selected = activeEntry?.id === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onSelectEntry(entry.id, classification.allowedProfessions[0])}
                    className={`w-full text-left px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 transition cursor-pointer ${
                      selected
                        ? 'bg-amber-950/50 border-amber-500 text-white'
                        : 'bg-zinc-900/70 border-zinc-800 hover:border-zinc-700 text-zinc-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold truncate">{entry.name}</span>
                        <SourceTagBadge sourceId={sourceId} />
                        {classification.isParanormal && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-purple-950 text-purple-200 border border-purple-700">
                            Paranormal
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-zinc-400">
                        {classification.allowedProfessions
                          .map((p) => SAH_CRAFT_PROFESSION_META[p].label)
                          .join(' / ')}{' '}
                        • {classification.actionsRequired} ação(ões) → {classification.outputQuantity}x
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-bold text-amber-300">
                      Cat. {classification.baseCategory} (DT {classification.baseDt})
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Configuração da Fabricação selecionada */}
      {activeEntry && activeClassification && check && (
        <div className="p-3 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-extrabold text-white block">
                {pending ? pending.itemName : activeEntry.name}
              </span>
              <span className="text-[11px] text-zinc-400">
                Produz {pending ? pending.outputQuantity : activeClassification.outputQuantity} unidade(s) •{' '}
                {willCompleteNow
                  ? 'Conclui e rola o teste neste interlúdio'
                  : `Progresso parcial (${actionsAlreadyDone + clampedSpendNow}/${actionsNeededTotal} ações)`}
              </span>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border ${
                hasSpecForTarget && isTrainedInProfissao
                  ? 'bg-amber-950/70 border-amber-600 text-amber-200'
                  : 'bg-red-950/70 border-red-700 text-red-200'
              }`}
            >
              {formatOrdemDiceLabel(profDice)} {totalRollMod >= 0 ? `+${totalRollMod}` : totalRollMod} vs DT {check.finalDt}
            </span>
          </div>

          {!isTrainedInProfissao || !hasSpecForTarget ? (
            <p className="text-[11px] text-amber-300 bg-amber-950/40 border border-amber-800/60 px-2.5 py-1.5 rounded-lg">
              <Icon name="warning" /> Não dá para fabricar: é preciso ser treinado em Profissão ({SAH_CRAFT_PROFESSION_META[effectiveProfession].label}). Se você tem essa especialidade, marque o chip acima; o interlúdio não fabrica sem ela.
            </p>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {!pending && activeClassification.allowedProfessions.length > 1 && (
              <label className="flex flex-col gap-1">
                <span className="text-[10px] uppercase font-bold text-zinc-400">Profissão usada</span>
                <select
                  value={effectiveProfession}
                  onChange={(e) => onSelectProfession(e.target.value as SahCraftProfession)}
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  {activeClassification.allowedProfessions.map((p) => (
                    <option key={p} value={p}>
                      {SAH_CRAFT_PROFESSION_META[p].label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase font-bold text-zinc-400">
                Ações gastas neste Interlúdio
              </span>
              <select
                value={clampedSpendNow}
                onChange={(e) => onChangeActionsToSpend(Number(e.target.value))}
                className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
              >
                {Array.from({ length: maxSpendNow }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n} ação(ões) de Manutenção
                    {actionsAlreadyDone + n >= actionsNeededTotal ? ' (Conclui agora)' : ' (Continua depois)'}
                  </option>
                ))}
              </select>
            </label>

            {!pending && activeEntry.metadata?.requiresElementChoice && (
              <label className="flex flex-col gap-1">
                <span className="text-[10px] uppercase font-bold text-zinc-400">Elemento</span>
                <select
                  value={chosenElement}
                  onChange={(e) => onChangeElement(e.target.value as OrdemElement)}
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  {ELEMENTS_FOUR.map((el) => (
                    <option key={el} value={el}>
                      {el}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {!pending && activeClassification.canBeImprovised && (
              <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={effectiveImprovised}
                  onChange={(e) => onToggleImprovised(e.target.checked)}
                />
                <span>
                  Item Improvisado (-{caps.improvisedDtDiscount} DT, quebra após 1 cena)
                </span>
              </label>
            )}

            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={hasKitOrWorkshop}
                disabled={ownedKit}
                onChange={(e) => onToggleWorkshopOverride(e.target.checked)}
              />
              <span>
                {ownedKit
                  ? '✓ Kit da Profissão detectado na mochila'
                  : hasWorkshopOverride
                  ? '✓ Kit emprestado / oficina local (sem penalidade)'
                  : 'Sem Kit (-5 no teste) — marcar se tiver acesso a oficina'}
              </span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
