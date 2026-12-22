export * from './ruleEngine';
export * from './defaults';
export * from './wizardData';
export * from './ordemEquipmentData';
export * from './ordemRituals';
export * from './ordemCompendiumData';
export * from './dyingRules';
export * from './characterBuilder';
export * from './ordemBestiaryData';
export * from './contentPack';
export * from './contentSources';
export * from './sahRules';
export * from './nexProgression';
export * from './sahParanormalData';
export * from './sahRitualsData';
export * from './sahEquipmentData';
export * from './sahSurvivor';
export * from './sahBestiaryData';
export * from './sahSceneTables';
export * from './sahFieldCrafting';
export * from './seriesRules';
export * from './sahSeriesRulesMechanics';
export * from './sahSeriesRulesE2';
export * from './sahSeriesRulesE3';
export * from './sahPatentEvolution';
export * from './progressionGrants';
export * from './freeEdit';
export * from './assistantSteps';
// Sistemas de RPG suportados
export type SystemId = 'tormenta20' | 'ordem-paranormal' | 'duna';

// Estados dos jogadores
export type PortraitState = 'normal' | 'ferido' | 'morrendo' | 'enlouquecendo';

// Molde de barras vitais
export interface VitalBar {
    id: string;
    label: string; 
    current: number;
    max: number;
    color: string;
}

// Rolagens prontas para ataques
export interface PreparedAttack {
  id: string;
  name: string;
  attackBonus: number;
  diceCount: number;
  damageFormula: string; // Ex: "1d10+4" ou "2d6"
  critRange: string;     // Ex: "19/x2"
  damageType: string;    // Ex: "Corte", "Balístico", "Sangue"
  isMelee?: boolean;
  isFirearm?: boolean;
  isDisparo?: boolean;
  isWorkTool?: boolean;  // Operário — Ferramenta de Trabalho (+1 ataque, +1 dano, +1 margem de ameaça)
  isAniquiladorFavorite?: boolean; // Aniquilador — A Favorita
  isUnarmed?: boolean;             // Artista Marcial — Ataque Desarmado
  linkedItemId?: string;           // ID do item correspondente no inventário (sincroniza modificações e maldições)
  multiAttack?: string;            // Ex: "x2", "x3" (Bestiário)
  range?: string;                  // Ex: "Corpo a corpo", "Curto", "Médio", "Extremo"
  extraDamage?: Array<{ count: number; sides: number; label: string; formula: string }>;
}

export type OrdemElement = 'Sangue' | 'Morte' | 'Conhecimento' | 'Energia' | 'Medo';

export type OrdemItemKind =
  | 'weapon_melee'
  | 'weapon_ranged'
  | 'weapon_firearm'
  | 'ammo'
  | 'protection_light'
  | 'protection_heavy'
  | 'shield'
  | 'accessory'
  | 'explosive'
  | 'operational'
  | 'paranormal'
  | 'cursed_special';

export interface OrdemAppliedAccessoryChoice {
  accessoryType?: 'utensilio' | 'vestimenta';
  primarySkill?: string;
  secondarySkill?: string;
  instrumentalSkill?: string;
  aprimoradoPrimary?: boolean;
  aprimoradoSecondary?: boolean;
}

export interface OrdemAppliedCurse {
  curseId: string;
  chosenElement?: OrdemElement;
  chosenRitualName?: string;
}

// Molde de itens
export interface RPGItem {
  id: string;
  name: string;
  slots: number;
  quantity: number;
  category?: number;
  baseCategory?: number;
  baseSlots?: number;
  price?: number;
  imageUrl?: string;
  description?: string;
  isEquipped?: boolean;
  isFavoriteTool?: boolean;        // Engenheiro — Ferramenta Favorita (-1 Categoria, exceto armas)
  isUtilityBackpackItem?: boolean; // Especialista — Mochila de Utilidades (-I Categoria e -1 Espaço)
  isParanormalTool?: boolean;      // Ocultista — Ferramentas Paranormais (-I Categoria em item paranormal)
  ignorePatentLimit?: boolean;     // Criminoso — O Crime Compensa (isento do limite de patente)
  isAniquiladorFavorite?: boolean; // Aniquilador — A Favorita (-I / -II / -III Categoria)
  isParanormal?: boolean;          // Separa equipamentos paranormais/amaldiçoados dos normais
  isCursedSpecial?: boolean;       // Item amaldiçoado especial (Cap. 6) — conta como 1 maldição p/ Preço da Maldição
  itemKind?: OrdemItemKind;
  element?: OrdemElement;
  modifications?: string[];        // IDs de modificações (Cap. 3)
  curses?: OrdemAppliedCurse[];    // Maldições aplicadas (Cap. 6)
  accessoryConfig?: OrdemAppliedAccessoryChoice;
  storedRitualName?: string;       // Selo Paranormal ou arma Ritualística
  storedRitualCircle?: number;     // Círculo do ritual no selo (1 a 4)
  storedRitualCost?: number;       // PE do ritual armazenado
  storedRitualElement?: string;
  storedRitualDescription?: string;
  storedBloodPv?: number;          // Frasco de Vitalidade (até 20 PV)
  storedPe?: number;               // Coletora (até 20 PE)
  dailyUses?: number;              // Contador diário para DT crescente (Crânio Espiral, Coração Pulsante, etc.)
  remainingCharges?: number;       // Cargas restantes (Spray de Pimenta, Taser, Pistola de Dardos/Sinalizadora)
  sourceId?: string;               // Livro/suplemento de origem do item
  isParanormalInvention?: boolean; // Inventor Paranormal — Invento Paranormal (Cat. 0, 1 espaço)
  jammed?: boolean;                // Invento Paranormal enguiçado até manutenção no interlúdio
  isImprovised?: boolean;          // Fabricação em Campo (SaH, p. 94) — dura apenas 1 cena
  currentAmmo?: number;            // Contagem de Munição (OPRPG p. 174): balas na arma ou no pacote aberto (1..20)
  fastLoaderCharges?: number;      // Carregador Rápido em bestas/balestras (até 5 recargas livres)
  batteryDie?: 12 | 10 | 8 | 6 | 4 | 0; // Duração de Baterias (SaH p. 39): d12..d4 ou 0 (esgotada)
  batteryPotenteHalfStep?: boolean;     // Bateria Potente (SaH p. 39): desce o dado a cada 2 cenas de uso
  modifiers?: RuleModifier[];
}

