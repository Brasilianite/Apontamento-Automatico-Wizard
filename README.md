# Apontamento Automático

Extensão do Chrome que preenche o desempenho dos alunos na tela
**Didático → Menus Interactive → Apontamento Global** do Sponte.

## O que ela preenche

Para cada aluno da grade (alunos com falta são pulados, se você quiser):

| Coluna | Valor |
|---|---|
| F, A, L, E | Cada coluna com sua nota: Ótimo, Muito Bom, Bom, Regular ou não preencher |
| A (2ª) | On Track / Off Track / não preencher |
| E (2ª) | Muito Engajado / Engajado / Pouco Engajado / Desengajado / não preencher |

Os atalhos **Tudo Ótimo** e **Tudo Muito Bom** ajustam todas as colunas de uma vez
(Ótimo → Muito Engajado, Muito Bom → Engajado).

Por padrão ela só preenche os campos **vazios** e não mexe no que já foi lançado.

## Dois modos

- **Preencher esta tela**: preenche a grade aberta. Você confere e clica em **Salvar** no Sponte.
- **Preencher e salvar período**: escolha "De" e "Até". Para cada dia, a extensão coloca a data no filtro,
  clica em Filtrar, preenche e **salva**. Dias sem aula são pulados. Ela usa o **professor que está
  selecionado no filtro do Sponte**. Deixe a aba aberta enquanto roda (dá para fechar o popup);
  o progresso aparece no popup, e o botão **Parar** interrompe.

## Instalar para testar (sem a loja)

1. Abra `chrome://extensions` e ligue o **Modo do desenvolvedor** (canto superior direito).
2. Clique em **Carregar sem compactação** e escolha a pasta `extension/`.
3. Abra (ou recarregue) o Apontamento Global no Sponte e clique no ícone da extensão.

## Publicar na Chrome Web Store

1. Gere o pacote:
   ```powershell
   .\build.ps1
   ```
   Ele cria `dist/apontamento-automatico-<versão>.zip`.
2. No [Painel do desenvolvedor](https://chrome.google.com/webstore/devconsole), clique em **Novo item** e envie o zip.
3. Use os textos de `store/descricao.md` e o link da política de privacidade (`store/privacidade.md`, hospede em
   algum lugar público, por exemplo um Gist).
4. Em **Visibilidade**, escolha **Não listado** para só quem tiver o link conseguir instalar.
5. Para atualizar: aumente `version` em `extension/manifest.json`, rode `build.ps1` de novo e envie o zip novo.

## Como funciona (para manutenção)

- O Sponte mostra a tela dentro de um iframe de `www.sponteweb.com.br/SPDid/ApontamentoGlobal.aspx`;
  os scripts rodam só nesse endereço (`all_frames`).
- `bridge.js` roda no contexto da página e avisa quando um postback do ASP.NET termina
  (`Sys.WebForms.PageRequestManager`); também dispara o postback do Salvar.
- `content.js` acha as listas `ddlNotaF/A/L/E`, `ddlNotaA2` e `ddlNotaE2` de cada linha, muda o valor e dispara `change`
  (o select2 atualiza sozinho). O progresso do período fica em `chrome.storage.local`.
- Valores do Sponte: notas `4=Ótimo, 3=Muito Bom, 2=Bom, 1=Regular`; On Track `1=On Track, 2=Off Track`;
  engajamento `1=Muito Engajado, 2=Engajado, 3=Pouco Engajado, 4=Desengajado`.
  Se o Sponte mudar os IDs da tela, é aqui que precisa ajustar.
