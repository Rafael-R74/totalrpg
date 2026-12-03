# Content Packs Locais — Arquitetura BYOC (*Bring Your Own Content*)

Para respeitar os direitos autorais das editoras e manter este repositório público seguro, o código-fonte do **TotalRPG** contém apenas:

- O **motor de regras** (fórmulas de PV/PE/PM/SAN, escalonamento de NEX/Nível, modificadores numéricos, rolagem de dados e validações).
- A **estrutura e metadados** de classes, trilhas, origens, perícias, equipamentos e rituais.
- **Referências de consulta** ao livro de regras no lugar de textos descritivos literais.

## Como usar textos completos na sua mesa pessoal

1. Crie ou obtenha seu pacote JSON local seguindo o formato de [content-pack.example.json](./content-pack.example.json).
2. Salve o arquivo nesta pasta com o sufixo `.local.json` ou `.pack.json` (por exemplo, `ordem-v1.3.local.json`) — esses arquivos são **automaticamente ignorados pelo Git** (`.gitignore`).
3. Você também pode importar o arquivo diretamente pela interface web no **Painel Admin** (`Importar Content Pack (.json)`), que salva cada pack em um arquivo próprio, nomeado a partir do campo `name` (por exemplo, `data/packs/imported-sobrevivendo-ao-horror-v1-3.local.json`), e aplica imediatamente em memória e no banco de dados local. Importar o livro base e o suplemento mantém os dois carregados; reimportar um pack com o mesmo `name` substitui apenas ele. O arquivo antigo `imported.local.json` continua sendo lido e é removido quando o mesmo pack é reimportado.
4. Só são carregados como pack os `.json` da pasta que contêm ao menos uma seção de conteúdo (`compendium`, `rituals`, `origins` etc.); outros arquivos locais da pasta são ignorados.