// Perfis de usuários
export type UserRole = 'dm' | 'player' | 'spectator';

// Payload de Força Opressora (Guerreiro 65%) vinculado a uma rolagem de dano corpo a corpo
export interface ForcaOpressoraRollPayload {
  lutaDiceCount: number;
  lutaBonus: number;
  weaponName: string;
}

// Payload de sequência de disparos da habilidade Segurar o Gatilho
export interface SegurarGatilhoPayload {
  enabled: boolean;
  batchId: string;
  shotIndex: number;
  nextExtraShotStep: number; // 1 => 2 PE, 2 => 4 PE, 3 => 6 PE...
  weaponName: string;
  baseAttackDice: number;
  baseAttackBonus: number;
  baseDamageModifier: number;
  critThreatMin: number;
  critMultiplier: number;
  normalDiceCount: number;
  critDiceCount: number;
  dieSides: number;
  hasAtaqueEspecial: boolean;
  maxAeTotalBonus: number;
  /** Evolução por Patentes: cada +5 custa 1 PD (sem o 1 a mais da regra por NEX). */
  aePatentCost?: boolean;
  /** A ficha usa Pontos de Determinação: a janela fala em PD. */
  usesPd?: boolean;
  aeMult: number;
  peTurnLimit: number;
  maximizeCritDamage?: boolean;
  linkedItemId?: string;
  ammoCountingActive?: boolean;
  remainingAmmoAfterShot?: number;
  tecnicaSecretaCost?: number;
  tecnicaSecretaAttackSuffix?: string;
  tecnicaSecretaDamageSuffix?: string;
}

// Payload de efeito vinculado à rolagem de O Custo do Paranormal (Ocultismo) de um Ritual
export interface RitualEffectRollPayload {
  ritualId: string;
  ritualName: string;
  formLabel: string;
  peSpent: number;
  pvSpent?: number;
  custoParanormalDt: number;
  effectType?: 'damage' | 'healing' | 'temp_hp' | 'utility';
  effectFormula?: string;
  effectLabel?: string;
  maximizeEffect?: boolean;
  appliedSceneSummary?: string;
  determinationPoints?: boolean;
}

// Payload de dano vinculado a uma rolagem de acerto de arma (para botão direto de Dano / Dano Crítico no modal)
export interface AttackDamageRollPayload {
  weaponName: string;
  critThreatMin: number;
  critMultiplier: number;
  normalDiceCount: number;
  critDiceCount: number;
  dieSides: number;
  damageModifier: number;
  maximizeCritDamage?: boolean;
  damageLabelSuffix?: string;
  explodingDieSide?: number;           // Motosserra: sempre que cair 6 no d6, rola +1d6 extra
  extraDiceNormal?: { count: number; sides: number; label: string }[]; // Lancinante, Erosiva, Explosiva, Antielemento
  extraDiceCrit?: { count: number; sides: number; label: string }[];   // Lancinante multiplica no crítico!
  sanguinariaCritTempHp?: boolean;     // Sanguinária: crítico dá 2d10 PV temporários
  ritualisticaStoredName?: string;     // Ritualística: lembrar/descarregar ritual no acerto
  forcaOpressoraPayload?: ForcaOpressoraRollPayload;
  segurarGatilhoPayload?: SegurarGatilhoPayload;
}

export interface CursePricePrompt {
  element: OrdemElement;
  attributeLabel: string;
  curseCount: number;
  sanLossOnFail: number; // 2 * curseCount
}

export interface MapaCelesteRollOption {
  rolls: number[];
  formula: string;
  modifier: number;
  total: number;
}

export interface MapaCelestePayload {
  canReroll: boolean;
  diceCount: number;
  sides: number;
  modifier: number;
  firstRoll?: MapaCelesteRollOption;
  secondRoll?: MapaCelesteRollOption;
  chosenIndex?: 1 | 2;
}

