# TotalRPG

Aplicação web para acompanhar sessões de RPG de mesa. Cada jogador usa a própria ficha no celular, o mestre controla a campanha por um escudo no computador e uma terceira tela, pensada para a TV, mostra cenas e imagens para o grupo. As três telas se comunicam por Socket.IO, então dano, cura, itens entregues e mudanças de cena aparecem para todos sem recarregar a página.

O sistema mais completo é Ordem Paranormal, incluindo o suplemento *Sobrevivendo ao Horror*. Tormenta 20 tem ficha própria e Duna tem suporte inicial.

![Node.js](https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)
![Licença](https://img.shields.io/badge/licen%C3%A7a-AGPL--3.0-blue)

## Sumário

- [Funcionalidades](#funcionalidades)
- [Sistemas de jogo](#sistemas-de-jogo)
- [Stack](#stack)
- [Arquitetura](#arquitetura)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Instalação e execução local](#instalação-e-execução-local)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Comandos](#comandos)
- [Texto dos livros (content packs)](#texto-dos-livros-content-packs)
- [Deploy com Docker](#deploy-com-docker)
- [Testes](#testes)
- [Contribuição](#contribuição)
- [Licença](#licença)

## Funcionalidades

### Ficha do jogador

A criação de personagem segue um assistente em etapas: origem, classe, trilha, atributos e perícias. Ele aplica os pré-requisitos do livro; uma trilha que exige uma perícia não treinada fica bloqueada.

Na ficha, PV, PE e Sanidade (ou PV e PM, no Tormenta 20) são calculados pelo motor de regras a partir de atributos, classe e NEX. A ficha também controla valores temporários, condições ativas e o estado *Morrendo*, com a contagem de turnos que a regra pede.

O inventário calcula carga e permite personalizar itens. Itens amaldiçoados, catalisadores ritualísticos e a criação de itens em campo do *Sobrevivendo ao Horror* têm ações próprias. Rituais descontam o custo em PE ao serem conjurados, e os poderes de classe, gerais e paranormais aparecem separados por tipo.

Os dados são rolados no servidor, e o navegador anima um dado 3D até a face sorteada. Em aparelhos com pouca capacidade gráfica, ou com a opção de movimento reduzido ligada no sistema, a animação usa dados 2D.

### Escudo do mestre

O escudo mostra os vitais de todos os personagens da campanha e permite aplicar dano e cura, pedir iniciativa a personagens específicos ou registrá-la à mão, e encerrar a cena. Encerrar a cena zera os efeitos de cena, os vitais temporários e os turnos de *Morrendo*.

A progressão é liberada pelo mestre: ele concede NEX ou patente, pode desfazer uma concessão e pode abrir o modo de edição livre, que guarda uma cópia da ficha para restaurá-la depois.

Cada campanha tem permissões configuráveis: travar todas as fichas, permitir ou não que o jogador edite vitais, inventário, habilidades e atributos, liberar trocas entre jogadores e escolher quais livros valem naquela mesa. Com um suplemento desativado, as opções dele somem do assistente de criação e da tela de evolução.

O escudo também reúne o bestiário (criaturas do livro e criaturas criadas pelo mestre, com imagem), um gerenciador de saques e mercadores que entrega itens direto na ficha do jogador, notas e post-its que podem ser compartilhados com a mesa, as tabelas de cena do *Sobrevivendo ao Horror* e um registro de atividade da sessão.

### Monitor da mesa

É uma página aberta em outro monitor ou na TV, controlada pelo escudo. Ela exibe cenas, imagens e camadas de atmosfera ligadas aos elementos do Ordem Paranormal. O escudo mostra uma prévia do que está no ar.

### Administração da plataforma

O painel de administração lista os usuários e quem está conectado (com a opção de desconectar uma sessão), mostra o uso de memória do servidor, mantém um registro de eventos e importa content packs com o texto dos livros. Contas definidas em `ADMIN_USERNAME` ou `ADMIN_EMAIL` recebem o papel de administrador ao entrar.

## Sistemas de jogo

| Sistema | Estado |
|---|---|
| Ordem Paranormal, livro básico | Ficha, assistente, rituais, trilhas, bestiário e regras de *Morrendo* |
| *Sobrevivendo ao Horror* | As 9 trilhas novas, poderes gerais e paranormais, itens amaldiçoados, ferimentos, regras opcionais e de série |
| Tormenta 20, edição Jogo do Ano | Ficha com PV, PM e modificadores |
| Duna (2d20) | Criação de campanha e personagem; sem ficha dedicada |

## Stack

- **Front-end:** React 18, Vite 6, Tailwind CSS 4, Three.js com React Three Fiber para os dados 3D, Socket.IO Client.
- **Back-end:** Node.js 22, Express 5, Socket.IO 4, Prisma 6 com SQLite, autenticação por JWT com senhas em bcrypt.
- **Regras:** pacote TypeScript compartilhado entre front e back.
- **Monorepo:** pnpm workspaces.
- **Deploy:** imagem Docker única.

## Arquitetura

```mermaid
flowchart LR
    W["apps/web<br/>React + Vite"]
    A["apps/server<br/>Express + Socket.IO"]
    DB[("SQLite (WAL)")]
    D["data/<br/>uploads e packs"]
    S["packages/shared<br/>motor de regras"]

    W -- "REST /api" --> A
    W <-- "Socket.IO, uma sala por campanha" --> A
    A -- Prisma --> DB
    A --> D
    S -.-> W
    S -.-> A
```

Fórmulas, tabelas de progressão, rolagens e validações ficam em `packages/shared`. O navegador e o servidor importam o mesmo código, o que evita que a ficha do jogador e o escudo do mestre calculem valores diferentes para a mesma regra.

O resultado de cada rolagem é gerado no servidor e repassado à mesa. O cliente só anima o dado até a face recebida.

Em produção, um único processo Node atende a API, o Socket.IO e os arquivos do front-end compilado. As respostas saem com compressão brotli ou gzip, e os arquivos de `/assets` (que têm hash no nome) recebem cache de um ano. A página inicial carrega só o necessário para ela; as telas de quem já entrou na conta são baixadas sob demanda.

O banco é SQLite em modo WAL com uma conexão por processo. Ao iniciar, o servidor aplica `journal_mode = WAL`, `busy_timeout = 5000`, `synchronous = NORMAL` e `foreign_keys = ON`. Banco, uploads e packs ficam na mesma pasta de dados, e o backup é uma cópia dela.

## Estrutura do repositório

```text
totalrpg/
├── apps/
│   ├── server/
│   │   ├── prisma/schema.prisma   # User, Campaign, CampaignInvite, Character, CompendiumEntry, SystemSkill
│   │   └── src/
│   │       ├── routes/            # auth, campaigns, characters, compendium, admin, uploads, contentPack
│   │       ├── middlewares/       # verificação do JWT
│   │       └── index.ts           # HTTP, eventos Socket.IO e entrega do front-end compilado
│   └── web/
│       └── src/
│           ├── components/
│           │   ├── sheets/        # fichas de Ordem Paranormal, Sobrevivendo ao Horror e Tormenta 20
│           │   ├── dm/            # escudo do mestre
│           │   ├── monitor/       # tela da TV
│           │   ├── dice/          # dados 3D e 2D
│           │   └── ui/            # componentes de interface reutilizados
│           ├── services/api.ts    # cliente HTTP
│           └── config.ts          # endereço da API
├── packages/shared/src/           # regras, dados dos sistemas e testes
├── data/packs/                    # content packs locais
├── docker/docker-compose.prod.yml
├── Dockerfile
└── .env.example
```

## Instalação e execução local

### Pré-requisitos

| Ferramenta | Versão | Como conferir |
|---|---|---|
| Node.js | 22 ou mais recente | `node -v` |
| pnpm | 10 ou mais recente | `pnpm -v` |
| Git | qualquer versão recente | `git --version` |

Se o pnpm não estiver instalado, a forma mais direta é pelo Corepack, que já vem com o Node:

```bash
corepack enable
corepack prepare pnpm@latest --activate
```

Também funciona `npm install -g pnpm`.

Não é preciso instalar um servidor de banco de dados. O SQLite grava num arquivo dentro do projeto.

### 1. Baixar o código e instalar as dependências

```bash
git clone https://github.com/Rafael-R74/totalrpg.git
cd totalrpg
pnpm install
```

O `pnpm install` na raiz instala as dependências dos três pacotes (`apps/web`, `apps/server` e `packages/shared`) e liga o pacote de regras aos outros dois. Não rode `npm install` dentro das subpastas: o projeto depende do workspace do pnpm.

### 2. Configurar o servidor

O servidor lê as variáveis de `apps/server/.env`. Crie esse arquivo com o conteúdo abaixo:

```env
DATABASE_URL="file:./dev.db"
JWT_SECRET="troque-por-um-texto-longo-qualquer"
```

No Linux, macOS ou Git Bash:

```bash
printf 'DATABASE_URL="file:./dev.db"\nJWT_SECRET="troque-por-um-texto-longo-qualquer"\n' > apps/server/.env
```

No PowerShell:

```powershell
Set-Content -Path apps/server/.env -Encoding utf8 -Value 'DATABASE_URL="file:./dev.db"', 'JWT_SECRET="troque-por-um-texto-longo-qualquer"'
```

O caminho em `DATABASE_URL` é relativo à pasta do schema, então o banco fica em `apps/server/prisma/dev.db`. Esse arquivo e o `.env` estão no `.gitignore`.

Fora de produção o `JWT_SECRET` é opcional: sem ele, o servidor usa um valor fixo de desenvolvimento. Defini-lo evita que os logins deixem de valer quando você trocar de configuração.

### 3. Criar o banco

```bash
pnpm --filter @totalrpg/server db:push
```

O comando cria as tabelas descritas em `apps/server/prisma/schema.prisma` e gera o Prisma Client. Rode de novo sempre que o schema mudar; o Prisma avisa antes de qualquer alteração que apague dados.

### 4. Subir em modo de desenvolvimento

```bash
pnpm dev
```

Esse comando sobe dois processos em paralelo:

| Processo | Endereço | Recarga |
|---|---|---|
| Front-end (Vite) | http://localhost:5173 | atualiza o navegador ao salvar |
| API e Socket.IO | http://localhost:3333 | reinicia o servidor ao salvar |

Abra http://localhost:5173. O Vite encaminha as chamadas de `/api` e `/uploads` para a porta 3333. O pacote `shared` não tem processo próprio: as alterações nele são lidas pelos outros dois.

### 5. Primeiro acesso

1. Crie uma conta na tela inicial.
2. Para ter acesso ao painel de administração, coloque seu usuário em `ADMIN_USERNAME` (ou seu e-mail em `ADMIN_EMAIL`) no `apps/server/.env`, reinicie o `pnpm dev` e entre de novo.
3. Crie uma campanha, escolha o sistema e os livros permitidos e copie o código de convite.
4. Para testar a mesa sozinho, abra uma janela anônima, crie uma segunda conta e entre na campanha pelo código.

### Testar no celular pela rede local

Em desenvolvimento, o front-end procura a API em `localhost:3333`. No celular, `localhost` é o próprio aparelho, então a ficha não conecta. A forma mais simples de testar em outros aparelhos é compilar o front-end e deixar o servidor entregar tudo pela porta 3333:

```bash
pnpm build
pnpm --filter @totalrpg/server start
```

Descubra o IP do computador na rede (`ipconfig` no Windows, `ip addr` no Linux, `ipconfig getifaddr en0` no macOS) e abra `http://SEU_IP:3333` no celular. O servidor escuta em `0.0.0.0`. No Windows, o firewall pode pedir permissão para o Node na primeira vez.

Enquanto existir `apps/web/dist`, o servidor da porta 3333 entrega essa versão compilada. Para voltar a usar só o Vite, apague a pasta ou acesse pela porta 5173.

### Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| `Environment variable not found: DATABASE_URL` | Falta o `apps/server/.env` | Refaça o passo 2 |
| `The table ... does not exist` | O banco não foi criado ou o schema mudou | `pnpm --filter @totalrpg/server db:push` |
| `EADDRINUSE` na porta 3333 ou 5173 | Outro processo usa a porta | Encerre o processo ou mude `PORT` |
| O front abre, mas login e campanhas não respondem | O servidor não subiu | Veja o terminal do `pnpm dev`; o erro do servidor aparece com o prefixo `apps/server` |
| `FATAL: Em produção ... JWT_SECRET forte` | `NODE_ENV=production` sem uma chave de 16 caracteres ou mais | Defina `JWT_SECRET` |

## Variáveis de ambiente

### Servidor

| Variável | Obrigatória | Padrão | Uso |
|---|---|---|---|
| `DATABASE_URL` | sim | | Caminho do SQLite, como `file:./dev.db`. Se faltar `connection_limit`, o servidor acrescenta `connection_limit=1`. |
| `JWT_SECRET` | em produção | valor fixo de desenvolvimento | Assina os tokens de login. Com `NODE_ENV=production`, o servidor não inicia sem uma chave de pelo menos 16 caracteres. Para gerar: `openssl rand -hex 32`. |
| `NODE_ENV` | não | | `production` ativa a validação do `JWT_SECRET`. |
| `PORT` | não | `3333` | Porta HTTP. |
| `CORS_ORIGIN` | não | `*` | Origens aceitas, separadas por vírgula. Em produção, use o domínio público. |
| `DATA_DIR` | não | | Pasta de dados persistentes. Uploads ficam em `DATA_DIR/uploads` e packs em `DATA_DIR/packs`. Sem ela, uploads vão para `apps/server/uploads` e packs são lidos de `data/packs`. |
| `WEB_DIST_DIR` | não | `apps/web/dist` | Pasta do front-end compilado. |
| `ADMIN_USERNAME` | não | | Usuários que viram administradores, separados por vírgula. |
| `ADMIN_EMAIL` | não | | E-mails que viram administradores, separados por vírgula. |
| `MEMORY_LIMIT_MB` | não | `1024` | Limite de memória exibido como referência no painel de administração. |
| `TZ` | não | fuso do sistema | Fuso usado nos horários do registro de atividade. |

O arquivo `.env.example` na raiz tem os valores de produção usados pelo Docker.

### Front-end

| Variável | Uso |
|---|---|
| `VITE_API_URL` | Endereço da API quando ela fica em outro domínio. Sem ela, o front usa `http://localhost:3333` em desenvolvimento e o próprio domínio no build de produção. Vai em `apps/web/.env.local`. |

## Comandos

Todos rodam a partir da raiz do repositório.

| Comando | Efeito |
|---|---|
| `pnpm dev` | Sobe front-end e servidor com recarga automática. |
| `pnpm build` | Verifica os tipos dos três pacotes e gera `apps/web/dist`. |
| `pnpm --filter @totalrpg/server start` | Inicia o servidor sem recarga. Se `apps/web/dist` existir, entrega o front-end também. |
| `pnpm --filter @totalrpg/server db:push` | Aplica o `schema.prisma` ao banco. |
| `pnpm --filter @totalrpg/server db:studio` | Abre o Prisma Studio para ver e editar os dados. |
| `pnpm --filter @totalrpg/shared test` | Roda os testes do motor de regras. |

## Texto dos livros (content packs)

O repositório não contém o texto dos livros. O código guarda as regras (fórmulas de PV, PE, PM e Sanidade, progressão por NEX e nível, modificadores, rolagens), os dados estruturais de classes, trilhas, origens, perícias, equipamentos e rituais, e a página do livro onde cada item está descrito.

As descrições completas entram por content packs, arquivos JSON que ficam só na máquina ou no servidor de quem joga. Há dois jeitos de carregar um:

- Salvar o arquivo em `data/packs/` com o final `.local.json` ou `.pack.json`. Esses nomes estão no `.gitignore`.
- Importar pelo painel de administração. O pack é gravado na pasta de packs e aplicado sem reiniciar o servidor. Vários packs podem ficar carregados ao mesmo tempo, como o livro básico e o suplemento; importar de novo um pack com o mesmo `name` substitui só ele.

O formato está em [`data/packs/content-pack.example.json`](data/packs/content-pack.example.json) e as regras de carregamento em [`data/packs/README.md`](data/packs/README.md).

## Deploy com Docker

O `Dockerfile` compila tudo num estágio de build e copia para a imagem final só o necessário para rodar. Ao iniciar, o container cria as pastas `uploads` e `packs`, aplica o schema ao banco com `prisma db push` e sobe o servidor na porta interna 3333. Mudanças no `schema.prisma` chegam ao banco no próximo deploy sem passo manual.

1. Crie o `.env` a partir do exemplo e preencha pelo menos `JWT_SECRET` e `CORS_ORIGIN`:

   ```bash
   cp .env.example .env
   ```

2. Construa a imagem e suba o container:

   ```bash
   docker compose -f docker/docker-compose.prod.yml --env-file .env up -d --build
   ```

3. Os dados persistentes (banco com os arquivos `-wal` e `-shm`, uploads e packs) ficam em `docker/data`, montada em `/app/data`. Para backup, pare o container e copie essa pasta.

O compose não publica portas no host. Ele foi escrito para rodar atrás de um proxy reverso com HTTPS (Nginx, Nginx Proxy Manager, Caddy ou Traefik) na mesma rede Docker, apontando para `totalrpg-app:3333`. O proxy precisa aceitar WebSocket, que o Socket.IO usa. Para testar sem proxy, acrescente ao serviço `totalrpg-app`:

```yaml
    ports:
      - "3333:3333"
```

O container tem limite de 1 GB de memória. Para atualizar, envie o código novo e rode o mesmo `docker compose ... up -d --build`.

## Testes

Os testes cobrem a concessão de progressão e o modo de edição livre, ambos em `packages/shared`. Eles usam o test runner nativo do Node, executado pelo `tsx`:

```bash
pnpm --filter @totalrpg/shared test
```

`pnpm build` faz a checagem de tipos dos três pacotes e deve passar antes de qualquer pull request.

## Contribuição

1. Crie uma branch a partir de `main`.
2. Regra de jogo vai em `packages/shared`, para que ficha e escudo usem o mesmo cálculo.
3. Não inclua texto dos livros em arquivos versionados. Use a referência de página ou um content pack local.
4. Mensagens de commit seguem o [Conventional Commits](https://www.conventionalcommits.org/pt-br/): `feat:`, `fix:`, `perf:`, `docs:` e assim por diante.
5. Antes de abrir o pull request, rode `pnpm build` e os testes, e descreva na PR o que mudou e como testar.

## Licença

O código é distribuído sob a [GNU Affero General Public License v3.0](LICENSE). Você pode usar, modificar e redistribuir o projeto, inclusive hospedá-lo para outras pessoas. Quem colocar no ar uma versão modificada precisa disponibilizar o código-fonte dessa versão aos usuários do serviço, sob a mesma licença.

A licença vale para o código deste repositório. Ordem Paranormal, *Sobrevivendo ao Horror*, Tormenta 20 e Duna, com seus nomes e textos, pertencem aos respectivos autores e editoras. O TotalRPG não tem vínculo com eles e não distribui o conteúdo dos livros.
