import { useEffect, useMemo, useState } from 'react';
import {
  CampaignThreat,
  CharacterAbility,
  PreparedAttack,
  ThreatActionType,
  ThreatSkill,
  ThreatSpecialAbility,
  VitalBar,
  formatOrdemDiceLabel,
  generateEspectroInesquecido,
  getEspectroScalingTier,
} from '@totalrpg/shared';
import { ImageUploadField } from '../ImageUploadField';
import { Dialog } from '../ui/Dialog';
import { ElementBadge, elementChoiceClasses } from '../ui/ElementBadge';
import { Icon } from '../ui/Icon';

export interface EspectroSourceCharacter {
  id: string;
  name: string;
  portraitUrl?: string;
  vitals?: VitalBar[];
  sheetData?: Record<string, any>;
  attacks?: PreparedAttack[];
  abilities?: CharacterAbility[];
}

interface SahEspectroGeneratorDialogProps {
  open: boolean;
  characters?: EspectroSourceCharacter[];
  onClose: () => void;
  onCreateThreat: (threat: CampaignThreat, mode: 'save' | 'combat') => void;
}

const SPECTRAL_ELEMENTS = ['Energia', 'Morte', 'Sangue', 'Conhecimento', 'Medo'] as const;
const SIZES = ['Minúsculo', 'Pequeno', 'Médio', 'Grande', 'Enorme'];

const SKILL_DEFAULT_ATTR: Record<string, 'agi' | 'for' | 'int' | 'pre' | 'vig'> = {
  acrobacia: 'agi',
  adestramento: 'pre',
  artes: 'pre',
  atletismo: 'for',
  atualidades: 'int',
  ciencias: 'int',
  crime: 'agi',
  diplomacia: 'pre',
  enganacao: 'pre',
  fortitude: 'vig',
  furtividade: 'agi',
  iniciativa: 'agi',
  intimidacao: 'pre',
  intuicao: 'pre',
  investigacao: 'int',
  luta: 'for',
  medicina: 'int',
  ocultismo: 'int',
  percepcao: 'pre',
  pilotagem: 'agi',
  pontaria: 'agi',
  profissao: 'int',
  reflexos: 'agi',
  religiao: 'pre',
  sobrevivencia: 'int',
  tatica: 'int',
  tecnologia: 'int',
  vontade: 'pre',
};