// Rolagem de dados
export interface DiceRollResult {
  id: string;
  rollerUserId?: string;
  characterId?: string;
  isInitiativeRoll?: boolean;
  characterName: string;
  label: string;
  formula: string;
  rolls: number[];
  explodedRolls?: number[];
  extraDiceResults?: Array<{ label: string; formula: string; rolls: number[]; subtotal: number }>;
  sides?: number;
  modifier: number;
  total: number;
  system: SystemId;
  timestamp: string;
  isSecret?: boolean;
  hasAfortunado?: boolean;
  hasAfortunadoAffinity?: boolean;
  rerolledAfortunado?: boolean;
  mapaCelestePayload?: MapaCelestePayload;
  attackDamagePayload?: AttackDamageRollPayload;
  forcaOpressoraPayload?: ForcaOpressoraRollPayload;
  cursePricePrompt?: CursePricePrompt;
  ritualEffectPayload?: RitualEffectRollPayload;
  batchId?: string;
  batchRole?: 'segurar_gatilho_attack' | 'segurar_gatilho_damage';
  batchShotNumber?: number;
  batchIsCrit?: boolean;
}

export type SessionActivityCategory =
  | 'ability'
  | 'inventory'
  | 'consumable'
  | 'transfer'
  | 'vital'
  | 'condition'
  | 'interlude'
  | 'progression'
  | 'system';

export interface SessionActivityLogEntry {
  id: string;
  campaignId: string;
  timestamp: string;
  createdAt: number;
  category: SessionActivityCategory;
  characterId?: string;
  characterName: string;
  actorLabel?: string;
  summary: string;
  details?: string;
  costText?: string;
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'purple';
}

export interface CharacterLivePatch {
  campaignId: string;
  characterId: string;
  vitals?: VitalBar[];
  tempHp?: number;
  tempHpMax?: number;
  tempPe?: number;
  tempPeMax?: number;
  conditions?: ActiveCondition[];
  sceneEffects?: SceneEffect[];
  pendingInterlude?: {
    id: string;
    comfort: 0.5 | 1 | 2 | 3;
    grantedAt: number;
  } | null;
  inventory?: RPGItem[];
  /** Turnos iniciados morrendo nesta cena (0–3) */
  dyingTurns?: number;
  /** Momento da morte (timestamp) ou null se vivo */
  deathAt?: number | null;
  /** Pontos de Determinação (SaH p. 104) */
  pdCurrent?: number;
  tempPd?: number;
  tempPdMax?: number;
  pdMentalState?: import('./sahSeriesRulesE2').OrdemPdMentalState;
  /** Ferimentos Debilitantes (SaH p. 105) e Lesões Permanentes (OPRPG p. 174) */
  debilitatingInjuries?: import('./sahSeriesRulesE2').OrdemDebilitatingInjury[];
  permanentLesoes?: import('./sahSeriesRulesE2').OrdemPermanentLesao[];
  lesaoCheckPending?: boolean;
  lesaoCheckedInScene?: boolean;
  prestigePoints?: number;
  patchTimestamp: number;
}

export function resolveTempVitalMax(
  prevCurrent: number,
  prevMax: number | undefined,
  nextCurrent: number
): number {
  if (nextCurrent <= 0) return 0;
  const baselineMax = Math.max(Number(prevMax || 0), Number(prevCurrent || 0));
  if (prevCurrent <= 0 || nextCurrent > baselineMax) {
    return nextCurrent;
  }
  return baselineMax;
}

export type PresenceViewId =
  | 'landing'
  | 'auth'
  | 'dashboard'
  | 'sheet'
  | 'dm-screen'
  | 'second-monitor';

export interface PresenceUpdatePayload {
  token?: string | null;
  view: PresenceViewId;
  contextLabel?: string;
  system?: SystemId | null;
  palette?: string;
  artDirection?: string;
  diceMode?: string;
}

export interface PublicPlatformStatus {
  allowRegistration: boolean;
  requireInviteCode: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  announcementBanner: string;
}

