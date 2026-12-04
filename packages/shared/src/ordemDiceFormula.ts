/** Identifica se uma fórmula de rolagem aplica penalidade de dados de Ordem ("Xd20 (menor)"). */
export function isOrdemPenaltyFormula(formula?: string | null): boolean {
  return Boolean(formula && formula.includes('(menor)'));
}
