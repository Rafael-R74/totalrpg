# Modo de edição livre — design

Data: 2026-12-04 · Status: aguardando aprovação do usuário

## Intenção

Nos intervalos (curtos ou entre sessões), o mestre libera os jogadores para mexer em tudo na ficha e testar
builds, armas, rituais e efeitos. Quando ele encerra, cada ficha volta **exatamente** como estava antes.
Durante o modo os jogadores usam a ficha como se estivessem jogando: rolam dados, testes e rituais, tomam
dano, gastam PE. Tudo isso também volta ao encerrar.

## Metas

- O mestre escolhe quem entra no modo ("todos" marcado por padrão) e pode incluir mais gente depois.
- Quem está no modo edita tudo, ignorando a trava geral e as permissões da mesa, em qualquer sistema
  (Ordem, Tormenta, Duna).
- Ao encerrar, o mestre escolhe por personagem: **restaurar** (padrão) ou **manter** a build testada.
- A ficha do jogador mostra a faixa "Modo de edição livre".

## Fora do escopo

- Restaurar o que é do mestre: combate, ameaças, baú, mercadores, anotações, rolagens e log.
- Aviso no monitor/TV (sugestão C, descartada pelo usuário).

## Design

### Dados
- `Campaign.freeEditCharacterIds Json?`: lista dos personagens no modo. Vai para os jogadores
  (`PLAYER_CAMPAIGN_SELECT`).
- `Campaign.freeEditSnapshots Json?`, só do mestre: `{ [characterId]: { takenAt, name, portraitUrl, vitals,
  sheetData, inventory, attacks } }`. São os seis campos que formam a ficha inteira.
- Fica no banco: um reinício do servidor não perde nada.

### Servidor
- `POST /campaigns/:id/free-edit` (mestre), `{ characterIds }`: guarda a cópia de quem ainda não está no modo
  e o inclui. Serve para ligar e para incluir mais gente depois.
- `POST /campaigns/:id/free-edit/end` (mestre), `{ characters: { [id]: 'restore' | 'keep' } }`: encerra para
  os personagens indicados (todos ou alguns), numa transação.
  - `restore`: grava a cópia de volta e põe `sheetData.progressionRev` acima do atual. Fichas abertas que
    tentarem salvar o estado de teste recebem `STALE_SHEET` e recarregam (mecanismo da função 1).
  - `keep`: só descarta a cópia.
  - Emite `character:updated` para cada ficha restaurada.
- Evento `campaign:freeEditUpdated { campaignId, freeEditCharacterIds }`, mesclado nas permissões ao vivo
  como na função 1.
- PUT da ficha de um personagem no modo: ignora a trava geral e a regra de progressão. Não gasta liberação
  e não grava histórico de subida. A checagem de `progressionRev` continua.
- Desfazer subida (função 1) é recusado para quem está no modo.
- Troca de itens entre um personagem no modo e um fora dele é recusada. Sem isso, a restauração duplicaria
  ou sumiria com o item. Entre dois personagens no modo, a troca é livre, porque os dois voltam.
- Sair da mesa durante o modo: a ficha é restaurada antes da saída.
- Início e fim do modo entram no log de atividade.

### Ficha do jogador
- Personagem no modo: todas as permissões de edição ficam ligadas, inclusive NEX livre, e a trava é
  ignorada.
- Faixa no topo: "Modo de edição livre".

### Tela do mestre
- Botão "Edição livre" no escudo do mestre, ao lado de "Progressão". Abre um diálogo com:
  - fora do modo: personagens com caixa de seleção (todos marcados) e "Iniciar";
  - durante o modo: quem está dentro, com "Restaurar / Manter" por personagem (Restaurar marcado),
    "Encerrar" e "Incluir" para quem ficou de fora.
- Aviso no diálogo: o que o mestre fizer nas fichas em teste (dano de cena, item do baú) também volta.

## Deixado para quem implementa
- Visual do diálogo e da faixa, seguindo o `DESIGN.md`.
- Onde cada tela de ficha (Ordem, Tormenta, Duna) lê as permissões, para ligar tudo no modo.
