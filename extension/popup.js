const JOB_KEY = 'apontamentoJob';
const PREFS_KEY = 'apontamentoPrefs';
// Lista de alunos com notas próprias. Fica no chrome.storage.local:
// continua salva entre sessões até a extensão ser removida.
const ALUNOS_KEY = 'apontamentoAlunos';

// Colunas da grade do Sponte e as opções de cada uma (valores do próprio Sponte)
const COLUNAS_NOTA = ['ddlNotaF', 'ddlNotaA', 'ddlNotaL', 'ddlNotaE'];
const OPCOES_NOTA = [['4', 'Ótimo'], ['3', 'Muito Bom'], ['2', 'Bom'], ['1', 'Regular'], ['', 'Não preencher']];
const TODAS_COLUNAS = [...COLUNAS_NOTA, 'ddlNotaA2', 'ddlNotaE2'];
const SIGLA = { ddlNotaF: 'F', ddlNotaA: 'A', ddlNotaL: 'L', ddlNotaE: 'E', ddlNotaA2: 'Track', ddlNotaE2: 'Engaj.' };

const el = (id) => document.getElementById(id);
const statusEl = el('status');
const logEl = el('log');

for (const id of COLUNAS_NOTA) {
  for (const [v, t] of OPCOES_NOTA) el(id).add(new Option(t, v));
  el(id).value = '4';
}
// Notas do aluno: "Em branco" (0), "Igual à turma" ou uma nota
for (const sel of document.querySelectorAll('.exc-nota')) {
  for (const [v, t] of [['0', 'Em branco'], ['turma', 'Igual à turma'], ...OPCOES_NOTA.slice(0, 4)]) sel.add(new Option(t, v));
}

function setStatus(texto, tipo = '', comRecarregar = false) {
  statusEl.textContent = texto;
  statusEl.className = 'status ' + tipo;
  if (comRecarregar) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'link-recarregar';
    b.textContent = 'Recarregar página';
    b.addEventListener('click', recarregarPagina);
    statusEl.append(' ', b);
  }
}

// Versão no canto do cabeçalho
el('versao').textContent = 'v' + chrome.runtime.getManifest().version;

/**
 * Quando a extensão é instalada ou atualizada com o Sponte já aberto, a página
 * fica sem o script novo até ser recarregada. Este botão recarrega a aba ativa.
 */
async function recarregarPagina() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  await chrome.tabs.reload(tab.id);
  estadoGrade = 'erro';
  fecharSugestoes();
  setStatus('Página recarregada. Filtre a turma no Sponte e use a extensão de novo.', 'ok');
}

// ---------- Abas (Um dia / Período / Alunos) ----------

let abaAtual = 'dia';

function abrirAba(nome) {
  if (nome === abaAtual && document.body.dataset.aba) return;
  abaAtual = nome;
  document.body.dataset.aba = nome;
  for (const tab of document.querySelectorAll('.tab')) {
    tab.setAttribute('aria-selected', String(tab.dataset.tab === nome));
  }
  el('painel-dia').hidden = nome !== 'dia';
  el('painel-periodo').hidden = nome !== 'periodo';
  el('painel-alunos').hidden = nome !== 'alunos';
  setStatus('');
  if (nome === 'alunos') carregarNomesDaGrade();
}

document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', async () => {
  abrirAba(t.dataset.tab);
  await salvarPrefs();
  if (abaAtual === 'periodo') mostrarJob((await chrome.storage.local.get(JOB_KEY))[JOB_KEY]);
}));

// ---------- Opções ----------

let excecoes = []; // [{ nome, notas: { ddlNotaF: '0' | 'turma' | '4' ... } }]

function lerOpts() {
  const notas = {};
  for (const id of TODAS_COLUNAS) notas[id] = el(id).value;
  return {
    notas,
    excecoes,
    soVazios: el('soVazios').checked,
    pularFaltas: el('pularFaltas').checked,
    situacao: el('situacao').value,
  };
}

const CAMPOS_PREFS = [...TODAS_COLUNAS, 'situacao', 'de', 'ate'];
const CHECKS_PREFS = ['soVazios', 'pularFaltas', 'pularDomingo'];

async function salvarPrefs() {
  const p = {};
  for (const k of CAMPOS_PREFS) p[k] = el(k).value;
  for (const k of CHECKS_PREFS) p[k] = el(k).checked;
  p.aba = abaAtual;
  await chrome.storage.local.set({ [PREFS_KEY]: p });
}