// Eventos enviados pelo servidor para o cliente
export interface ServerToClientEvents {
  'vital:updated': (data: VitalBar) => void;
  'dice:rolled': (result: DiceRollResult) => void;
  'character:updated': (payload: { characterId: string }) => void;
  'character:patched': (patch: CharacterLivePatch) => void;
  'characters:batchPatched': (payload: {
    campaignId: string;
    patches: CharacterLivePatch[];
  }) => void;
  'campaign:permissionsUpdated': (permissions: SheetPermissions) => void;
  'campaign:progressionGrantsUpdated': (payload: {
    campaignId: string;
    progressionGrants: import('./progressionGrants').ProgressionGrantsMap;
  }) => void;
  'campaign:freeEditUpdated': (payload: { campaignId: string; freeEditCharacterIds: string[] }) => void;
  'combat:initiativeRequested': (payload: { campaignId: string; characterIds?: string[] }) => void;
  'combat:initiativeSubmitted': (payload: {
    characterId: string;
    characterName: string;
    initiative: number;
  }) => void;
  'postit:received': (payload: { postIt: StickyPostIt; action: 'show' | 'hide' }) => void;
  'postit:dismissed': (payload: { postItId: string; characterId: string }) => void;
  'item:received': (payload: {
    targetCharacterId: string;
    item: RPGItem;
    attack?: PreparedAttack;
  }) => void;
  'scene:ended': (payload: { campaignId: string; timestamp: number }) => void;
  /** Mestre reiniciou o 2º monitor: limpa rolagens, destaques e janelas abertas na TV */
  'monitor:reset': (payload: { campaignId: string }) => void;
  /** Tamanho real da janela da TV (para o espelho do mestre montar o mesmo layout) */
  'monitor:viewport': (payload: { campaignId: string; width: number; height: number }) => void;
  /** Espelho abriu e pede que a TV informe o tamanho */
  'monitor:viewportRequest': (payload: { campaignId: string }) => void;
  'activity:logged': (entry: SessionActivityLogEntry) => void;
  'admin:telemetryUpdated': (payload: { timestamp: number; reason: string }) => void;
  'admin:forceLogout': (payload: { reason: string }) => void;
  'platform:statusUpdated': (status: PublicPlatformStatus) => void;
  'monitor:updated': (payload: {
    director: MonitorDirectorState;
    combatState: {
      combatants: any[];
      currentTurnIndex: number;
      roundNumber: number;
    };
    merchants?: CampaignMerchant[];
    postIts?: StickyPostIt[];
  }) => void;
}

// Eventos que o cliente envia para o servidor
export interface ClientToServerEvents {
  'session:join': (payload: { campaignId: string; role: 'dm' | 'player' | 'monitor' }) => void;
  'vital:change': (payload: { campaignId: string; bar: VitalBar }) => void;
  'dice:roll': (payload: {
    campaignId: string;
    rollerUserId?: string;
    characterId?: string;
    isInitiativeRoll?: boolean;
    characterName: string;
    label: string;
    count: number;
    sides: number;
    modifier: number;
    system: SystemId;
    isSecret?: boolean;
    fixedRolls?: number[];
    explodingDieSide?: number;
    extraDice?: Array<{ count: number; sides: number; label: string }>;
    hasAfortunado?: boolean;
    hasAfortunadoAffinity?: boolean;
    mapaCelestePayload?: MapaCelestePayload;
    attackDamagePayload?: AttackDamageRollPayload;
    forcaOpressoraPayload?: ForcaOpressoraRollPayload;
    cursePricePrompt?: CursePricePrompt;
    ritualEffectPayload?: RitualEffectRollPayload;
    batchId?: string;
    batchRole?: 'segurar_gatilho_attack' | 'segurar_gatilho_damage';
    batchShotNumber?: number;
    batchIsCrit?: boolean;
  }) => void;
  'character:sync': (payload: { campaignId: string; characterId: string }) => void;
  'character:patch': (patch: CharacterLivePatch) => void;
  'characters:batchPatch': (payload: {
    campaignId: string;
    patches: CharacterLivePatch[];
  }) => void;
  'campaign:syncPermissions': (payload: { campaignId: string; permissions: SheetPermissions }) => void;
  /** Sem `characterIds`: todos os jogadores. Com a lista: só esses personagens rolam. */
  'combat:requestInitiative': (payload: { campaignId: string; characterIds?: string[] }) => void;
  'postit:share': (payload: {
    campaignId: string;
    postIt: StickyPostIt;
    action: 'show' | 'hide';
  }) => void;
  'postit:dismiss': (payload: {
    campaignId: string;
    postItId: string;
    characterId: string;
  }) => void;
  'item:giveNotify': (payload: {
    campaignId: string;
    targetCharacterId: string;
    item: RPGItem;
    attack?: PreparedAttack;
  }) => void;
  'dice:rerollOne': (payload: {
    campaignId: string;
    rollResult: DiceRollResult;
    dieIndex?: number;
  }) => void;
  'dice:mapaCelesteReroll': (payload: {
    campaignId: string;
    rollResult: DiceRollResult;
  }) => void;
  'dice:mapaCelesteChoose': (payload: {
    campaignId: string;
    rollResult: DiceRollResult;
    chosenIndex: 1 | 2;
  }) => void;
  'presence:update': (payload: PresenceUpdatePayload) => void;
  'admin:watch': (payload: { token: string; active: boolean }) => void;
  'scene:end': (payload: { campaignId: string }) => void;
  'monitor:viewport': (payload: { campaignId: string; width: number; height: number }) => void;
  'monitor:viewportRequest': (payload: { campaignId: string }) => void;
  'monitor:reset': (payload: { campaignId: string }) => void;
  'activity:log': (
    payload: Omit<SessionActivityLogEntry, 'id' | 'timestamp' | 'createdAt'> & {
      id?: string;
      timestamp?: string;
      createdAt?: number;
    }
  ) => void;
  'activity:clear': (payload: { campaignId: string }) => void;
  'monitor:sync': (payload: {
    campaignId: string;
    director: MonitorDirectorState;
    combatState: {
      combatants: any[];
      currentTurnIndex: number;
      roundNumber: number;
    };
    merchants?: CampaignMerchant[];
    postIts?: StickyPostIt[];
  }) => void;
}

