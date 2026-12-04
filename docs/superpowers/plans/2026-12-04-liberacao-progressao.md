# Liberação de progressão pelo mestre — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O mestre concede a personagens da mesa um saldo de subidas com teto; o jogador sobe pelo assistente guiado existente e o servidor faz valer o saldo.

**Architecture:** Lógica pura de progressão e de validação em `packages/shared/src/progressionGrants.ts` (testada com `node:test` via tsx). O servidor guarda as liberações em `Campaign.progressionGrants` (Json), valida e consome no PUT da ficha e avisa a sala por socket. A ficha mostra o botão do assistente quando há liberação; o escudo do mestre ganha um diálogo para conceder e revogar.

**Tech Stack:** TypeScript, Express + Prisma (SQLite, `prisma db push`), Socket.IO, React + Vite, Tailwind.

**Spec:** `docs/superpowers/specs/2026-12-04-liberacao-progressao-design.md`

## Global Constraints

- Só o sistema `ordem-paranormal`. Tormenta, Duna e Evolução por Patentes ficam sem liberação.
- Passos: NEX 0→5, +5, 95→99 (máx. 99); Nível de Experiência +1 (máx. 20); Estágio do Sobrevivente +1 (máx. 5).
- O modo "NEX e Nível separados" confere o **Nível** (o NEX % pode subir por exposição/interlúdio sem gastar liberação).
- Com `allowEditAttributes` ligado (ou para o mestre), nada muda: edição livre, sem gastar saldo.
- Fechar o assistente sem confirmar não gasta saldo.
- Textos da interface em português, no tom das telas atuais; visual segue `DESIGN.md`.
- Não commitar sem o usuário pedir (os passos de commit ficam para quando ele autorizar).

## Review Focus

- Dois saves seguidos com a mesma subida (duplo clique ou reenvio) não podem gastar duas liberações nem subir dois passos: o segundo vira "sem mudança" ou é recusado.
- Liberação com teto já alcançado (ou saldo 0) não mostra o botão e o servidor recusa.
- A subida de 95→99 conta como um único passo.
- Mudança de modo no mesmo save (ex.: recrutar Sobrevivente para NEX 5%) é recusada para jogador sem edição livre, e não gasta saldo.
- Diminuir o valor (NEX, Nível ou Estágio) não é bloqueado pela liberação (fica como hoje) e não devolve saldo.

## Adendo — desfazer subida (aprovado em 2026-12-04)

- **Task 1** ganha estes itens:
  - `ProgressionHistoryEntry { mode; from; to; at; consumed: boolean; sheetPatch: Record<string, unknown>; removedKeys: string[]; vitalsMax: Record<string, number> }`
  - `detectProgressionStep(prevSheet, nextSheet, seriesRules): { mode; from; to } | null`
  - `buildProgressionHistoryEntry(prev: { sheetData; vitals }, next: { sheetData; vitals }, step, consumed, at)`
  - `applyProgressionUndo(current: { sheetData; vitals }, entry, seriesRules): { sheetData; vitals } | { error: string }`
  - testes de ida e volta (evoluir e depois desfazer devolve os campos e as barras).
- **Task 2** ganha:
  - a coluna `progressionHistory Json?`;
  - o registro de cada subida de um passo (qualquer autor);
  - a rota `GET /campaigns/:id/progression` (só o mestre: `{ grants, history }`, com o histórico sem o patch);
  - a rota `POST /campaigns/:id/progression/:characterId/undo`, que aplica o desfazer, devolve a liberação e emite `character:updated` e `campaign:progressionGrantsUpdated`.
- **Task 4** ganha o botão "Desfazer última subida" em cada linha que tiver histórico.

---

## Mapa de arquivos