async function carregarPrefs() {
  const p = (await chrome.storage.local.get(PREFS_KEY))[PREFS_KEY];
  if (!p) return;
  for (const k of CAMPOS_PREFS) if (p[k] !== undefined) el(k).value = p[k];
  for (const k of CHECKS_PREFS) if (p[k] !== undefined) el(k).checked = p[k];
  if (p.aba === 'periodo' || p.aba === 'alunos') abrirAba(p.aba);
}

for (const i of document.querySelectorAll('input, select')) {
  if (!i.closest('#formAluno')) i.addEventListener('change', salvarPrefs);
}

// "Tudo Ótimo" / "Tudo Muito Bom": aplica em F, A, L, E e ajusta o engajamento
document.querySelectorAll('[data-todos]').forEach((b) => b.addEventListener('click', () => {
  const v = b.dataset.todos;
  for (const id of COLUNAS_NOTA) el(id).value = v;
  el('ddlNotaA2').value = '1';
  el('ddlNotaE2').value = v === '4' ? '1' : '2'; // Ótimo → Muito Engajado, Muito Bom → Engajado
  salvarPrefs();
}));

function resumoNotas() {
  const nome = (id) => el(id).selectedOptions[0].text;
  let txt = ['F', 'A', 'L', 'E'].map((c, i) => `${c}: ${nome(COLUNAS_NOTA[i])}`).join(', ') +
    `, ${nome('ddlNotaA2')}, ${nome('ddlNotaE2')}`;
  if (excecoes.length) txt += `\n+ ${excecoes.length} aluno(s) com notas próprias`;
  return txt;
}

// ---------- Alunos com notas próprias ----------

function normalizarNome(s) {
  return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

let editando = null; // nome normalizado do aluno em edição

async function salvarExcecoes() {
  await chrome.storage.local.set({ [ALUNOS_KEY]: excecoes });
}

async function carregarExcecoes() {
  excecoes = (await chrome.storage.local.get(ALUNOS_KEY))[ALUNOS_KEY] || [];
  desenharExcecoes();
}

function textoDaNota(col, v) {
  const sel = document.querySelector(`.exc[data-col="${col}"]`);
  const op = [...sel.options].find((o) => o.value === v);
  return op ? op.text : v;
}

function resumoAluno(e) {
  const partes = TODAS_COLUNAS
    .filter((c) => e.notas[c] !== 'turma')
    .map((c) => `${SIGLA[c]}: ${textoDaNota(c, e.notas[c])}`);
  return partes.length ? partes.join(' · ') : 'Tudo igual à turma';
}

function desenharExcecoes() {
  const ul = el('listaExcecoes');
  ul.textContent = '';
  const ordenados = [...excecoes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  for (const e of ordenados) {
    const li = document.createElement('li');
    if (editando === normalizarNome(e.nome)) li.className = 'editando';
    const info = document.createElement('div');
    info.className = 'info';
    const nome = document.createElement('div');
    nome.className = 'nome';
    nome.textContent = e.nome;
    const resumo = document.createElement('div');
    resumo.className = 'resumo-notas';
    resumo.textContent = resumoAluno(e);
    info.append(nome, resumo);

    const acoes = document.createElement('div');
    acoes.className = 'acoes';
    const bEditar = document.createElement('button');
    bEditar.type = 'button';
    bEditar.className = 'icone';
    bEditar.textContent = 'Editar';
    bEditar.addEventListener('click', () => editarAluno(e));
    const bRemover = document.createElement('button');
    bRemover.type = 'button';
    bRemover.className = 'icone remover';
    bRemover.textContent = 'Remover';
    bRemover.addEventListener('click', () => removerAluno(e));
    acoes.append(bEditar, bRemover);

    li.append(info, acoes);
    ul.append(li);
  }
  el('semExcecoes').hidden = excecoes.length > 0;
  el('qtdAlunos').hidden = excecoes.length === 0;
  el('qtdAlunos').textContent = excecoes.length;
}

// Notas com que um aluno novo começa: Ótimo em F, A, L, E, On Track e Muito Engajado
const PADRAO_ALUNO = { ddlNotaF: '4', ddlNotaA: '4', ddlNotaL: '4', ddlNotaE: '4', ddlNotaA2: '1', ddlNotaE2: '1' };

function limparForm() {
  editando = null;
  el('alunoNome').value = '';
  fecharSugestoes();
  for (const sel of document.querySelectorAll('.exc')) sel.value = PADRAO_ALUNO[sel.dataset.col];
  el('btnSalvarAluno').textContent = 'Adicionar aluno';
  el('btnCancelarAluno').hidden = true;
  desenharExcecoes();
}

function editarAluno(e) {
  editando = normalizarNome(e.nome);
  el('alunoNome').value = e.nome;
  for (const sel of document.querySelectorAll('.exc')) sel.value = e.notas[sel.dataset.col] ?? 'turma';
  el('btnSalvarAluno').textContent = 'Salvar alterações';
  el('btnCancelarAluno').hidden = false;
  desenharExcecoes();
  el('alunoNome').focus();
}

async function removerAluno(e) {
  if (!confirm(`Remover as notas próprias de ${e.nome}?`)) return;
  const alvo = normalizarNome(e.nome);
  excecoes = excecoes.filter((x) => normalizarNome(x.nome) !== alvo);
  await salvarExcecoes();
  if (editando === alvo) limparForm();
  else desenharExcecoes();
  setStatus(`${e.nome} removido(a).`, 'ok');
}

el('formAluno').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  let nome = el('alunoNome').value.replace(/\s+/g, ' ').trim();
  if (!nome) return setStatus('Digite o nome completo do aluno.', 'erro');
  // Se o nome bate com um aluno da grade aberta, guarda a grafia do Sponte
  const daGrade = nomesDaGrade.find((n) => normalizarNome(n) === normalizarNome(nome));
  if (daGrade) nome = daGrade;
  if (nome.split(' ').length < 2 && !confirm(`"${nome}" parece só o primeiro nome. A extensão só reconhece o nome completo, igual ao do Sponte. Salvar assim mesmo?`)) return;
  const notas = {};
  for (const sel of document.querySelectorAll('.exc')) notas[sel.dataset.col] = sel.value;
  const chave = normalizarNome(nome);
  // Ao editar, remove o registro antigo (o nome pode ter mudado); nome repetido é substituído
  excecoes = excecoes.filter((x) => {
    const k = normalizarNome(x.nome);
    return k !== chave && k !== editando;
  });
  excecoes.push({ nome, notas });
  await salvarExcecoes();
  const eraEdicao = editando !== null;
  limparForm();
  setStatus(eraEdicao ? `Notas de ${nome} atualizadas.` : `${nome} adicionado(a).`, 'ok');
});