// Travas do mestre
export interface SheetPermissions {
  lockAllSheets: boolean;
  allowEditVitals: boolean;
  allowEditInventory: boolean;
  allowEditAbilities: boolean;
  allowEditAttributes: boolean;
  allowTrade: boolean;
  allowedSources?: string[] | null;
  seriesRules?: import('./seriesRules').OrdemSeriesRules | null;
  /** Liberação de evolução pelo mestre, por personagem */
  progressionGrants?: import('./progressionGrants').ProgressionGrantsMap | null;
  /** Personagens no modo de edição livre */
  freeEditCharacterIds?: string[] | null;
}

// Estrutura específica de ficha: Ordem Paranormal
export interface OrdemAttributes {
  agi: number;
  for: number;
  int: number;
  pre: number;
  vig: number;
}

export interface OrdemSkill {
  id: string;
  name: string;
  attribute: keyof OrdemAttributes;
  trainingDegree: 0 | 5 | 10 | 15;
  otherModifier: number;
}

export interface SceneEffect {
  id: string;
  name: string;
  source?: string;
  description: string;
  sourceAbilityId?: string;
  tempHpGranted?: number;
  tempPeGranted?: number;
  modifiers?: RuleModifier[];
  recurringFormula?: string;
  recurringLabel?: string;
  recurringAction?: string;
  isSustainedRitual?: boolean;
  ritualId?: string;
  /** Cenas de Horror: rodadas restantes (o "Próxima rodada" do Diretor desconta e remove em 0) */
  roundsLeft?: number;
  usesOcultismoManeuver?: boolean;
}

export interface CharacterPersonalProfile {
  age?: string;
  pronouns?: string;
  height?: string;
  weight?: string;
  birthplace?: string;
  occupation?: string;
  appearance?: string;
  personality?: string;
  backstory?: string;
  goals?: string;
  bonds?: string;
  personalNotes?: string;
}

export interface OrdemOriginMeta {
  amigoAnimaisSkillId?: string;
  amigoAnimaisName?: string;
  amigoAnimaisDead?: boolean;
  experimentoSkillId?: string;
  inventorRitualId?: string;
  luckyNumber?: number;
  extraLuckyNumbers?: number[];
  bestFriendName?: string;
  bestFriendDead?: boolean;
  cosplayDescription?: string;
  profetizadoSkillId?: string;
  eatenCreatureParts?: string[];
  /** Flashback (Especialista, SaH): segunda origem cujo poder o personagem recebe */
  flashbackOriginId?: string;
}

export interface OrdemSheetData {
  origin: string;
  characterClass: 'combatente' | 'especialista' | 'ocultista' | 'mundano' | 'sobrevivente';
  nex: number;
  patent: string;
  trail?: string;
  survivorStage?: 1 | 2 | 3 | 4 | 5;
  survivorTrail?: 'durao' | 'esperto' | 'esoterico';
  recruitedFromSurvivorStage?: 1 | 2 | 3 | 4 | 5;
  entendidoSkills?: string[];
  cicatrizadoElement?: OrdemElement;
  cicatrizadoUsedInSession?: boolean;
  permanentPvSacrificed?: number;
  permanentPeSacrificed?: number;
  prestigePoints?: number;
  affinity?: string;
  peritoSkills?: string[];
  proficiencies?: string[];
  transcendedCount?: number;
  workToolWeaponName?: string;
  sangueFerventeAttr?: 'for' | 'agi';
  useSeparateNexAndLevel?: boolean;
  level?: number;                   // Nível de Experiência (1–20) sob NEX & Experiência (SaH p. 98)
  usePatentEvolution?: boolean;     // Evolução por Patentes no Cofre Livre (SaH p. 108)
  eliteTrailPowerNex?: 65 | 99;     // Agente de Elite: escolha entre 3ª (65%) ou 4ª (99%) hab. da trilha
  ocultistaInitialSkillChoice?: 'ocultismo' | 'vontade';
  nexProgElement?: import('./nexProgression').NexProgressionElement; // Elemento de Progressão de NEX (50%+)
  nexProgChoices?: { pen25?: string; attr35?: string; pen35?: string }; // Escolhas gerais (25%/35%)
  nexTranscendedMilestones?: number[]; // Marcos de NEX (25,35,50,60,75,90) nos quais realizou Transcender
  possessionPoints?: number;        // Possuído (SaH): Pontos de Possessão atuais
  monstruosoElement?: string;       // Monstruoso (SaH): elemento escolhido no NEX 10%
  craftSpecialties?: import('./sahFieldCrafting').SahCraftProfession[];
  pendingCraftProject?: import('./sahFieldCrafting').SahPendingCraftProject | null;
  originMeta?: OrdemOriginMeta;
  tempHp?: number;
  tempHpMax?: number;
  tempPe?: number;
  tempPeMax?: number;
  pdCurrent?: number;
  pdMaxOverride?: number | null;
  tempPd?: number;
  tempPdMax?: number;
  pdMentalState?: import('./sahSeriesRulesE2').OrdemPdMentalState;
  debilitatingInjuries?: import('./sahSeriesRulesE2').OrdemDebilitatingInjury[];
  permanentLesoes?: import('./sahSeriesRulesE2').OrdemPermanentLesao[];
  lesaoCheckPending?: boolean;
  lesaoCheckedInScene?: boolean;
  /** Interlúdio (id ou 'manual') em que a ação de Medicina contra ferimentos já foi usada */
  interludeMedicineUsedKey?: string | null;
  ageBracket?: import('./sahSeriesRulesE3').OrdemAgeBracketId;
  ageDisadvantages?: string[];
  ageOriginBenefitFilter?: { keepSkillIds?: string[]; keepOriginPower?: boolean };
  tattooedRitualId?: string;
  /** Aprendizado em Campo: ações de estudo já usadas neste interlúdio */
  fieldStudy?: { key: string; count: number } | null;
  preparedRituals?: import('./sahSeriesRulesE3').OrdemPreparedRitualEntry[];
  complexCastProgress?: import('./sahSeriesRulesE3').OrdemComplexCastProgress | null;
  nonLethalMadnessEffect?: import('./sahSeriesRulesE3').OrdemNonLethalMadnessState | null;
  narrativeActionComplexity?: import('./sahSeriesRulesE3').NarrativeActionComplexity;
  sceneEffects?: SceneEffect[];
  displacement: number;
  attributes: OrdemAttributes;
  skills: OrdemSkill[];
  abilities?: CharacterAbility[];
  activeConditions?: ActiveCondition[];
  personalProfile?: CharacterPersonalProfile;
  interludeBonusDice?: {
    physical: number; // Exercitar-se (+1d20 em testes de FOR, AGI ou VIG)
    mental: number;   // Ler (+1d20 em testes de INT ou PRE)
  };
  pendingInterlude?: {
    id: string;
    comfort: 0.5 | 1 | 2 | 3;
    grantedAt: number;
  } | null;
}

