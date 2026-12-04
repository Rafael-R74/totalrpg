# Modo de edição livre — plano de implementação

**Spec:** `docs/superpowers/specs/2026-12-04-modo-edicao-livre-design.md`

**Objetivo:** o mestre põe personagens escolhidos num modo em que tudo é editável e, ao encerrar, restaura
(ou mantém) cada ficha.

**Arquitetura:** regras puras em `packages/shared/src/freeEdit.ts`, leitura/gravação transacional em
`apps/server/src/freeEditService.ts`, rotas em `campaigns.ts`, liberação da ficha em `SheetContainer.tsx`,
diálogo novo `apps/web/src/components/dm/FreeEditDialog.tsx`.

## Restrições globais
- Texto da faixa: exatamente "Modo de edição livre".
- Restaurar é o padrão ao encerrar; "Manter" é escolha explícita por personagem.
- Tudo em pt-BR; sem emojis novos em rótulos.

## Tarefas

### 1. Shared (`freeEdit.ts` + `freeEdit.test.ts`)
- `FreeEditSnapshot = { takenAt; name; portraitUrl; vitals; sheetData; inventory; attacks }`,
  `FreeEditSnapshotsMap = Record<string, FreeEditSnapshot>`.
- `readFreeEditIds(raw): string[]` (só strings, sem repetição).
- `takeFreeEditSnapshot(character, takenAt): FreeEditSnapshot`.
- `buildFreeEditRestore(snapshot, currentSheetData)`: os seis campos da cópia, com
  `sheetData.progressionRev = max(rev atual, rev da cópia) + 1`.
- `freeEditTransferRule(ids, fromId, toId): 'normal' | 'free' | 'blocked'` (nenhum, os dois, só um no modo).
- `SheetPermissions.freeEditCharacterIds?: string[] | null`; evento `campaign:freeEditUpdated`.
- Testes: cópia é independente do objeto original; restauração devolve os seis campos e sobe o rev acima
  dos dois; ids inválidos são ignorados; as três regras de troca.

### 2. Servidor
- Schema: `Campaign.freeEditCharacterIds Json?` (em `PLAYER_CAMPAIGN_SELECT`) e `freeEditSnapshots Json?`.
- `freeEditService.ts`: `startFreeEdit(tx, campaignId, characterIds)` e
  `endFreeEdit(tx, campaignId, decisions)`, que devolve os ids restaurados.
- Rotas (mestre): `GET /:id/free-edit`, `POST /:id/free-edit`, `POST /:id/free-edit/end`. Emitem
  `campaign:freeEditUpdated` e `character:updated`, e registram no log.
- PUT da ficha: personagem no modo pula a trava e `planProgressionSave`.
- Desfazer subida: 409 para personagem no modo.
- `transfer-item`: `blocked` → 403; `free` → pula trava/allowTrade.
- Sair da mesa, excluir a campanha e excluir o personagem: restauram (ou descartam a cópia) antes.

### 3. Web
- `api.ts`: `fetchFreeEdit`, `startFreeEdit`, `endFreeEdit`.
- `App.tsx`: ouvir `campaign:freeEditUpdated`, mesclar em `livePermissions` e avisar a janela.
- `SheetContainer.tsx`: `isInFreeEdit` liga todas as permissões, ignora a trava e mostra a faixa.
- `FreeEditDialog.tsx` + botão "Edição livre" no `DMScreen` (todos os sistemas).

### 4. Verificação
- Testes do shared, `tsc` nos três pacotes, roteiro de API (iniciar, editar com trava, troca bloqueada,
  encerrar restaurando/mantendo, ficha velha recebe 409) e um passe no navegador.

## Foco da revisão
- Ficha aberta salva depois da restauração e traz o estado de teste de volta.
- Personagem sai da mesa ou é excluído no meio do modo.
- Troca de item entre quem está e quem não está no modo.
- Encerrar só para alguns personagens deixa o resto no modo.
- Duas chamadas de iniciar seguidas não sobrescrevem a cópia original.