- Create `packages/shared/src/progressionGrants.ts` — tipos, passos por modo e avaliação do save.
- Create `packages/shared/src/progressionGrants.test.ts` — testes.
- Modify `packages/shared/src/index.ts` — exportar o módulo.
- Modify `packages/shared/package.json` — script `test` e devDependency `tsx`.
- Modify `apps/server/prisma/schema.prisma` — coluna `progressionGrants Json?` em `Campaign`.
- Modify `apps/server/src/campaignPrivacy.ts` — `progressionGrants: true` em `PLAYER_CAMPAIGN_SELECT`.
- Modify `apps/server/src/routes/campaigns.ts` — rota `PUT /:campaignId/progression-grants`; garantir que `dm-screen` devolve o campo.
- Modify `apps/server/src/routes/characters.ts` — validar e consumir no `PUT /:id`.
- Modify `apps/web/src/services/api.ts` — tipo e `updateProgressionGrants`.
- Modify `apps/web/src/App.tsx` — ouvir `campaign:progressionGrantsUpdated`.
- Modify `apps/web/src/components/sheets/SheetContainer.tsx` e `OrdemSheet.tsx` — botão do assistente com liberação.
- Create `apps/web/src/components/dm/ProgressionGrantsDialog.tsx`; Modify `apps/web/src/components/DMScreen.tsx` — abrir o diálogo.

---

### Task 1: Lógica compartilhada de progressão

**Files:**
- Create: `packages/shared/src/progressionGrants.ts`
- Create: `packages/shared/src/progressionGrants.test.ts`
- Modify: `packages/shared/src/index.ts` (adicionar `export * from './progressionGrants';`)
- Modify: `packages/shared/package.json` (`"test": "tsx --test src/progressionGrants.test.ts"`, devDependency `"tsx": "^4.19.0"`)

**Interfaces:**
- Consumes: `isSeparateNexAndLevelActive`, `getEffectiveExperienceLevel` (`sahSeriesRulesMechanics.ts`), `isPatentEvolutionActive` (`sahPatentEvolution.ts`), tipo `OrdemSeriesRules`.
- Produces:
  ```ts
  export type ProgressionMode = 'nex' | 'level' | 'survivorStage' | 'none';
  export interface ProgressionGrant { remaining: number; cap: number; grantedAt: string }
  export type ProgressionGrantsMap = Record<string, ProgressionGrant>; // chave: characterId
  export function getProgressionMode(sheet: Record<string, any> | null | undefined, seriesRules: Partial<OrdemSeriesRules> | null | undefined, isInCampaign: boolean): ProgressionMode;
  export function getProgressionValue(sheet: Record<string, any>, mode: ProgressionMode, seriesRules: Partial<OrdemSeriesRules> | null | undefined, isInCampaign: boolean): number;
  export function getNextProgressionValue(current: number, mode: ProgressionMode): number | null; // null = no máximo
  export function getProgressionMax(mode: ProgressionMode): number;
  export function countStepsBetween(from: number, to: number, mode: ProgressionMode): number;
  export function capFromSteps(current: number, steps: number, mode: ProgressionMode): number;
  export function getProgressionLabel(value: number, mode: ProgressionMode): string; // "NEX 25%", "Nível 4", "Estágio 3"
  export function canUseProgressionGrant(grant: ProgressionGrant | null | undefined, mode: ProgressionMode, current: number): boolean;
  export type ProgressionSaveVerdict =
    | { kind: 'unchanged' }   // valor não subiu (ou desceu)
    | { kind: 'consume' }     // subida de 1 passo válida: gastar 1
    | { kind: 'reject'; reason: string };
  export function evaluateProgressionSave(args: {
    prevSheet: Record<string, any>; nextSheet: Record<string, any>;
    seriesRules: Partial<OrdemSeriesRules> | null | undefined;
    grant: ProgressionGrant | null | undefined;
  }): ProgressionSaveVerdict;
  ```
  Regras: `getProgressionMode` → `survivorStage` se `characterClass === 'sobrevivente'`; `none` se `mundano` ou Patentes ativas; `level` se `isSeparateNexAndLevelActive`; senão `nex`. `getProgressionValue` usa `nex`, `getEffectiveExperienceLevel` ou `survivorStage || 1`. `evaluateProgressionSave` calcula o modo pelo `prevSheet` (sempre `isInCampaign = true`); se o modo do `nextSheet` for outro e o valor tiver mudado → `reject`; se o valor não subiu → `unchanged`; se subiu e `next !== getNextProgressionValue(prev)` → `reject`; se não há liberação utilizável ou `next > cap` → `reject`; senão `consume`. As mensagens de `reason` vêm em português, para o jogador.