function normalizeKey(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

function mapActionType(raw?: string): ThreatActionType {
  if (!raw) return 'Livre';
  const low = raw.toLowerCase();
  if (low.includes('completa')) return 'Completa';
  if (low.includes('padr')) return 'Padrão';
  if (low.includes('movimento')) return 'Movimento';
  if (low.includes('rea')) return 'Reação';
  if (low.includes('passiv')) return 'Passiva';
  return 'Livre';
}

export function SahEspectroGeneratorDialog({
  open,
  characters = [],
  onClose,
  onCreateThreat,
}: SahEspectroGeneratorDialogProps) {
  const [sourceCharId, setSourceCharId] = useState<string>('MANUAL');
  const [name, setName] = useState('Espectro Inesquecido');
  const [imageUrl, setImageUrl] = useState('');
  const [nex, setNex] = useState(55);
  const [size, setSize] = useState('Médio');
  const [displacement, setDisplacement] = useState('9m / 6q');
  const [element, setElement] = useState<string>('Energia');
  const [secondaryElements, setSecondaryElements] = useState<string[]>([
    'Conhecimento',
    'Morte',
    'Medo',
  ]);
  const [baseHpMax, setBaseHpMax] = useState(68);
  const [basePeMax, setBasePeMax] = useState(66);
  const [baseDefense, setBaseDefense] = useState(12);
  const [attrs, setAttrs] = useState({ agi: 2, for: 1, int: 3, pre: 3, vig: 2 });
  const [initBonus, setInitBonus] = useState(0);
  const [percBonus, setPercBonus] = useState(10);
  const [fortBonus, setFortBonus] = useState(0);
  const [refBonus, setRefBonus] = useState(10);
  const [willBonus, setWillBonus] = useState(10);
  const [stealthBonus, setStealthBonus] = useState(5);
  const [extraSkills, setExtraSkills] = useState<ThreatSkill[]>([]);
  const [attacks, setAttacks] = useState<PreparedAttack[]>([
    {
      id: 'esp-base-atk-1',
      name: 'Faca',
      diceCount: 1,
      attackBonus: 5,
      damageFormula: '1d4+1',
      critRange: '19/x2',
      damageType: 'Corte',
      isMelee: true,
      range: 'Corpo a corpo',
    },
  ]);
  const [abilities, setAbilities] = useState<ThreatSpecialAbility[]>([]);
  const [distributeDamage, setDistributeDamage] = useState(false);
  const [enigmaOfFear, setEnigmaOfFear] = useState(
    'Revelar ou confrontar a memória anacrônica da morte do Marcado na região de Membrana fragilizada.'
  );

  function applyCharacterSnapshot(char: EspectroSourceCharacter) {
    const sd = (char.sheetData || {}) as Record<string, any>;
    const rawAttrs = sd.attributes || {};
    const agi = Number(rawAttrs.agi ?? 1);
    const forAttr = Number(rawAttrs.for ?? 1);
    const intAttr = Number(rawAttrs.int ?? 1);
    const pre = Number(rawAttrs.pre ?? 1);
    const vig = Number(rawAttrs.vig ?? 1);
    const charAttrs = { agi, for: forAttr, int: intAttr, pre, vig };

    const charNex = Number(sd.nex ?? 5);
    const pvVital = (char.vitals || []).find((v) => v.id === 'pv');
    const peVital = (char.vitals || []).find((v) => v.id === 'pe');
    const armorBonus = Number(sd.armorBonus ?? 0);
    const calcDef = Number(sd.defense ?? 10 + agi + armorBonus);

    setName(`Espectro de ${char.name}`);
    setImageUrl(char.portraitUrl || '');
    setNex(Math.max(0, Math.min(99, charNex)));
    setAttrs(charAttrs);
    setBaseHpMax(Math.max(1, pvVital?.max ?? 20));
    setBasePeMax(Math.max(0, peVital?.max ?? 2));
    setBaseDefense(Math.max(10, calcDef));
    setDisplacement(typeof sd.displacement === 'string' && sd.displacement.trim() ? sd.displacement : '9m / 6q');

    // Perícias treinadas na ficha de Ordem
    const rawSkills = sd.skills || sd.ordemSkills || {};
    let nextInit = 0;
    let nextPerc = 0;
    let nextFort = 0;
    let nextRef = 0;
    let nextWill = 0;
    let nextStealth = 0;
    const extractedExtras: ThreatSkill[] = [];

    if (rawSkills && typeof rawSkills === 'object') {
      for (const [k, v] of Object.entries(rawSkills)) {
        const norm = normalizeKey(k);
        const bonus =
          typeof v === 'number'
            ? v
            : v && typeof v === 'object'
            ? Number((v as any).trainingBonus ?? (v as any).bonus ?? 0) + Number((v as any).otherBonus ?? 0)
            : 0;
        if (norm === 'iniciativa') nextInit = bonus;
        else if (norm === 'percepcao') nextPerc = bonus;
        else if (norm === 'fortitude') nextFort = bonus;
        else if (norm === 'reflexos') nextRef = bonus;
        else if (norm === 'vontade') nextWill = bonus;
        else if (norm === 'furtividade') nextStealth = bonus;
        else if (bonus > 0) {
          const attrKey = SKILL_DEFAULT_ATTR[norm] || 'int';
          extractedExtras.push({
            id: `esp-ch-sk-${norm}`,
            name: k.charAt(0).toUpperCase() + k.slice(1),
            diceCount: charAttrs[attrKey],
            bonus,
          });
        }
      }
    }

    setInitBonus(nextInit);
    setPercBonus(nextPerc);
    setFortBonus(nextFort);
    setRefBonus(nextRef);
    setWillBonus(nextWill);
    setStealthBonus(nextStealth);
    setExtraSkills(extractedExtras);

    if (char.attacks && char.attacks.length > 0) {
      setAttacks(char.attacks.map((a) => ({ ...a })));
    }
    if (char.abilities && char.abilities.length > 0) {
      setAbilities(
        char.abilities.slice(0, 12).map((ab, idx) => ({
          id: `esp-ch-ab-${idx + 1}`,
          name: ab.name,
          actionType: mapActionType((ab as any).execution || (ab as any).actionType),
          description: ab.description || 'Eco espectral de habilidade original do Marcado.',
        }))
      );
    } else {
      setAbilities([]);
    }
  }

  useEffect(() => {
    if (!open) return;
    if (characters.length > 0 && sourceCharId === 'MANUAL') {
      // Mantém manual por padrão, mas pronto para seleção em 1 clique
    }
  }, [open, characters.length, sourceCharId]);

  const preview = useMemo(
    () =>
      generateEspectroInesquecido({
        name,
        nex,
        size,
        displacement,
        imageUrl,
        element,
        secondaryElements,
        baseHpMax,
        basePeMax,
        baseDefense,
        attributes: attrs,
        initiativeDice: attrs.agi,
        initiativeBonus: initBonus,
        perceptionDice: attrs.pre,
        perceptionBonus: percBonus,
        fortitudeDice: attrs.vig,
        fortitudeBonus: fortBonus,
        reflexesDice: attrs.agi,
        reflexesBonus: refBonus,
        willDice: attrs.pre,
        willBonus: willBonus,
        stealthBonus,
        extraSkills,
        attacks,
        abilities,
        enigmaOfFear,
        distributeDamageBonusAcrossAttacks: distributeDamage,
      }),
    [
      name,
      nex,
      size,
      displacement,
      imageUrl,
      element,
      secondaryElements,
      baseHpMax,
      basePeMax,
      baseDefense,
      attrs,
      initBonus,
      percBonus,
      fortBonus,
      refBonus,
      willBonus,
      stealthBonus,
      extraSkills,
      attacks,
      abilities,
      enigmaOfFear,
      distributeDamage,
    ]
  );

  const tier = getEspectroScalingTier(preview.vd || 20);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="xl"
      title="Gerador de Espectro Inesquecido (SaH, p. 131–133)"
      description="Converte a ficha de um Marcado (da mesa ou personalizada) em uma manifestação anacrônica escalonada pela Tabela 3.1 (VD = 4 × NEX)."
      footer={
        <>
          <button type="button" onClick={onClose} className="trpg-btn-quiet">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              onCreateThreat(preview, 'save');
              onClose();
            }}
            className="trpg-btn-secondary"
          >
            <Icon name="save" size={15} /> Salvar na Mesa
          </button>
          <button
            type="button"
            onClick={() => {
              onCreateThreat(preview, 'combat');
              onClose();
            }}
            className="trpg-btn-primary"
          >
            <Icon name="swords" size={15} /> Enviar Direto ao Combate
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {/* Origem: Personagem da Mesa ou Manual */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5 flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <label className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
                Basear em Marcado da Mesa
              </label>
              <select
                value={sourceCharId}
                onChange={(e) => {
                  const val = e.target.value;
                  setSourceCharId(val);
                  const found = characters.find((c) => c.id === val);
                  if (found) applyCharacterSnapshot(found);
                }}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white"
              >
                <option value="MANUAL">Configuração Manual</option>
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (NEX {(c.sheetData as any)?.nex ?? 5}%)
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-5">
              <label className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
                Nome do Espectro
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] uppercase text-amber-400 font-bold mb-1">
                NEX do Marcado (%)
              </label>
              <input
                type="number"
                min={0}
                max={99}
                value={nex}
                onChange={(e) => setNex(Math.max(0, Math.min(99, Number(e.target.value))))}
                className="w-full bg-zinc-900 border border-amber-700/70 rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-amber-300 text-center"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
            <div className="sm:col-span-5">
              <ImageUploadField
                label="Retrato / Token Espectral"
                value={imageUrl}
                onChange={setImageUrl}
                compact
              />
            </div>
            <div className="sm:col-span-7 flex flex-col gap-2">
              <div>
                <span className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
                  Elemento Principal (padrão: Energia)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {SPECTRAL_ELEMENTS.map((el) => (
                    <button
                      key={el}
                      type="button"
                      onClick={() => setElement(el)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${elementChoiceClasses(
                        el,
                        element === el
                      )}`}
                    >
                      {el}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
                  Elementos Secundários
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {SPECTRAL_ELEMENTS.filter((el) => el !== element).map((el) => {
                    const active = secondaryElements.includes(el);
                    return (
                      <button
                        key={el}
                        type="button"
                        onClick={() =>
                          setSecondaryElements((prev) =>
                            active ? prev.filter((x) => x !== el) : [...prev, el]
                          )
                        }
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold cursor-pointer ${elementChoiceClasses(
                          el,
                          active
                        )}`}
                      >
                        {active ? '' : '+ '}
                        {el}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Estatísticas originais do Marcado */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div>
            <label className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
              PV do Marcado
            </label>
            <input
              type="number"
              min={1}
              value={baseHpMax}
              onChange={(e) => setBaseHpMax(Math.max(1, Number(e.target.value)))}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
              PE do Marcado
            </label>
            <input
              type="number"
              min={0}
              value={basePeMax}
              onChange={(e) => setBasePeMax(Math.max(0, Number(e.target.value)))}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
              Defesa do Marcado
            </label>
            <input
              type="number"
              min={1}
              value={baseDefense}
              onChange={(e) => setBaseDefense(Math.max(1, Number(e.target.value)))}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
              Tamanho
            </label>
            <select
              value={size}
              onChange={(e) => setSize(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
            >
              {SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
              Deslocamento
            </label>
            <input
              type="text"
              value={displacement}
              onChange={(e) => setDisplacement(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {(['agi', 'for', 'int', 'pre', 'vig'] as const).map((k) => (
            <div key={k} className="bg-zinc-900 border border-zinc-800 rounded-lg p-2 text-center">
              <span className="block text-[10px] font-bold uppercase text-zinc-400">
                {k.toUpperCase()}
              </span>
              <input
                type="number"
                min={-2}
                max={10}
                value={attrs[k]}
                onChange={(e) => setAttrs({ ...attrs, [k]: Number(e.target.value) })}
                className="w-14 bg-zinc-950 border border-zinc-700 rounded px-1.5 py-0.5 mt-1 text-center font-mono text-xs text-white"
              />
            </div>
          ))}
        </div>

        {/* Ataques base do Marcado */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-zinc-200">
              Ataques Favoritos do Marcado (recebem +1d20+5, +{tier.extraAttackDamage} de dano e tipo Energia)
            </span>
            <button
              type="button"
              onClick={() =>
                setAttacks((prev) => [
                  ...prev,
                  {
                    id: `esp-atk-${Date.now()}`,
                    name: 'Arma',
                    diceCount: Math.max(attrs.for, attrs.agi),
                    attackBonus: 5,
                    damageFormula: '1d8+2',
                    critRange: '20/x2',
                    damageType: 'Corte',
                    isMelee: true,
                    range: 'Corpo a corpo',
                  },
                ])
              }
              className="trpg-btn-quiet trpg-btn-sm"
            >
              <Icon name="plus" size={13} /> Ataque
            </button>
          </div>

          {attacks.map((atk, idx) => (
            <div key={atk.id} className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-4">
                <label className="block text-[10px] text-zinc-400">Arma original</label>
                <input
                  type="text"
                  value={atk.name}
                  onChange={(e) =>
                    setAttacks((l) => l.map((x, j) => (j === idx ? { ...x, name: e.target.value } : x)))
                  }
                  className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] text-zinc-400">Dados (d20)</label>
                <input
                  type="number"
                  value={atk.diceCount}
                  onChange={(e) =>
                    setAttacks((l) =>
                      l.map((x, j) => (j === idx ? { ...x, diceCount: Number(e.target.value) } : x))
                    )
                  }
                  className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs font-mono text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] text-zinc-400">Bônus (+)</label>
                <input
                  type="number"
                  value={atk.attackBonus}
                  onChange={(e) =>
                    setAttacks((l) =>
                      l.map((x, j) => (j === idx ? { ...x, attackBonus: Number(e.target.value) } : x))
                    )
                  }
                  className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs font-mono text-white"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[10px] text-zinc-400">Dano base</label>
                <input
                  type="text"
                  value={atk.damageFormula}
                  onChange={(e) =>
                    setAttacks((l) =>
                      l.map((x, j) => (j === idx ? { ...x, damageFormula: e.target.value } : x))
                    )
                  }
                  className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs font-mono text-white"
                />
              </div>
              <div className="sm:col-span-1 flex justify-end">
                {attacks.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setAttacks((l) => l.filter((_, j) => j !== idx))}
                    className="trpg-icon-btn"
                    title="Remover ataque"
                  >
                    <Icon name="trash" size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}

          {attacks.length > 1 && (
            <label className="flex items-center gap-2 text-xs text-zinc-300 pt-1">
              <input
                type="checkbox"
                checked={distributeDamage}
                onChange={(e) => setDistributeDamage(e.target.checked)}
                className="accent-amber-500"
              />
              Distribuir o bônus de dano (+{tier.extraAttackDamage}) entre os {attacks.length} ataques
            </label>
          )}
        </div>

        <div>
          <label className="block text-[10px] uppercase text-cyan-300 font-bold mb-1">
            Enigma de Medo Específico desta Manifestação
          </label>
          <textarea
            rows={2}
            value={enigmaOfFear}
            onChange={(e) => setEnigmaOfFear(e.target.value)}
            className="w-full bg-zinc-900 border border-cyan-900/60 rounded-lg px-3 py-2 text-xs text-white"
          />
        </div>

        {/* PRÉ-VISUALIZAÇÃO DA FICHA GERADA (TABELA 3.1) */}
        <div className="rounded-2xl border border-purple-700/60 bg-purple-950/20 p-4 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md bg-red-950 text-red-200 border border-red-700 font-mono text-xs font-extrabold">
                VD {preview.vd}
              </span>
              <span className="text-xs font-mono text-purple-300">
                ({tier.label} • PV ×{tier.hpMultiplier} • DEF/RD +{tier.defResBonus} • Dano +{tier.extraAttackDamage})
              </span>
              <ElementBadge element={preview.element || 'Energia'} />
            </div>
            <span className="text-xs font-mono text-amber-300">
              DT de Habilidades: <strong>{tier.abilityDt}</strong>
            </span>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono text-zinc-200">
            <span className="text-red-300 font-bold">
              PV: {preview.hpMax} (Mach. {Math.floor(preview.hpMax / 2)})
            </span>
            {preview.peMax !== undefined && (
              <span className="text-amber-300 font-bold">PE: {preview.peMax}</span>
            )}
            <span className="text-sky-300 font-bold">DEF: {preview.defense}</span>
            <span>
              INI: {formatOrdemDiceLabel(preview.initiativeDice)}
              {preview.initiativeBonus >= 0 ? `+${preview.initiativeBonus}` : preview.initiativeBonus}
            </span>
            {preview.disturbingPresence && (
              <span className="text-purple-200">
                Presença Perturbadora: {preview.disturbingPresence.mentalDamage} mental (DT{' '}
                {preview.disturbingPresence.dt} • NEX {preview.disturbingPresence.immuneNex}%+ imune)
              </span>
            )}
          </div>

          <p className="text-[11px] text-zinc-300">
            <strong>RD:</strong> {preview.resistances} • <strong>Vulnerável:</strong>{' '}
            {preview.vulnerabilities}
          </p>

          <div className="flex flex-wrap gap-1.5">
            {preview.attacks.map((a) => (
              <span
                key={a.id}
                className="px-2.5 py-1 rounded-lg bg-zinc-950/80 border border-zinc-800 text-[11px] font-mono text-zinc-200"
              >
                {a.name}: {formatOrdemDiceLabel(a.diceCount)}+{a.attackBonus} | {a.damageFormula}{' '}
                {a.damageType}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