el('btnCancelarAluno').addEventListener('click', () => { limparForm(); setStatus(''); });

// ---------- Sugestões de nome (nomes da grade aberta no Sponte) ----------

let nomesDaGrade = [];
let estadoGrade = 'carregando'; // 'carregando' | 'ok' | 'erro'
let sugestaoAtiva = -1;
const inputNome = el('alunoNome');
const listaSug = el('sugestoes');

async function carregarNomesDaGrade() {
  estadoGrade = 'carregando';
  try {
    const r = await enviar({ type: 'listarAlunos' });
    nomesDaGrade = r.alunos || [];
    estadoGrade = 'ok';
  } catch {
    nomesDaGrade = [];
    estadoGrade = 'erro';
  }
  // Se o dropdown já estava aberto esperando os nomes, atualiza
  if (!listaSug.hidden) mostrarSugestoes();
}

const dropdown = inputNome.closest('.autocomplete');

function fecharSugestoes() {
  listaSug.hidden = true;
  listaSug.textContent = '';
  sugestaoAtiva = -1;
  dropdown.classList.remove('aberto');
  inputNome.setAttribute('aria-expanded', 'false');
}

/** Nomes do dropdown: a turma aberta no Sponte + os alunos já cadastrados. */
function nomesDoDropdown() {
  const vistos = new Set();
  const out = [];
  for (const n of [...nomesDaGrade, ...excecoes.map((e) => e.nome)]) {
    const k = normalizarNome(n);
    if (!vistos.has(k)) { vistos.add(k); out.push(n); }
  }
  return out;
}