- [ ] **Step 1: Escrever os testes que falham** em `progressionGrants.test.ts` (`import { test } from 'node:test'; import assert from 'node:assert/strict';`):
  - `getNextProgressionValue`: `(0,'nex')→5`, `(5,'nex')→10`, `(95,'nex')→99`, `(99,'nex')→null`, `(19,'level')→20`, `(20,'level')→null`, `(5,'survivorStage')→null`.
  - `countStepsBetween(5,25,'nex') === 4`; `countStepsBetween(90,99,'nex') === 2`; `capFromSteps(5,2,'nex') === 15`; `capFromSteps(90,5,'nex') === 99`.
  - `getProgressionMode`: sobrevivente → `survivorStage`; mundano → `none`; `seriesRules.patentEvolution` → `none`; `seriesRules.separateNexAndLevel` → `level`; padrão → `nex`.
  - `canUseProgressionGrant({remaining:1,cap:25},'nex',20) === true`; com `remaining:0` → false; `cap:20` com atual 20 → false; `undefined` → false.
  - `evaluateProgressionSave`: 10→15 com `{remaining:2,cap:25}` → `consume`; 10→15 sem grant → `reject`; 10→20 → `reject`; 20→25 com `cap:20` → `reject`; 15→15 → `unchanged`; 15→10 → `unchanged`; modo `level` com `nex` 10→13 e `level` igual → `unchanged`; sobrevivente estágio 2 → classe `combatente` NEX 5 → `reject`.
- [ ] **Step 2: Rodar e ver falhar** — `pnpm install` e depois `pnpm --filter @totalrpg/shared test`. Esperado: erro de importação (o módulo não existe).
- [ ] **Step 3: Implementar `progressionGrants.ts`** com as assinaturas acima e exportar no `index.ts`.
- [ ] **Step 4: Rodar e ver passar** — `pnpm --filter @totalrpg/shared test` (tudo passa) e `pnpm --filter @totalrpg/shared build` (tsc sem erros).
- [ ] **Step 5: Commit** (quando autorizado) — `feat: lógica compartilhada de liberação de progressão`.

### Task 2: Servidor — guardar, conceder e consumir

**Files:**
- Modify: `apps/server/prisma/schema.prisma` (em `Campaign`, perto de `seriesRules`: `progressionGrants Json?`)
- Modify: `apps/server/src/campaignPrivacy.ts` (`progressionGrants: true` em `PLAYER_CAMPAIGN_SELECT`)
- Modify: `apps/server/src/routes/campaigns.ts` (nova rota junto de `PUT /:campaignId/permissions`, ~linha 669; conferir que `GET /:campaignId/dm-screen` devolve `progressionGrants`)
- Modify: `apps/server/src/routes/characters.ts` (`PUT /:id`, ~linhas 176–225)

**Interfaces:**
- Consumes: `ProgressionGrantsMap`, `evaluateProgressionSave` (Task 1).
- Produces:
  - `PUT /campaigns/:campaignId/progression-grants`, só para o mestre (403 senão). Body: `{ grants: ProgressionGrantsMap }`, que substitui o mapa inteiro. O servidor normaliza: descarta ids que não são personagens da campanha, entradas com `remaining <= 0` e valores que não são inteiros; limita `cap` a 0–99. Responde `{ progressionGrants }`.
  - Evento de socket `campaign:progressionGrantsUpdated` com payload `{ campaignId: string; progressionGrants: ProgressionGrantsMap }`, emitido para a sala da campanha depois da rota acima e depois de cada consumo.
  - No `PUT /characters/:id`: quando `!isDM && campaign.system === 'ordem-paranormal' && !campaign.allowEditAttributes && sheetData !== undefined`, chamar `evaluateProgressionSave({ prevSheet: existingChar.sheetData, nextSheet: sheetData, seriesRules: campaign.seriesRules, grant: grants[id] })`. Em `reject` → `403 { error: reason }`, sem salvar nada. Em `consume` → `prisma.$transaction` atualizando a ficha e a campanha (`remaining - 1`; apagar a entrada se chegar a 0), e depois o evento de socket. Antes de decidir, reler a campanha dentro da transação, para que dois saves simultâneos não gastem a mesma liberação.

