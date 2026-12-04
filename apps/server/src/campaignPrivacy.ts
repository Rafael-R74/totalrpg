/**
 * O que um jogador pode receber de uma campanha. Anotações, ameaças, itens, lojas, post-its,
 * código de convite e a ficha dos inimigos são só do mestre.
 */
export const PLAYER_CAMPAIGN_SELECT = {
  id: true,
  name: true,
  description: true,
  system: true,
  createdAt: true,
  dmId: true,
  allowTrade: true,
  lockAllSheets: true,
  allowEditVitals: true,
  allowEditInventory: true,
  allowEditAbilities: true,
  allowEditAttributes: true,
  requiredNex: true,
  requiredPatent: true,
  allowedSources: true,
  seriesRules: true,
  progressionGrants: true,
  freeEditCharacterIds: true,
} as const;

/** Ordem de turnos, sem PV, defesa e ataques das ameaças. */
export function toPlayerCombatState(raw: unknown) {
  if (!raw || typeof raw !== 'object') return null;
  const state = raw as Record<string, any>;
  return {
    combatants: (Array.isArray(state.combatants) ? state.combatants : []).map((c: any) => ({
      id: c?.id,
      characterId: c?.characterId,
      name: c?.name,
      isNPC: Boolean(c?.isNPC),
    })),
    currentTurnIndex: typeof state.currentTurnIndex === 'number' ? state.currentTurnIndex : 0,
    roundNumber: typeof state.roundNumber === 'number' ? state.roundNumber : 1,
  };
}
