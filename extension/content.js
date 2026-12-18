// Content script do Apontamento Global (Sponte).
// Preenche as colunas de desempenho da grade e, no modo período,
// percorre as datas filtrando, preenchendo e salvando cada dia.
(() => {
  // Evita rodar duas vezes no mesmo frame. Mas se a cópia anterior ficou "órfã"
  // (a extensão foi atualizada ou recarregada com a página aberta), ela não
  // responde mais ao popup: nesse caso esta cópia nova assume.
  if (typeof window.__apontamentoContentVivo === 'function' && window.__apontamentoContentVivo()) return;
  window.__apontamentoContentVivo = () => {
    try { return !!chrome.runtime.id; } catch { return false; }
  };

  const P = 'ctl00_ContentPlaceHolder1_tab_tabGrid_';
  const SALVAR_TARGET = 'ctl00$ContentPlaceHolder1$tab$tabGrid$btnSalvar';
  const JOB_KEY = 'apontamentoJob';
  const MAX_LOG = 200;

  // Colunas da grade (sufixo do id de cada <select> por aluno):
  //   ddlNotaF/A/L/E: 4=Ótimo, 3=Muito Bom, 2=Bom, 1=Regular
  //   ddlNotaA2 (On Track): 1=On Track, 2=Off Track
  //   ddlNotaE2 (Engajamento): 1=Muito Engajado, 2=Engajado, 3=Pouco Engajado, 4=Desengajado
  const COLUNAS = ['ddlNotaF', 'ddlNotaA', 'ddlNotaL', 'ddlNotaE', 'ddlNotaA2', 'ddlNotaE2'];

  const $ = (id) => document.getElementById(P + id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function waitPostback(timeoutMs = 30000) {
    return new Promise((resolve) => {
      const t = setTimeout(() => {
        window.removeEventListener('apontamento:end', on);
        resolve({ error: 'tempo esgotado esperando o Sponte responder' });
      }, timeoutMs);
      function on(ev) {
        clearTimeout(t);
        window.removeEventListener('apontamento:end', on);
        resolve(JSON.parse(ev.detail || '{}'));
      }
      window.addEventListener('apontamento:end', on);
    });
  }

  function setSelect(sel, value) {
    if (![...sel.options].some((o) => o.value === value)) return false;
    sel.value = value;
    // select2 escuta o evento "change" para atualizar o que aparece na tela
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function linhasDaGrade() {
    const grid = $('pnlGrid');
    if (!grid) return [];
    return [...grid.querySelectorAll('tr')].filter((tr) => tr.querySelector('select[id$="_ddlNotaF"]'));
  }

  function campo(tr, sufixo) {
    return tr.querySelector(`select[id$="_${sufixo}"]`);
  }

  /** Nome sem acentos, minúsculo e com espaços simples, para comparar nomes. */
  function normalizarNome(s) {
    return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function nomeDoAluno(tr) {
    return (tr.cells[0] ? tr.cells[0].innerText : '').replace(/\s+/g, ' ').trim();
  }

  /**
   * Preenche a grade que está na tela. Não salva.
   * opts.notas: nota da turma por coluna ('' = não preencher).
   * opts.excecoes: [{ nome, notas }] com notas próprias de alguns alunos. Em cada coluna:
   *   'turma' = usa a nota da turma, '0' = deixa em branco, outro valor = nota do aluno.
   *   As notas próprias sempre valem, mesmo com "só campos vazios" ligado.
   */
  function preencherTela(opts) {
    const res = { alunos: 0, campos: 0, pulados: 0, personalizados: [] };
    const excecoes = new Map((opts.excecoes || []).map((e) => [normalizarNome(e.nome), e]));
    for (const tr of linhasDaGrade()) {
      const falta = tr.querySelector('input[id$="_chkFalta"]');
      if (opts.pularFaltas && falta && falta.checked) {
        res.pulados++;
        continue;
      }
      res.alunos++;
      const exc = excecoes.get(normalizarNome(nomeDoAluno(tr)));
      if (exc) res.personalizados.push(exc.nome);
      for (const col of COLUNAS) {
        const sel = campo(tr, col);
        if (!sel) continue;
        const proprio = exc && exc.notas[col] !== undefined && exc.notas[col] !== 'turma';
        const valor = proprio ? exc.notas[col] : opts.notas[col];
        if (!valor) continue; // "Não preencher"
        const vazio = !sel.value || sel.value === '0';
        if (!proprio && opts.soVazios && !vazio) continue;
        if (sel.value !== valor && setSelect(sel, valor)) res.campos++;
      }
    }
    return res;
  }

  function listarAlunos() {
    return [...new Set(linhasDaGrade().map(nomeDoAluno).filter(Boolean))];
  }

  async function filtrar(data, situacao) {
    const radio = $('rblSituacaoRapido_' + (situacao === 'aberto' ? '1' : '0'));
    if (radio) radio.checked = true;
    $('wcdDataRapidoInicial_txtData').value = data;
    const fim = waitPostback();
    $('btnFiltroRapido').click();
    const r = await fim;
    await sleep(400);
    return r;
  }

  async function salvar() {
    const fim = waitPostback(60000);
    window.dispatchEvent(new CustomEvent('apontamento:cmd', {
      detail: JSON.stringify({ cmd: 'postback', target: SALVAR_TARGET }),
    }));
    const r = await fim;
    await sleep(800);
    // Fecha um eventual aviso (SweetAlert) e devolve o texto dele
    const pop = document.querySelector('.swal2-popup');
    let aviso = null;
    if (pop && pop.offsetParent !== null) {
      aviso = pop.innerText.trim().replace(/\s+/g, ' ').slice(0, 200);
      const ok = pop.querySelector('.swal2-confirm');
      if (ok) ok.click();
      await sleep(300);
    }
    return { ...r, aviso };
  }

  // ---------- Job de período (sobrevive a recarregamentos da página) ----------

  async function getJob() {
    return (await chrome.storage.local.get(JOB_KEY))[JOB_KEY] || null;
  }
  async function setJob(job) {
    if (job.log.length > MAX_LOG) job.log = job.log.slice(-MAX_LOG);
    job.atualizadoEm = Date.now();
    await chrome.storage.local.set({ [JOB_KEY]: job });
  }

  let rodando = false;
  async function executarJob() {
    if (rodando) return;
    rodando = true;
    try {
      let job = await getJob();
      while (job && job.status === 'rodando' && job.idx < job.datas.length) {
        const data = job.datas[job.idx];
        const f = await filtrar(data, job.opts.situacao);
        let msg;
        if (f.error) {
          msg = `${data}: erro ao filtrar (${f.error})`;
        } else {
          const r = preencherTela(job.opts);
          if (r.alunos === 0 && r.pulados === 0) {
            msg = `${data}: sem aulas`;
          } else if (r.campos === 0) {
            msg = `${data}: ${r.alunos} aluno(s), nada a preencher`;
          } else {
            const s = await salvar();
            msg = `${data}: ${r.alunos} aluno(s), ${r.campos} campo(s) — ` +
              (s.error ? `ERRO ao salvar (${s.error})` : 'salvo') +
              (s.aviso ? ` [${s.aviso}]` : '');
          }
          if (r.personalizados.length) msg += `, notas próprias: ${r.personalizados.join(', ')}`;
          if (r.pulados) msg += `, ${r.pulados} com falta pulado(s)`;
        }
        // Relê o job: o usuário pode ter clicado em "Parar" no meio
        const atual = await getJob();
        if (!atual || atual.id !== job.id) break;
        job = atual;
        job.log.push(msg);
        job.idx++;
        if (job.idx >= job.datas.length && job.status === 'rodando') {
          job.status = 'concluido';
          job.log.push('Concluído.');
        }
        await setJob(job);
      }
    } finally {
      rodando = false;
    }
  }

  // ---------- Mensagens do popup ----------

  function frameVisivel() {
    return window.innerWidth > 0 && window.innerHeight > 0;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (!$('pnlGrid')) return; // não é o frame do Apontamento Global
    // O Sponte pode manter mais de um Apontamento Global aberto, em abas
    // internas escondidas. Só responde o que está na tela, senão uma cópia
    // escondida (com a grade vazia) pode responder antes da certa.
    if (!frameVisivel()) return;
    (async () => {
      if (msg.type === 'ping') {
        reply({ ok: true, data: $('wcdDataRapidoInicial_txtData')?.value });
      } else if (msg.type === 'listarAlunos') {
        reply({ ok: true, alunos: listarAlunos() });
      } else if (msg.type === 'preencherTela') {
        reply({ ok: true, ...preencherTela(msg.opts) });
      } else if (msg.type === 'iniciarPeriodo') {
        await setJob({
          id: Date.now(),
          status: 'rodando',
          datas: msg.datas,
          idx: 0,
          opts: msg.opts,
          log: [`Iniciado: ${msg.datas.length} dia(s).`],
        });
        reply({ ok: true });
        executarJob();
      } else if (msg.type === 'parar') {
        const job = await getJob();
        if (job && job.status === 'rodando') {
          job.status = 'parado';
          job.log.push('Parado pelo usuário.');
          await setJob(job);
        }
        reply({ ok: true });
      }
    })();
    return true;
  });

  // Se a página recarregou no meio de um período, continua de onde parou.
  (async () => {
    if (!$('pnlGrid')) return;
    const job = await getJob();
    // Só retoma se o job foi mexido há pouco (evita retomar um job velho
    // ou rodar em duas abas ao mesmo tempo).
    if (job && job.status === 'rodando' && Date.now() - (job.atualizadoEm || 0) < 2 * 60 * 1000) {
      await sleep(1500);
      executarJob();
    }
  })();
})();