- [ ] **Step 1: Coluna e banco** — editar o schema e rodar `pnpm --filter @totalrpg/server db:push`. Esperado: "Your database is now in sync" e o Prisma Client regenerado.
- [ ] **Step 2: Rota do mestre e evento**, no estilo da rota `permissions` (mesma checagem `existing.dmId !== req.userId`, mesmo `req.app.get('io')`).
- [ ] **Step 3: Validação e consumo no PUT da ficha**, como descrito acima. O `diffAndLogCharacterUpdate` continua sendo chamado depois do save.
- [ ] **Step 4: Typecheck** — `pnpm --filter @totalrpg/server build`. Esperado: sem erros.
- [ ] **Step 5: Teste manual da API** com o servidor rodando (`pnpm dev`), usando um mestre e um jogador de teste do banco local:
  - um jogador sem liberação sobe o NEX → 403;
  - o mestre concede `{remaining:1,cap:15}` com o NEX em 10 → o jogador sobe para 15 → 200 e a liberação some;
  - o jogador repete o mesmo save → a resposta é 200 e o saldo não muda (veredito `unchanged`).
- [ ] **Step 6: Commit** (quando autorizado) — `feat: servidor valida e consome liberações de progressão`.

### Task 3: Ficha do jogador — botão do assistente com liberação

**Files:**
- Modify: `apps/web/src/services/api.ts` (`progressionGrants?: ProgressionGrantsMap | null` no tipo de campanha da ficha e em `DMScreenCampaignData`; `updateProgressionGrants(campaignId: string, grants: ProgressionGrantsMap): Promise<ProgressionGrantsMap>` no padrão de `updateCampaignPermissions`)
- Modify: `apps/web/src/App.tsx` (~linha 311: ouvir `campaign:progressionGrantsUpdated` e fazer merge em `livePermissions`: `setLivePermissions(prev => ({ ...(prev ?? {}), progressionGrants }))`; adicionar `progressionGrants?` em `SheetPermissions`; registrar o `socket.off` no cleanup, ~linha 424)
- Modify: `apps/web/src/components/sheets/SheetContainer.tsx` (perto da linha 1353: calcular a liberação ativa; mostrar um toast quando a liberação deste personagem aparecer ou aumentar)
- Modify: `apps/web/src/components/sheets/OrdemSheet.tsx` (botões "Evoluir NEX/Nível", ~linha 1078, e "+Estágio", ~linha 1052)

**Interfaces:**
- Consumes: `getProgressionMode`, `getProgressionValue`, `canUseProgressionGrant`, `getProgressionLabel` (Task 1); campo `campaign.progressionGrants` e o evento (Task 2).
- Produces: a prop nova `progressionGrantInfo?: { remaining: number; capLabel: string } | null` em `OrdemSheet`. Ela vem preenchida só quando o jogador não tem `canEditAttributes` e `canUseProgressionGrant(...)` é verdadeiro.

