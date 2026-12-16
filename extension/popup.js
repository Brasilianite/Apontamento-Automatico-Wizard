const JOB_KEY = 'apontamentoJob';
const PREFS_KEY = 'apontamentoPrefs';

// Colunas da grade do Sponte e as opções de cada uma (valores do próprio Sponte)
const COLUNAS_NOTA = ['ddlNotaF', 'ddlNotaA', 'ddlNotaL', 'ddlNotaE'];
const OPCOES_NOTA = [['4', 'Ótimo'], ['3', 'Muito Bom'], ['2', 'Bom'], ['1', 'Regular'], ['', 'Não preencher']];
const TODAS_COLUNAS = [...COLUNAS_NOTA, 'ddlNotaA2', 'ddlNotaE2'];

const el = (id) => document.getElementById(id);
const statusEl = el('status');
const logEl = el('log');

for (const id of COLUNAS_NOTA) {
  for (const [v, t] of OPCOES_NOTA) el(id).add(new Option(t, v));
  el(id).value = '4';
}

function setStatus(texto, tipo = '') {
  statusEl.textContent = texto;
  statusEl.className = 'status ' + tipo;
}

// ---------- Opções ----------

function lerOpts() {
  const notas = {};
  for (const id of TODAS_COLUNAS) notas[id] = el(id).value;
  return {
    notas,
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
  await chrome.storage.local.set({ [PREFS_KEY]: p });
}

async function carregarPrefs() {
  const p = (await chrome.storage.local.get(PREFS_KEY))[PREFS_KEY];
  if (!p) return;
  for (const k of CAMPOS_PREFS) if (p[k] !== undefined) el(k).value = p[k];
  for (const k of CHECKS_PREFS) if (p[k] !== undefined) el(k).checked = p[k];
}

document.querySelectorAll('input, select').forEach((i) => i.addEventListener('change', salvarPrefs));

// "Tudo Ótimo" / "Tudo Muito Bom": aplica em F, A, L, E e ajusta o engajamento
document.querySelectorAll('[data-todos]').forEach((b) => b.addEventListener('click', () => {
  const v = b.dataset.todos;
  for (const id of COLUNAS_NOTA) el(id).value = v;
  el('ddlNotaA2').value = '1';
  el('ddlNotaE2').value = v === '4' ? '1' : '2'; // Ótimo → Muito Engajado, Muito Bom → Engajado
  salvarPrefs();
}));

function resumoNotas(opts) {
  const nome = (id) => el(id).selectedOptions[0].text;
  return ['F', 'A', 'L', 'E'].map((c, i) => `${c}: ${nome(COLUNAS_NOTA[i])}`).join(', ') +
    `, ${nome('ddlNotaA2')}, ${nome('ddlNotaE2')}`;
}

// ---------- Comunicação com a página ----------

async function enviar(msg) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) throw new Error('Nenhuma aba ativa.');
  try {
    const r = await chrome.tabs.sendMessage(tab.id, msg);
    if (!r) throw new Error();
    return r;
  } catch {
    throw new Error('Abra Didático → Apontamento Global no Sponte nesta aba (recarregue a página se acabou de instalar a extensão).');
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
  return Object.values(opts.notas).every((v) => v === '');
}

el('btnTela').addEventListener('click', async () => {
  const opts = lerOpts();
  if (nadaEscolhido(opts)) return setStatus('Todas as colunas estão em "Não preencher".', 'erro');
  try {
    const r = await enviar({ type: 'preencherTela', opts });
    if (r.alunos === 0 && r.pulados === 0) {
      setStatus('Nenhum aluno na grade. Clique em Filtrar no Sponte primeiro.', 'erro');
    } else {
      setStatus(`${r.campos} campo(s) preenchido(s) em ${r.alunos} aluno(s)` +
        (r.pulados ? `, ${r.pulados} com falta pulado(s)` : '') +
        '. Confira e clique em Salvar.', 'ok');
    }
  } catch (e) {
    setStatus(e.message, 'erro');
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
  if (!confirm(`Preencher e SALVAR ${datas.length} dia(s), de ${datas[0]} até ${datas[datas.length - 1]}?\n\n${resumoNotas(opts)}`)) return;
  try {
    await enviar({ type: 'ping' });
    await enviar({ type: 'iniciarPeriodo', datas, opts });
    setStatus('Rodando… pode fechar este popup, mas deixe a aba aberta.');
  } catch (e) {
    setStatus(e.message, 'erro');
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
  barra.hidden = false;
  barra.firstElementChild.style.width = `${Math.round((job.idx / job.datas.length) * 100)}%`;
  logEl.hidden = false;
  logEl.textContent = job.log.join('\n');
  logEl.scrollTop = logEl.scrollHeight;
  el('btnParar').disabled = !rodando;
  el('btnPeriodo').disabled = rodando;
  if (rodando) setStatus(`Rodando… ${job.idx}/${job.datas.length} dia(s)`);
  else if (job.status === 'concluido') setStatus(`Período concluído (${job.datas.length} dia(s)).`, 'ok');
  else if (job.status === 'parado') setStatus(`Parado em ${job.idx}/${job.datas.length} dia(s).`, 'erro');
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[JOB_KEY]) mostrarJob(changes[JOB_KEY].newValue);
});

(async () => {
  await carregarPrefs();
  mostrarJob((await chrome.storage.local.get(JOB_KEY))[JOB_KEY]);
})();