// Estrutura Específica de Ficha: Tormenta 20
export interface T20Attributes {
  forca: number;
  destreza: number;
  constituicao: number;
  inteligencia: number;
  sabedoria: number;
  carisma: number;
}

export interface T20Skill {
  id: string;
  name: string;
  attribute: keyof T20Attributes;
  isTrained: boolean;
  otherModifier: number;
}

export interface T20SheetData {
  race: string;
  characterClass: string;
  level: number;
  deity: string;
  origin: string;
  proficiencies?: string[];
  tempHp?: number;
  tempHpMax?: number;
  sceneEffects?: SceneEffect[];
  attributes: T20Attributes;
  skills: T20Skill[];
  abilities?: CharacterAbility[];
  activeConditions?: ActiveCondition[];
  personalProfile?: CharacterPersonalProfile;
  interludeBonusDice?: {
    physical: number; // Exercitar-se (+1d20 em testes de FOR, AGI ou VIG)
    mental: number;   // Ler (+1d20 em testes de INT ou PRE)
  };
  pendingInterlude?: {
    id: string;
    comfort: 0.5 | 1 | 2 | 3;
    grantedAt: number;
  } | null;
}

// Modelo unificado de personagem com dados completos
export interface FullCharacterPayload {
  id: string;
  name: string;
  portraitUrl?: string;
  system: SystemId;
  ownerId: string;
  campaignId?: string | null;
  vitals: VitalBar[];
  sheetData: OrdemSheetData | T20SheetData | Record<string, any>;
  inventory: RPGItem[];
  attacks: PreparedAttack[];
}

export interface CharacterAbility {
  id: string;
  name: string;
  category: 'poder' | 'poder_paranormal' | 'magia' | 'ritual' | 'origem' | 'classe';
  cost: number;
  description: string;
  damageFormula?: string;
  element?: string;
  chosenElement?: string;
  chosenSkill?: string;      // Foco em Perícia (Geral, SaH): perícia escolhida
  ritualActive?: boolean;    // Monstruoso (SaH): etapa ritualística do dia executada
  /** Progressão de NEX (SaH p. 100): escolhas das alterações gerais (25%: perícia -5; 35%: atributo nos PE e perícia -5) */
  nexProgChoices?: { pen25?: string; attr35?: string; pen35?: string };
  trackedTarget?: string;    // Caçador (SaH): ser/tipo estudado ou presa
  trackedCount?: number;     // Caçador (SaH): pistas reunidas (+1 cada)
  trainingGranted?: boolean; // Poder geral "treina ou +2": true = treinou a perícia; false = recebeu +2
  hasAffinityUpgrade?: boolean;
  isFavoriteRitual?: boolean; // Ocultista — Ritual Predileto (-1 PE)
  isGrimoireRitual?: boolean; // Graduado — Grimório Ritualístico
  isSustainedActive?: boolean; // Ritual sustentado ativo no turno
  isActive?: boolean;        // Se true, aplica os modificadores passivos/sustentados na ficha
  sourceId?: string;         // Livro/suplemento de origem
  grantedBy?: string;        // Poder que concedeu esta habilidade (ex.: Flashback, Especialista Diletante)
  modifiers?: RuleModifier[]; // Modificadores herdados do Compêndio
}

// Motor de Regras Dinâmico & Compêndio do Admin
export type CompendiumCategory = 'power' | 'paranormal_power' | 'spell' | 'item' | 'origin' | 'condition' | 'creature';