- [ ] **Step 1:** Em `SheetContainer`, calcular `progressionGrantInfo`. O `isInCampaign` é `Boolean(campaign)`, e as `seriesRules` são `campaignSeriesRules`. Passar a prop para `OrdemSheet`.
- [ ] **Step 2:** Em `OrdemSheet`, trocar a condição `canEditAttributes &&` dos dois botões por `(canEditAttributes || progressionGrantInfo) &&`. Quando a liberação estiver em uso, mostrar ao lado do botão um selo "{remaining}× · até {capLabel}". O seletor livre de NEX continua dependendo só de `allowAttrEdit`.
- [ ] **Step 3:** Toast na ficha: "O mestre liberou sua evolução: {remaining}× até {capLabel}". Disparar quando o saldo deste personagem passar de 0 (ou ausente) para > 0, ou quando aumentar.
- [ ] **Step 4:** Rodar `pnpm --filter @totalrpg/web build` (ou `tsc --noEmit` no app web). Esperado: sem erros.
- [ ] **Step 5: Commit** (quando autorizado) — `feat: ficha usa a liberação do mestre para evoluir`.

### Task 4: Escudo do mestre — diálogo "Progressão"

**Files:**
- Create: `apps/web/src/components/dm/ProgressionGrantsDialog.tsx`
- Modify: `apps/web/src/components/DMScreen.tsx` (botão na mesma área do botão que abre o `SeriesRulesDialog`; o diálogo é renderizado perto da linha 4473; ao salvar, atualizar `campaign.progressionGrants` no estado local)

**Interfaces:**
- Consumes: `updateProgressionGrants` (Task 3); `getProgressionMode`, `getProgressionValue`, `getProgressionMax`, `countStepsBetween`, `capFromSteps`, `getProgressionLabel` (Task 1); o componente `Dialog` de `components/ui/Dialog.tsx`.
- Produces: `ProgressionGrantsDialog` com as props `{ open: boolean; onClose(): void; characters: Array<{ id: string; name: string; sheetData: any }>; seriesRules: OrdemSeriesRules | null | undefined; grants: ProgressionGrantsMap; isSaving: boolean; onSave(next: ProgressionGrantsMap): Promise<void> }`.

- [ ] **Step 1:** Montar o diálogo:
  - Uma linha por personagem com: checkbox, nome, valor atual (`getProgressionLabel`) e liberação vigente ("2× · até NEX 25%" ou "—"). Personagens em modo `none` aparecem desabilitados, com o motivo ("Evolução por Patentes" ou "Mundano").
  - Um controle de concessão com duas entradas que se convertem uma na outra: "Subir N vezes" e "Até X". O "Até X" é um select com os valores possíveis acima do atual. Para cada personagem marcado, `cap = capFromSteps(atual, N, modo)` e `remaining = countStepsBetween(atual, cap, modo)`.
  - Atalhos "Todos +1" e "Todos até X".
  - Um botão "Revogar" por linha.
  - O botão "Salvar" chama `onSave` com o mapa completo.
- [ ] **Step 2:** Ligar o diálogo no `DMScreen`, só quando `campaign.system === 'ordem-paranormal'`. A lista de personagens vem dos personagens da campanha que o `DMScreen` já carrega.
- [ ] **Step 3:** Typecheck do web. Esperado: sem erros.
- [ ] **Step 4: Commit** (quando autorizado) — `feat: escudo do mestre concede e revoga liberações de progressão`.

### Task 5: Verificação ponta a ponta no navegador

- [ ] Subir `pnpm dev`. Numa aba, abrir uma mesa de Ordem como mestre (com "atributos" travado); em outra, abrir a ficha de um jogador.
- [ ] O mestre concede "2×, até 20%" a um personagem com NEX 10. A ficha do jogador mostra o toast e o botão "Evoluir NEX" com o selo "2× · até NEX 20%".
- [ ] O jogador abre o assistente e fecha sem confirmar → o saldo continua 2.
- [ ] O jogador evolui duas vezes (10→15→20) → depois da segunda, o botão some, e o painel do mestre mostra "—" e o log de atividade registra as subidas.
- [ ] Repetir com a regra "NEX e Nível separados" ligada (sobe o Nível) e com um Sobrevivente (+Estágio).
- [ ] Ligar `allowEditAttributes` → o comportamento é o de hoje, e evoluir não gasta saldo.
- [ ] Atualizar a nota de status do projeto no cofre (`C:/ClaudeMemory/Projects/totalrpg/STATUS.md`) com o que foi entregue.
