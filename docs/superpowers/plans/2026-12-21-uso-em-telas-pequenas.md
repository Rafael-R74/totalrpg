# Uso em telas pequenas — plano de implementação

> **Para quem executa:** usar superpowers:subagent-driven-development ou superpowers:executing-plans, tarefa por tarefa.

**Objetivo:** criar, evoluir e jogar com um personagem no celular sem texto cortado, botão que parece morto ou
escolha gravada sem o jogador ter feito.

**Arquitetura:** regras puras em `packages/shared/src/assistantSteps.ts`; três peças de interface reutilizáveis
(`ExpandableText`, `ChoiceCard`, `usePagedItems`); a evolução de NEX passa a usar o `Dialog` do sistema, uma escolha por
etapa. Ajustes de tamanho de texto e toque ficam em `index.css`, valendo para o sistema todo.

**Tecnologias:** React, Tailwind 4, TypeScript. Nenhuma dependência nova.

**Spec:** este arquivo. "Problemas" e "Decisões" fazem o papel dela.

## Problemas (medidos na auditoria de 2026-12-21)

| # | Problema | Tarefa |
|---|---|---|
| P1 | Evolução grava atributo e afinidade pré-marcados, sem escolha do jogador | 1 |
| P2 | Erro do "Continuar" aparece fora da vista | 4 |
| P3 | **Descrições cortadas nos assistentes** | 3, 5, 7, 8 |
| P4 | Listas com rolagem interna prendem o dedo | 3, 5, 7, 8 |
| P5 | Evolução: área útil de 56% (375×812), 36% (320×568) e 37% (812×375) | 2, 6 |
| P6 | Texto abaixo de 12 px, campos abaixo de 16 px (zoom no iPhone), toques abaixo de 44 px | 2 |
| P7 | Criação permite sobrar ponto e perícia sem aviso; o X descarta tudo; não abre a ficha no fim | 4 |
| P8 | Nome da perícia some na edição | 9 |
| P9 | Abas da ficha a ~4.400 px; Rituais com 11,5 telas; Bestiário com 67 | 10, 11 |
| P10 | Botões ±PV do escudo com 20×17 px | 11 |
| P11 | Total do dado fora da tela deitado; post-it só funciona com mouse | 12 |

**As quatro causas de P3:**
1. Janelas de 160 a 320 px (`max-h-*`) menores que um único cartão: trilhas, poderes e rituais da evolução.
2. `line-clamp-2/3` sem jeito de abrir: poderes da criação, promoção por patente, estágios do Sobrevivente, inventário.
3. Texto só em `title`, que não existe no toque: poderes de trilha de 40%, 65% e 99% (`SheetContainer.tsx:8284`).
4. Listas suspensas que cortam ou omitem: poder do Cultista (95 letras), item do Engenheiro (75) e a **trilha na criação,
   que mostra só o nome** (`CharacterWizardModal.tsx:2513`).

## Decisões
- Descrição longa mostra 3 linhas e o botão **"Ler tudo"** / **"Recolher"**. O botão só aparece se o texto não couber.
- Ler nunca seleciona, e opção bloqueada também pode ser lida.
- Nenhuma lista dos assistentes rola por dentro, em nenhum tamanho de tela. Vêm 12 itens e **"Mostrar mais (N)"**.
- A evolução vira passo a passo também no computador: uma tela por escolha e uma etapa final **"Conferir"**.
- Atributo e afinidade começam vazios. Exceção: Monstruoso e quem já tem afinidade na ficha.
- Ponto, perícia ou poder sobrando **avisa, mas não impede** (há mesas que deixam para depois).

## Restrições globais
- Tudo em pt-BR; sem emojis novos.
- Abaixo de 1024 px: texto mínimo de 12 px. Em toque: alvo mínimo de 44 px e campos com 16 px.
- Regras do jogo, servidor e formato da ficha não mudam.
- Trabalhar numa ramificação. Os 9 arquivos hoje alterados e não gravados são do usuário: não editar nem incluir em commit.
- Testar sempre numa cópia do banco, nunca no banco real.

