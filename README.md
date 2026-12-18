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

## Notas por aluno (aba "Alunos")

Para dar a alguns alunos notas diferentes das da turma:

1. Na aba **Alunos**, digite o **nome completo** do aluno. Com a grade aberta no Sponte, os nomes aparecem como sugestão.
2. Em cada coluna escolha **Em branco**, **Igual à turma** ou uma nota específica e clique em **Adicionar aluno**.
3. Use **Editar** e **Remover** na lista para mudar depois.

- O nome é comparado sem diferenciar acentos, maiúsculas e espaços extras ("benicio marques" = "Benício Marques").
- As notas próprias valem nas abas **Um dia** e **Período** e **sempre substituem** o que estiver lançado para aquele
  aluno (inclusive "Em branco", que limpa o campo), mesmo com "Só campos vazios" ligado.
- A lista fica salva no Chrome (`chrome.storage.local`) e continua lá entre sessões, até a extensão ser removida.
  Ela é por perfil do Chrome: em outro computador é preciso cadastrar de novo.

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

### Imagens da loja

Ficam prontas em `store/imagens`, em PNG de 24 bits sem canal alfa:

| Arquivo | Campo na loja | Tamanho |
| --- | --- | --- |
| `print-1-um-dia.png`, `print-2-periodo.png`, `print-3-alunos.png` | Prints | 1280 x 800 |
| `bloco-promocional-440x280.png` | Bloco promocional pequeno | 440 x 280 |
| `letreiro-1400x560.png` | Bloco de promoção de letreiro | 1400 x 560 |

Elas são desenhadas por `store/arte/arte.html`, com o popup de verdade dentro e alunos fictícios. Depois de
mudar o popup ou a versão, gere de novo (precisa de Chrome, Python e Pillow):

```powershell
.\store\gerar-artes.ps1
```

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

## Identidade visual

- Cores e fonte iguais às do site da Brasilianite (`Brasilianite/src/styles.css`): floresta `#26352b`, lima `#a9d943`,
  oliva `#a1a60a`, light `#f0f2ac`, sand `#f2eed8`, paper `#f8f7f1`.
- Fonte **Glacial Indifference** embutida em `extension/fonts/` (licença SIL OFL, em `extension/fonts/OFL.txt`).
- O popup do Chrome tem no máximo 600 px de altura; as abas **Um dia** e **Período** cabem sem rolar.
  Quando o registro do período cresce, a rolagem acontece dentro do popup, com a barra fina da marca.