function mostrarSugestoes() {
  const digitado = normalizarNome(inputNome.value);
  const todos = nomesDoDropdown();
  // Se o campo já tem um nome completo da lista, mostra a lista inteira
  const termo = todos.some((n) => normalizarNome(n) === digitado) ? '' : digitado;
  const achados = todos.filter((n) => normalizarNome(n).includes(termo));
  const jaCadastrados = new Set(excecoes.map((e) => normalizarNome(e.nome)));

  listaSug.textContent = '';
  sugestaoAtiva = -1;
  for (const nome of achados) {
    const li = document.createElement('li');
    li.role = 'option';
    li.title = nome;
    if (normalizarNome(nome) === digitado) li.classList.add('selecionado');
    const txt = document.createElement('span');
    txt.className = 'nome-sug';
    txt.textContent = nome;
    li.append(txt);
    if (jaCadastrados.has(normalizarNome(nome))) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = 'cadastrado';
      li.append(tag);
    }
    // mousedown (e não click) para escolher antes de o campo perder o foco
    li.addEventListener('mousedown', (ev) => { ev.preventDefault(); escolherSugestao(nome); });
    listaSug.append(li);
  }
  let aviso = '';
  if (estadoGrade === 'carregando') aviso = 'Carregando os alunos da turma…';
  else if (estadoGrade === 'erro') aviso = 'Não consegui ler a turma. Abra o Apontamento Global nesta aba; se ele já está aberto, recarregue a página e filtre a turma de novo.';
  else if (!nomesDaGrade.length) aviso = 'A grade está vazia. Filtre a turma no Sponte e abra esta lista de novo.';
  else if (!achados.length) aviso = 'Nenhum aluno da turma com esse nome. Pode digitar o nome completo mesmo assim.';
  if (aviso) {
    const li = document.createElement('li');
    li.className = 'aviso';
    li.textContent = aviso;
    if (estadoGrade === 'erro') {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'link-recarregar';
      b.textContent = 'Recarregar página';
      b.addEventListener('mousedown', (ev) => { ev.preventDefault(); recarregarPagina(); });
      li.append(' ', b);
    }
    listaSug.append(li);
  }
  listaSug.hidden = false;
  dropdown.classList.add('aberto');
  inputNome.setAttribute('aria-expanded', 'true');
}

function escolherSugestao(nome) {
  inputNome.value = nome;
  fecharSugestoes();
}

function opcoes() {
  return [...listaSug.querySelectorAll('li[role=option]')];
}

function destacar(i) {
  const itens = opcoes();
  if (!itens.length) return;
  sugestaoAtiva = (i + itens.length) % itens.length;
  itens.forEach((li, k) => li.classList.toggle('ativa', k === sugestaoAtiva));
  itens[sugestaoAtiva].scrollIntoView({ block: 'nearest' });
}

inputNome.addEventListener('input', mostrarSugestoes);
inputNome.addEventListener('focus', mostrarSugestoes);
inputNome.addEventListener('blur', () => setTimeout(fecharSugestoes, 100));
inputNome.addEventListener('keydown', (ev) => {
  if (listaSug.hidden) {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); mostrarSugestoes(); }
    return;
  }
  if (ev.key === 'ArrowDown') { ev.preventDefault(); destacar(sugestaoAtiva + 1); }
  else if (ev.key === 'ArrowUp') { ev.preventDefault(); destacar(sugestaoAtiva - 1); }
  else if (ev.key === 'Enter' && sugestaoAtiva >= 0) {
    ev.preventDefault();
    escolherSugestao(opcoes()[sugestaoAtiva].title);
  } else if (ev.key === 'Escape') { ev.preventDefault(); fecharSugestoes(); }
});

// Seta do dropdown: abre/fecha a lista completa
el('btnDropdown').addEventListener('mousedown', (ev) => {
  ev.preventDefault(); // não tira o foco do campo
  if (listaSug.hidden) {
    inputNome.focus();
    mostrarSugestoes();
  } else {
    fecharSugestoes();
  }
});

// ---------- Comunicação com a página ----------

async function enviar(msg) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) throw new Error('Nenhuma aba ativa.');
  try {
    const r = await chrome.tabs.sendMessage(tab.id, msg);
    if (!r) throw new Error();
    return r;
  } catch {
    const e = new Error('Não consegui falar com o Apontamento Global nesta aba. Abra Didático → Apontamento Global; se ele já está aberto, recarregue a página.');
    e.conexao = true;
    throw e;
  }
}

// ---------- Datas ----------