## Foco da revisão
1. Texto muito longo vindo de pacote de conteúdo (2.000+ letras): abre inteiro, sem rolagem interna (tarefa 3).
2. Voltar e trocar INT por outro atributo depois de escolher as perícias: as excedentes saem da seleção (tarefa 6).
3. Idoso com INT e PRE no máximo: nenhum atributo pode subir e a evolução não pode travar (tarefa 1).
4. Item escolhido fora dos 12 visíveis ou escondido pelo filtro: continua aparecendo como escolhido (tarefa 3).
5. Personagem criado a partir de um convite: volta ao convite, não abre a ficha (tarefa 4).
6. Girar o celular no meio do assistente: mantém etapa e escolhas (tarefa 6).

---

## Etapa A — Base

### Tarefa 1. Evolução sem escolha pré-marcada (P1)
**Arquivos:** criar `packages/shared/src/assistantSteps.ts` e `assistantSteps.test.ts`; exportar em `index.ts`; incluir o
teste no script `test` do pacote; alterar `SheetContainer.tsx` (711, 5067–5074, 5165–5180, 5254, 8018, 8851).

**Produz:** `type AttrKey = 'agi'|'for'|'int'|'pre'|'vig'`;
`attributesThatCanIncrease(attrs: Record<AttrKey, number>, cap: (k: AttrKey) => number, blocked: (k: AttrKey) => boolean): AttrKey[]`

- [ ] Teste que falha:
```ts
const at = (n: number) => ({ agi: n, for: n, int: n, pre: n, vig: n });
assert.deepEqual(attributesThatCanIncrease(at(5), () => 5, () => false), []);
assert.deepEqual(attributesThatCanIncrease({ ...at(1), int: 5, pre: 5 }, () => 5, (k) => ['agi','for','vig'].includes(k)), []);
assert.deepEqual(attributesThatCanIncrease({ ...at(5), vig: 4 }, () => 5, () => false), ['vig']);
```
- [ ] Implementar e rodar `pnpm --filter @totalrpg/shared test`: tudo passa.
- [ ] `evoAttrKey` vira `AttrKey | null` e começa `null`. Pendência nova: "Escolher o atributo que vai aumentar", só quando a
  lista acima não for vazia. Sem escolha possível, confirmar não altera atributo.
- [ ] `evoAffinity` começa com `monstroEl || rawSheet.affinity || ''`. A pendência de afinidade já existente passa a valer.
- [ ] No navegador: em 15→20% e 45→50%, Confirmar fica desligado até escolher. Commit.

### Tarefa 2. Texto, campos, toque e tela deitada (P5, P6)
**Arquivos:** `apps/web/src/index.css`, `components/ui/Dialog.tsx`, `components/ui/ContentSourceFilterBar.tsx`.

**Produz:** classe `trpg-tap` (em `pointer: coarse`, `min-height` e `min-width` de 44px).

- [ ] Abaixo de 1024 px: `--text-xs: 12px`, e `.text-[9px]`, `.text-[10px]`, `.text-[11px]` com 12px. São 840 usos; uma regra
  só resolve, sem editar os arquivos.
- [ ] Em `pointer: coarse`: `input`, `select` e `textarea` com 16px, preservando os 7 que já usam `text-lg` ou maior.
- [ ] Em `max-height: 480px`: `.trpg-dialog` ocupa `100dvh` sem margem; título em 1 linha de 1rem; cabeçalho e rodapé com
  0,5rem de respiro.
- [ ] `trpg-tap` nos filtros de fonte.
- [ ] Conferir em 320, 375, 768 e 812×375: ficha, escudo, bestiário e painel inicial sem rolagem lateral nem etiqueta
  sobreposta. Commit.

### Tarefa 3. Peças de leitura e lista (P3, P4)
**Arquivos:** criar `components/ui/ExpandableText.tsx`, `components/ui/ChoiceCard.tsx`, `components/ui/usePagedItems.ts`.

**Produz:**
- `ExpandableText({ text, lines = 3, className }: { text: string; lines?: 2|3|4; className?: string })`: mede o corte com
  `ResizeObserver`; texto em `text-sm`; botão com `aria-expanded` e `trpg-tap`.
- `ChoiceCard({ title, badges, meta, description, selected, disabled, disabledReason, onSelect, children })`: o cartão inteiro
  seleciona por um botão sobreposto com `aria-pressed`; "Ler tudo" e `children` ficam acima dele. Nunca botão dentro de botão.