export type ModifierTargetType =
  | 'attribute'      // Afeta um atributo base (ex: for, agi, forca, destreza)
  | 'skill_bonus'    // Soma bônus numérico em uma perícia (ex: luta, pontaria, ou 'all')
  | 'skill_dice'     // Soma ou subtrai dados d20 na rolagem (ex: +1d20 ou -1d20)
  | 'vital_max'      // Altera o máximo de uma barra vital (pv, pm, pe, san)
  | 'defense'        // Altera a Defesa do personagem
  | 'attack_bonus'   // Soma no acerto de ataques
  | 'damage_bonus'   // Soma no dano de ataques
  | 'load_limit'     // Altera espaços máximos da mochila
  | 'ritual_dt'      // Soma na DT para resistir aos rituais (ex.: Traçado Conjuratório)
  | 'displacement';  // Soma no deslocamento em metros (ex.: Atlético)

export interface RuleModifier {
  id: string;
  targetType: ModifierTargetType;
  targetKey: string; // Ex: 'luta', 'pv', 'for', 'all', 'defense'
  value: number;     // Ex: +2, -2, +5
  scaleWithLevel?: boolean; // Se true, multiplica o valor pelo Nível (T20) ou escalona por NEX (Ordem)
  scaleEvery?: number;      // Com scaleWithLevel: aplica 1x a cada N graus (ex.: 2 = a cada 10% de NEX)
}

export interface CompendiumEntryData {
  id: string;
  system: SystemId;
  category: CompendiumCategory;
  name: string;
  description: string;
  cost: number; // Custo em PM ou PE (0 se for passivo/item)
  modifiers: RuleModifier[];
  metadata?: {
    circle?: number;        // Para magias/rituais (1º ao 5º círculo)
    element?: string;       // Sangue, Morte, Conhecimento, Energia, Evocação...
    execution?: string;     // Padrão, Movimento, Reação, Completa
    range?: string;         // Curto, Médio, Pessoal, Toque
    duration?: string;      // Cena, Instantânea, Sustentada
    target?: string;        // Alvo ou Área do ritual
    resistance?: string;    // Resistência (Vontade anula, Fortitude reduz à metade...)
    requiresTrail?: string; // Para rituais de 4º círculo de Medo exclusivos de trilha
    damageFormula?: string; // Ex: "2d8+4" ou "6d6"
    critRange?: string;     // Ex: "19/x2"
    slots?: number;         // Espaços ocupados no inventário
    categoryLevel?: number; // Categoria de item em Ordem Paranormal (0, 1, 2, 3, 4)
    requirements?: string;  // Pré-requisitos em texto
    isParanormal?: boolean; // Equipamento Paranormal / Item Amaldiçoado Especial
    isCursedSpecial?: boolean;
    itemSubtype?: OrdemItemKind;
    isWeapon?: boolean;     // Diferencia armas de consumíveis/granadas que também têm damageFormula
    uses?: number;          // Cargas padrão (Spray de Pimenta = 2, Taser = 2, etc.)
    sourceId?: string;      // Livro/suplemento de origem (ex.: 'ordem-base', 'sobrevivendo-ao-horror')
    requiresElementChoice?: boolean; // Item escolhe o elemento ao ser adicionado (ex.: Catalisador Ritualístico)
    isGeneralPower?: boolean;        // Poder geral (SaH p. 33): disponível para todas as classes
    grantsSkillTraining?: string;    // Poder geral: treina a perícia ou dá +2 se já for treinado
    ammoCapacity?: number;           // Capacidade de munição sob Contagem de Munição (OPRPG p. 174)
  };
}

export interface SystemSkillDefinition {
  id: string;
  system: SystemId;
  skillKey: string;         // Ex: 'luta', 'ocultismo'
  name: string;             // Ex: 'Luta', 'Ocultismo'
  defaultAttribute: string; // Ex: 'for', 'int', 'forca'
  trainedOnly: boolean;     // Se true, só pode rolar se for treinado
  armorPenalty: boolean;    // Se true, sofre penalidade de carga/armadura
}

export interface ActiveCondition {
  id: string;
  name: string;
  description: string;
  modifiers: RuleModifier[];
  /** Cenas de Horror: rodadas restantes (o "Próxima rodada" do Diretor desconta e remove em 0) */
  roundsLeft?: number;
  /** Condição aplicada quando as rodadas terminam (ex.: Paralisado → Abalado) */
  thenConditionName?: string;
  /** Sai junto com o "Encerrar cena" (condições vindas das tabelas de Cenas de Horror) */
  endsWithScene?: boolean;
}

// 16. Estruturas de Ameaças da Mesa, Mercadores e Post-its Flutuantes
export interface ThreatSkill {
  id: string;
  name: string;
  diceCount: number;
  bonus: number;
}

export type ThreatActionType =
  | 'Passiva'
  | 'Livre'
  | 'Movimento'
  | 'Padrão'
  | 'Reação'
  | 'Completa';

export interface ThreatSpecialAbility {
  id: string;
  name: string;
  actionType: ThreatActionType;
  description: string;
  damageFormula?: string;
}

export interface ThreatDisturbingPresence {
  dt: number;
  mentalDamage: string;
  immuneNex?: number;
}