function datasDoPeriodo(de, ate, pularDomingo) {
  const out = [];
  const d = new Date(de + 'T12:00:00');
  const fim = new Date(ate + 'T12:00:00');
  while (d <= fim) {
    if (!(pularDomingo && d.getDay() === 0)) {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      out.push(`${dd}/${mm}/${d.getFullYear()}`);
    }
    d.setDate(d.getDate() + 1);
  }
  return out;
}

// ---------- Ações ----------

function nadaEscolhido(opts) {
  return Object.values(opts.notas).every((v) => v === '') && opts.excecoes.length === 0;
}

el('btnTela').addEventListener('click', async () => {
  const opts = lerOpts();
  if (nadaEscolhido(opts)) return setStatus('Todas as colunas estão em "Não preencher".', 'erro');
  try {
    const r = await enviar({ type: 'preencherTela', opts });
    if (r.alunos === 0 && r.pulados === 0) {
      setStatus('Nenhum aluno na grade. Clique em Filtrar no Sponte primeiro.', 'erro');
      return;
    }
    let txt = `${r.campos} campo(s) preenchido(s) em ${r.alunos} aluno(s)`;
    if (r.personalizados && r.personalizados.length) txt += `, ${r.personalizados.length} com notas próprias`;
    if (r.pulados) txt += `, ${r.pulados} com falta pulado(s)`;
    setStatus(txt + '. Confira e clique em Salvar.', 'ok');
  } catch (e) {
    setStatus(e.message, 'erro', e.conexao);
  }
});

el('btnPeriodo').addEventListener('click', async () => {
  const de = el('de').value;
  const ate = el('ate').value;
  if (!de || !ate) return setStatus('Escolha as datas "De" e "Até".', 'erro');
  if (de > ate) return setStatus('A data "De" é depois da data "Até".', 'erro');
  const opts = lerOpts();
  if (nadaEscolhido(opts)) return setStatus('Todas as colunas estão em "Não preencher".', 'erro');
  const datas = datasDoPeriodo(de, ate, el('pularDomingo').checked);
  if (!confirm(`Preencher e SALVAR ${datas.length} dia(s), de ${datas[0]} até ${datas[datas.length - 1]}?\n\n${resumoNotas()}`)) return;
  try {
    await enviar({ type: 'ping' });
    await enviar({ type: 'iniciarPeriodo', datas, opts });
    setStatus('Rodando… pode fechar este popup, mas deixe a aba aberta.');
  } catch (e) {
    setStatus(e.message, 'erro', e.conexao);
  }
});

el('btnParar').addEventListener('click', async () => {
  const job = (await chrome.storage.local.get(JOB_KEY))[JOB_KEY];
  if (job && job.status === 'rodando') {
    job.status = 'parado';
    job.log.push('Parado pelo usuário.');
    await chrome.storage.local.set({ [JOB_KEY]: job });
  }
});

// ---------- Progresso do período ----------

function mostrarJob(job) {
  const barra = el('progresso');
  if (!job) {
    barra.hidden = true;
    logEl.hidden = true;
    el('btnParar').disabled = true;
    return;
  }
  const rodando = job.status === 'rodando';
  if (rodando) abrirAba('periodo');
  el('btnParar').disabled = !rodando;
  el('btnPeriodo').disabled = rodando;
  if (abaAtual !== 'periodo') return; // status e log do período só aparecem na aba Período
  barra.hidden = false;
  barra.firstElementChild.style.width = `${Math.round((job.idx / job.datas.length) * 100)}%`;
  logEl.hidden = false;
  logEl.textContent = job.log.join('\n');
  logEl.scrollTop = logEl.scrollHeight;
  if (rodando) setStatus(`Rodando… ${job.idx}/${job.datas.length} dia(s)`);
  else if (job.status === 'concluido') setStatus(`Período concluído (${job.datas.length} dia(s)).`, 'ok');
  else if (job.status === 'parado') setStatus(`Parado em ${job.idx}/${job.datas.length} dia(s).`, 'erro');
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes[JOB_KEY]) mostrarJob(changes[JOB_KEY].newValue);
  if (changes[ALUNOS_KEY]) {
    excecoes = changes[ALUNOS_KEY].newValue || [];
    desenharExcecoes();
  }
});

(async () => {
  abrirAba('dia');
  limparForm();
  await carregarExcecoes();
  await carregarPrefs();
  mostrarJob((await chrome.storage.local.get(JOB_KEY))[JOB_KEY]);
})();
