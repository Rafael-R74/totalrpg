# Liberação de progressão pelo mestre — design

Data: 2026-12-04 · Status: aprovado pelo usuário

## Intenção

Hoje o NEX numa aventura é tudo ou nada: com `allowEditAttributes` desligado o jogador não sobe de NEX;
ligado, ele põe o valor que quiser. O mestre quer conceder progressão de forma controlada: escolher
quais personagens sobem, quantas vezes e até qual NEX ("2 subidas, até 25%").

É a primeira de duas funções. A segunda (modo de edição livre com restauração da ficha) vem depois e
não faz parte deste design.

## Metas

- O mestre concede, por personagem, um saldo de subidas e um teto.
- O jogador sobe usando o **assistente guiado que já existe** ("Evoluir NEX"/"Evoluir Nível" e "+Estágio"
  do Sobrevivente), mesmo com os atributos travados na mesa.
- Cada confirmação no assistente gasta uma subida. Fechar o modal sem confirmar não gasta nada.
- O servidor faz valer a regra (a trava não fica só na interface).

## Fora do escopo

- Tormenta 20 (não tem assistente; fica para quando houver um).
- Duna (não tem nível).
- Evolução por Patentes (já tem promoção guiada, por prestígio).
- Modo de edição livre (função 2).

## Abordagens consideradas

- **A) Janela de evolução:** a liberação abre a edição de atributos e habilidades até "Concluir". Descartada:
  deixa editar além do que o NEX novo dá, e o assistente guiado já resolve as escolhas.
- **B) Assistente guiado (escolhida):** reaproveita o modal existente, que já exige as escolhas do marco
  (trilha, poder, atributo, afinidade, ritual, perícias) e cobre a regra de Nível de Experiência separado.

## Design

### Dados
- Nova coluna `Campaign.progressionGrants Json?` (aplicada com `prisma db push`).
- Formato: `{ [characterId]: { remaining: number, cap: number, grantedAt: string } }`.
  `cap` está na unidade da progressão da ficha: NEX % (0–99), Nível de Experiência (1–20) ou Estágio (1–5).
- Saldo zerado ou NEX no teto = liberação esgotada (pode ser removida).

### Passos por modo (shared)
Um helper no `packages/shared` define o "próximo passo" de cada modo, reaproveitando a lógica que o
assistente já usa:
- NEX: 0→5, +5, 95→99.
- Nível de Experiência separado: +1 (máx. 20).
- Sobrevivente: Estágio +1 (máx. 5).
- Patentes ativas: sem liberação.
"Até X%" e "N vezes" são duas formas de entrada na tela do mestre; uma é convertida na outra a partir
do valor atual do personagem.

### Tela do mestre
Painel "Progressão" no escudo do mestre:
- lista dos personagens da mesa com o valor atual (NEX/Nível/Estágio);
- seleção de quem recebe; "subir N vezes" ou "até X";
- atalhos "todos +1" e "todos até X";
- saldo atual de cada um e botão de revogar.

### Ficha do jogador
- Com liberação ativa, o botão do assistente aparece mesmo sem `canEditAttributes`, com o saldo
  ("2 restantes · até 25%"). O seletor livre de NEX continua escondido.
- O botão some quando o saldo acaba ou o próximo passo passaria do teto.
- Aviso em tempo real quando o mestre concede ou revoga (socket).

### Servidor (PUT da ficha)
Se o jogador (não o mestre) salva uma ficha de aventura em que o NEX, o Nível ou o Estágio subiu, e
a mesa não tem `allowEditAttributes`:
- precisa existir liberação para o personagem;
- a subida tem que ser de exatamente um passo e caber no teto;
- se válido, desconta 1 de `remaining` e avisa a mesa; se não, recusa com 403.
Com `allowEditAttributes` ligado, o comportamento atual continua (edição livre, sem consumir saldo).
As outras mudanças do assistente (atributos, poderes, trilha) chegam no mesmo salvamento e são aceitas
junto com a subida, como hoje.

O registro no log de atividade já acontece pelo diff atual da ficha.

### Desfazer subida (pedido do usuário em 2026-12-04)
- Toda subida de **um passo** numa ficha de Ordem em aventura fica registrada, venha ela de uma liberação,
  da edição livre ou do próprio mestre.
- O registro guarda o que a evolução mudou: os campos de `sheetData` que mudaram, com o valor anterior,
  e o máximo anterior de cada barra de vital.
- Fica numa coluna só do mestre, `Campaign.progressionHistory Json?`, com no máximo 10 registros por
  personagem. Ela não vai para os jogadores nem para os eventos de socket.
- O mestre desfaz a **última** subida de um personagem. O servidor:
  - devolve os campos de `sheetData` ao valor anterior;
  - volta o máximo das barras, tirando do valor atual o quanto a subida tinha acrescentado;
  - devolve 1 ao saldo, se aquela subida gastou uma liberação. Se a liberação já tinha acabado, ele
    recria uma com teto igual ao valor de onde a subida tinha chegado.
- Se a progressão da ficha já não é mais o valor a que aquela subida levou, o desfazer é recusado
  ("a ficha mudou").
- Ajustes depois da revisão de código (2026-12-04):
  - **Desfazer por campo.** O registro guarda o valor de antes e o de depois. Cada campo só volta se ainda
    estiver como a subida deixou. Listas de itens com id (poderes) e objetos (atributos, perícias) são
    desfeitos item a item, e o que veio depois (um poder dado depois, contadores de uso) fica.
  - **Conflitos.** Quando um campo mudou de outro jeito depois da subida, o servidor responde 409 com a
    lista dos campos. O mestre confirma, e aí esses campos voltam ao valor de antes (`force`).
  - **Campos de estado de jogo** (condições, efeitos de cena, PV/PE temporários, lesões, interlúdio pendente…)
    nunca entram no desfazer.
  - **Barras de vital.** O máximo volta, e o valor atual só é limitado a ele: `min(atual, máximo antigo)`.
    Desfazer nunca derruba o personagem.
  - **Fichas abertas antes do desfazer.** O desfazer incrementa `sheetData.progressionRev`. Um save com
    `progressionRev` menor que o salvo é recusado com 409, e a ficha recarrega. Sem isso, uma ficha
    desatualizada traria a evolução de volta e gastaria a liberação devolvida.
  - **A liberação guarda o modo** (`mode`) e deixa de valer se a mesa mudar de modo (ex.: ligar "NEX e
    Nível separados").
  - **Conceder ou revogar** manda só as mudanças por personagem. O servidor mescla com o mapa atual dentro
    de uma transação.
  - **Sair da mesa** apaga a liberação e o histórico do personagem.

## Deixado para quem implementa
- Onde exatamente o painel entra no `DMScreen` (aba ou diálogo) e o visual, seguindo o `DESIGN.md`.
- Nome e formato dos eventos de socket.