- `usePagedItems<T>(items: T[], opts: { pageSize?: number; resetKey: string; isSelected?: (i: T) => boolean })`:
  `{ visible: T[]; hiddenCount: number; showMore(): void }`. Volta a 12 quando `resetKey` muda. O selecionado entra em
  `visible` mesmo fora da página.

- [ ] A parte pura fica em `pageItems(items, count, isSelected)`, em `assistantSteps.ts`. Teste: 30 itens, 12 visíveis e o 20º
  selecionado devolve 13 itens, com o 20º no fim; 5 itens devolvem 5.
- [ ] Criar as três peças. Texto de 2.000 letras abre inteiro; texto curto não mostra botão. Commit.

## Etapa B — Criação

### Tarefa 4. Avisos, saída e fim (P2, P7)
**Arquivos:** `CharacterWizardModal.tsx`, `Dashboard.tsx` (416), `assistantSteps.ts`.

**Produz:** `creationWarnings(i: { attributePoints: number; skillsLeft: number; powersLeft: number }): string[]`

- [ ] Teste: `{4, 2, 0}` devolve `['Sobraram 4 pontos de atributo', 'Faltam 2 perícias livres']`; `{1, 1, 1}` usa o singular nos
  três; `{0, 0, 0}` devolve `[]`; valor negativo conta como zero.
- [ ] O erro passa a aparecer logo acima do rodapé, com `role="alert"`, até ser corrigido ou a etapa mudar. Sai do topo.
- [ ] Ao tocar em "Criar personagem" com sobras: listar os avisos com **"Revisar"** (padrão) e **"Criar assim mesmo"**.
- [ ] X e Cancelar pedem confirmação se houver nome, retrato ou etapa acima de 1: "Descartar este personagem? O que você
  preencheu será perdido."
- [ ] Ao terminar, abrir a ficha criada pelo mesmo caminho que o painel usa ao tocar num personagem. Exceção: se a criação
  começou pelo convite de uma mesa, continua voltando ao convite com o personagem já escolhido, como hoje.
- [ ] Pontos restantes fixos no topo do passo 2; botões − e + com `trpg-tap`. Commit.

### Tarefa 5. Listas e descrições da criação (P3, P4)
**Arquivos:** `CharacterWizardModal.tsx` (1506, 1624, 1644, 1919, 2513, 2704, 2804, 3035, 3526).

- [ ] Origens, poderes, rituais e equipamentos: `usePagedItems` + `ExpandableText`, sem `max-h` nem `line-clamp`. Origens,
  poderes e rituais usam `ChoiceCard`.
- [ ] Trilha e versatilidade: a lista suspensa vira `ChoiceCard` com descrição e os poderes de 10, 40, 65 e 99%.
- [ ] Cultista e Engenheiro: a lista mostra só o nome; abaixo, a descrição completa do escolhido.
- [ ] Classes: descrição em `ExpandableText`, com PV, PE e SAN sempre visíveis.
- [ ] Criar um Ocultista de NEX 5% e um de NEX 50% em 375 px. Commit.

## Etapa C — Evolução

### Tarefa 6. Evolução passo a passo (P5)
**Arquivos:** `SheetContainer.tsx` (5042–5225 e 7965–9175), `assistantSteps.ts`.

**Produz:** `type EvoStepId = 'trilha'|'poder'|'atributo'|'treinamento'|'afinidade'|'ritual'|'conferir'`;
`evolutionSteps(i: { trail: boolean; power: boolean; attribute: boolean; training: boolean; affinity: boolean; ritual: boolean }): EvoStepId[]`

- [ ] Teste: a ordem é a do tipo; tudo falso devolve `['conferir']`; NEX 50 de Ocultista devolve
  `['poder','atributo','afinidade','ritual','conferir']`.
- [ ] `getNexEvolutionMissingSteps` passa a devolver `{ step: EvoStepId; text: string }[]`. Elemento e alterações do Monstruoso
  ficam em `trilha`; os subseletores (Treinamento, Aprender Ritual, Expansão), em `poder`.
- [ ] Trocar o contêiner por `Dialog` `size="lg"`: título "NEX 45% → 50%", barra de etapas igual à da criação, rodapé Voltar /
  Continuar. Continuar fica ligado; com pendência, mostra o texto acima do rodapé.