export interface CampaignThreat {
  id: string;
  templateId?: string;
  sourceId?: string;
  name: string;
  system: SystemId;
  vd?: number;
  element?: string;
  secondaryElements?: string[];
  subGroup?: string;
  creatureType?: string;
  size?: string;
  senses?: string;
  displacement?: string;
  resistances?: string;
  immunities?: string;
  vulnerabilities?: string;
  disturbingPresence?: ThreatDisturbingPresence;
  enigmaOfFear?: string;
  enigmaSolved?: boolean;
  specialAbilities?: ThreatSpecialAbility[];
  imageUrl?: string;
  hpMax: number;
  peMax?: number;
  defense: number;
  initiativeDice: number;
  initiativeBonus: number;
  attributes: Record<string, number>;
  skills: ThreatSkill[];
  attacks: PreparedAttack[];
  description: string;
  isMissionThreat?: boolean;
  missionName?: string;
}

export interface MerchantStockItem {
  id: string;
  item: RPGItem;
  attack?: PreparedAttack;
  price: number;
  currency?: string;
  stockQty: number;
}

export interface CampaignMerchant {
  id: string;
  name: string;
  description: string;
  stock: MerchantStockItem[];
}

export interface StickyPostIt {
  id: string;
  title: string;
  textContent: string;
  drawingDataUrl?: string;
  color: 'amber' | 'red' | 'blue' | 'emerald' | 'purple';
  x: number;
  y: number;
  width: number;
  height: number;
  isPinned: boolean;
  sharedWithCharacterIds?: string[];
  sharedOnMonitor?: boolean; // Se true, aparece destacado no 2º Monitor!
}

// 17. Projeção Universal e Diretor do 2º Monitor
export interface MonitorProjection {
  type: 'item' | 'threat' | 'postit' | 'handout';
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  imageUrl?: string;
}

export type HorrorSceneMode = 'none' | 'investigation' | 'chase' | 'stealth' | 'fear';

export interface HorrorChaseScore {
  successes: number;
  failures: number;
}

export interface HorrorStealthScore {
  visibility: number;
  advances: number;
}

export interface HorrorSceneState {
  activeMode: HorrorSceneMode;
  showOnMonitor: boolean;
  /** Opção manual do mestre: vincula intensidade da vinheta às falhas/visibilidade (desligada por padrão) */
  linkVignetteToTension: boolean;
  investigation: {
    label: string;
    roundsRemaining: number;
    roundsTotal: number;
  };
  chase: {
    label: string;
    role: 'prey' | 'hunter';
    trackingMode: 'group' | 'individual';
    targetSuccesses: number;
    maxFailures: number;
    groupScore: HorrorChaseScore;
    perCharacter: Record<string, HorrorChaseScore>;
  };
  stealth: {
    label: string;
    trackingMode: 'group' | 'individual';
    groupThreshold: number;
    targetAdvances: number;
    groupScore: HorrorStealthScore;
    perCharacter: Record<string, HorrorStealthScore>;
  };
}

export interface MonitorDirectorState {
  showCombatTracker: boolean;
  enemyHpVisibility: 'narrative' | 'exact' | 'hidden';
  activeMerchantId?: string | null; // Exibe a loja do Mercador no lado DIREITO da tela
  activeProjection?: MonitorProjection | null; // Projeta Item, Ameaça, Post-it ou Pista em destaque
  sceneTitle?: string;
  sceneSubtitle?: string;
  backgroundUrl?: string;
  handoutTitle?: string;
  handoutImageUrl?: string;
  handoutText?: string;
  /** Ambientações salvas pelo mestre (fundo, título, subtítulo e paleta) */
  scenePresets?: MonitorScenePreset[];
  /** Ambientação ativa; null/ausente = tela padrão */
  activeSceneId?: string | null;
  /** Paleta da ambientação ativa (id de paleta do tema); null = paleta padrão da mesa */
  scenePalette?: string | null;
  /** Efeitos animados sobre a TV (névoa, chuva, vinheta...); null/ausente = nenhum */
  atmosphere?: MonitorAtmosphere | null;
  /** Estado ativo do Diretor de Cenas de Horror (Investigação, Perseguição, Furtividade) */
  horrorScene?: HorrorSceneState | null;
}

export type MonitorFogTint = 'gray' | 'green' | 'red' | 'purple';

/** Cada efeito vai de 0 (desligado) a 100 (máximo). */
export interface MonitorAtmosphere {
  fog?: { intensity: number; tint: MonitorFogTint } | null;
  rain?: { intensity: number; lightning: boolean } | null;
  vignette?: { intensity: number; tint: 'dark' | 'red'; pulse: boolean } | null;
  /** Sigilos de Conhecimento (fonte do pack local), na cor do elemento */
  signs?: { intensity: number } | null;
  static?: { intensity: number } | null;
  particles?: { intensity: number; kind: 'ash' | 'snow' } | null;
}

export interface MonitorScenePreset {
  id: string;
  title: string;
  subtitle: string;
  backgroundUrl: string;
  palette: string | null;
  /** Efeitos guardados com a ambientação; ausente = a ambientação não mexe nos efeitos */
  atmosphere?: MonitorAtmosphere | null;
}