- [ ] "Conferir" lista cada escolha com atalho para trocar, mais o ganho de PV, PE e SAN, e tem o botão "Confirmar evolução".
- [ ] Trocar o atributo corta `evoUpgradeSkills` no novo limite.
- [ ] Atributos com nome inteiro ("Agilidade 1 → 2"), uma coluna no celular e cinco a partir de 640 px.
- [ ] Área útil mínima: 600 px em 375×812, 340 em 320×568, 200 em 812×375. Girar mantém etapa e escolhas. Commit.

### Tarefa 7. Listas e descrições da evolução (P3, P4)
**Arquivos:** `SheetContainer.tsx` (8230, 8284, 8466, 8542, 8668, 9067 e os subseletores de `poder`).

- [ ] Trilhas, poderes, versatilidade e rituais: `ChoiceCard` + `usePagedItems`, sem `max-h`.
- [ ] Poderes futuros da trilha saem do `title` e viram a lista "Ver poderes de 40%, 65% e 99%", com descrição.
- [ ] Evoluir um Ocultista de 5 a 55% e um Combatente de 5 a 20% em 375 px, passando por Transcender uma vez. Commit.

### Tarefa 8. Promoção por patente e estágios (P3, P4)
**Arquivos:** `SahPatentPromotionModal.tsx` (885, 965, 988, 1039, 1069, 1152, 1172), `SahSurvivorModals.tsx` (532, 555, 841, 954),
`SahEspecialistaPowers.tsx` (512), `SahTrilhasControls.tsx` (759).

- [ ] Mesmas peças; remover `line-clamp` e `max-h`. Tirar `truncate` do nome do poder (1055).
- [ ] Promover um agente e avançar um estágio de Sobrevivente em 375 px. Commit.

## Etapa D — Ficha e mestre

### Tarefa 9. Nome das perícias (P8)
**Arquivo:** `OrdemSheet.tsx` (2595–2800).
- [ ] Abaixo de 1024 px, grau e bônus vão para uma segunda linha; o nome quebra em vez de cortar. Conferir todas as perícias em
  320, 375 e 768 com edição ligada. Commit.

### Tarefa 10. Chegar às abas e ler a ficha (P3, P9)
**Arquivos:** `SheetContainer.tsx` (5844 e 9636), `SheetExtras.tsx` (378, 4884, 6867).
- [ ] Faixa fixa de vitais ganha atalhos roláveis: Perícias, Ataques, Poderes, Rituais, Inventário. O toque abre a aba e rola
  até ela. `SheetExtras` recebe `requestedTab?: { id: SubTab; nonce: number }`.
- [ ] Descrição de poder, ritual e item em `ExpandableText`.
- [ ] Rituais do personagem de teste: até 5 telas, em vez de 11,5. Commit.

### Tarefa 11. Escudo e bestiário (P9, P10)
**Arquivos:** `DMScreen.tsx` (3495–3600 e vitais/PD dos cartões), `dm/BestiaryManager.tsx` (1479).
- [ ] ±1 e ±5 com `trpg-tap`; o rótulo da barra vai para a linha de cima quando não couber.
- [ ] Bestiário com `usePagedItems` (12). Commit.

### Tarefa 12. Dado deitado e post-its (P11)
**Arquivos:** `dice/DiceStage.tsx` (159–164), `dm/NotesAndPostItsManager.tsx` (31–70, 247–250, 370–393, 428–438).
- [ ] Altura do palco limitada a `45dvh`, inclusive no mínimo de 280 px. Total visível em 812×375.
- [ ] Eventos de mouse viram `pointer`, com `setPointerCapture` e `touch-action: none` só no desenho e na alça. O post-it não
  pode sair inteiro da tela. Commit.

### Tarefa 13. Conferência final
- [ ] `pnpm --filter @totalrpg/shared test`, `tsc --noEmit` e build do web sem erro.
- [ ] Repetir a auditoria em 320×568, 375×812, 812×375, 768×1024 e 1280×800: criação e evolução completas, mais P1 a P11.
- [ ] Busca por `line-clamp` e `max-h-*` com rolagem nos arquivos das tarefas 5, 7 e 8: nada em texto de escolha.
- [ ] Atualizar o STATUS.md do cofre.

## Fora deste plano
Redesenho visual, Duna, Compêndio e Admin. O teste em iPhone e Android físicos depende do usuário.
