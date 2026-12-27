/* Fluydra — interface (estilo painel de desempenho: Sono, Recuperação, Esforço) */
(function () {
  'use strict';
  const C = window.FluydraCore;
  const DESKTOP = window.fluydraDesktop || null; // versão para computador (Windows/Mac)
  const CHAVE = 'fluydra.v1';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const COR = { profundo: 'var(--profundo)', essencial: 'var(--essencial)', rem: 'var(--rem)', dormindo: 'var(--sono)', acordado: 'var(--acordado)' };
  const NOME_EST = { profundo: 'Profundo', essencial: 'Essencial', rem: 'REM', dormindo: 'Sono', acordado: 'Acordado' };
  const COR_REC = { bom: 'var(--rec-bom)', medio: 'var(--rec-medio)', ruim: 'var(--rec-ruim)' };
  const TXT_REC = { bom: 'Recuperado', medio: 'Moderada', ruim: 'Baixa' };

  // ---------- estado ----------
  let estado = carregar();
  let dias = {};
  let diaAtual = null;
  let periodo = 30;

  function carregar() {
    const padrao = { amostras: [], cfg: { metaSono: 8 }, diario: {}, ultimaImportacao: null };
    try {
      const texto = (DESKTOP && DESKTOP.loadSync()) || localStorage.getItem(CHAVE) || localStorage.getItem('vytal.v1');
      const e = JSON.parse(texto); if (e && Array.isArray(e.amostras)) return Object.assign(padrao, e, { cfg: Object.assign({ metaSono: 8 }, e.cfg), diario: e.diario || {} }); } catch (_) {}
    return padrao;
  }
  function salvar() {
    const json = JSON.stringify(estado);
    if (DESKTOP) { if (!DESKTOP.saveSync(json)) aviso('Não foi possível salvar o arquivo de dados.'); return; }
    try { localStorage.setItem(CHAVE, json); } catch (e) { aviso('Não foi possível salvar: ' + e.message); }
  }
  const hoje = () => C.chaveDia(Date.now());
  function recalcular() {
    dias = C.resumirDias(estado.amostras);
    const ks = Object.keys(dias).sort();
    if (!diaAtual || (!dias[diaAtual] && diaAtual !== hoje())) diaAtual = ks.length ? (dias[hoje()] ? hoje() : ks[ks.length - 1]) : hoje();
  }

  // ---------- utilidades ----------
  const fmtData = (k, op) => new Date(C.diaParaMs(k)).toLocaleDateString('pt-BR', op);
  const fmtHora = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const n0 = (x) => (Number.isFinite(x) ? Math.round(x) : '–');
  const n1 = (x) => (Number.isFinite(x) ? x.toFixed(1).replace('.', ',') : '–');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function aviso(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(aviso.t); aviso.t = setTimeout(() => (el.hidden = true), 3000); }
  function baixar(nome, conteudo, tipo) {
    if (DESKTOP) { DESKTOP.saveFile(nome, conteudo).then((r) => { if (r && r.saved) aviso('Salvo em ' + r.path); }); return; }
    const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    const a = Object.assign(document.createElement('a'), { href: url, download: nome });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const avaliar = (k) => C.avaliarDia(dias, k, estado.cfg);

  // anel: frac 0–1
  function anel(frac, cor, valor, unid, tam = 100, esp = 7) {
    const r = tam / 2 - esp, circ = 2 * Math.PI * r, ok = Number.isFinite(frac);
    return `<svg viewBox="0 0 ${tam} ${tam}">
      <circle cx="${tam / 2}" cy="${tam / 2}" r="${r}" fill="none" stroke="var(--cartao2)" stroke-width="${esp}"/>
      ${ok ? `<circle cx="${tam / 2}" cy="${tam / 2}" r="${r}" fill="none" stroke="${cor}" stroke-width="${esp}" stroke-linecap="round" stroke-dasharray="${Math.max(0.001, circ * Math.min(1, frac))} ${circ}" transform="rotate(-90 ${tam / 2} ${tam / 2})"/>` : ''}
      <text x="50%" y="${unid ? '50%' : '54%'}" text-anchor="middle" dominant-baseline="middle" class="valor">${valor}</text>
      ${unid ? `<text x="50%" y="${tam / 2 + tam * 0.2}" text-anchor="middle" class="unid">${unid}</text>` : ''}
    </svg>`;
  }

  // ---------- navegação ----------
  let telaAtual = 'inicio';
  function irPara(tela) {
    telaAtual = tela;
    $$('.tela').forEach((t) => t.classList.toggle('ativa', t.id === 'tela-' + tela));
    $$('.abas button, .menu-topo button').forEach((b) => b.classList.toggle('ativo', b.dataset.tela === tela));
    desenhar();
    window.scrollTo(0, 0);
  }
  $$('.abas button, .menu-topo button').forEach((b) => b.addEventListener('click', () => irPara(b.dataset.tela)));
  function desenhar() {
    const ks = Object.keys(dias).sort();
    $('#diaNome').textContent = diaAtual === hoje() ? 'Hoje' : diaAtual === C.somaDias(hoje(), -1) ? 'Ontem' : fmtData(diaAtual, { weekday: 'long' }).replace('-feira', '');
    $('#diaData').textContent = fmtData(diaAtual, { day: '2-digit', month: 'short', year: diaAtual.slice(0, 4) === hoje().slice(0, 4) ? undefined : 'numeric' }).replace('.', '').replace(' de ', ' ');
    $('#diaAnterior').disabled = !ks.length || diaAtual <= ks[0];
    $('#diaSeguinte').disabled = diaAtual >= hoje();
    ({ inicio: desenharInicio, treinos: desenharTreinos, saude: desenharSaude, diario: desenharDiario, mais: desenharMais })[telaAtual]();
    if (!$('#sobreposta').hidden && sobAtual) abrirDetalhe(sobAtual, true);
  }
  $('#diaAnterior').addEventListener('click', () => { const ant = Object.keys(dias).sort().filter((k) => k < diaAtual).pop(); diaAtual = ant || C.somaDias(diaAtual, -1); desenhar(); });
  $('#diaSeguinte').addEventListener('click', () => { diaAtual = C.somaDias(diaAtual, 1); desenhar(); });

  // ---------- dados de exemplo ----------
  let _exChk = { n: -1, v: false };
  let _exAgendado = false;
  function exemploMisturado() {
    // verifica depois de desenhar a tela (leva um instante) e redesenha só se achar algo
    if (_exChk.n !== estado.amostras.length && !_exAgendado) {
      _exAgendado = true;
      setTimeout(() => {
        _exAgendado = false;
        let v = false;
        if (estado.amostras.length) { const r = C.separarExemplo(estado.amostras, 45); v = r.removidas > 0 && r.amostras.length > 0; }
        const mudou = v !== _exChk.v;
        _exChk = { n: estado.amostras.length, v };
        if (mudou && telaAtual === 'inicio') desenhar();
      }, 400);
    }
    return _exChk.v;
  }
  function limparExemplo() {
    const r = C.separarExemplo(estado.amostras);
    if (!r.removidas) return aviso('Nenhum dado de exemplo encontrado.');
    estado.amostras = r.amostras;
    _exChk = { n: r.amostras.length, v: false };
    salvar(); diaAtual = null; recalcular(); desenhar();
    aviso(`✓ ${r.removidas.toLocaleString('pt-BR')} registros de exemplo removidos`);
  }

  // ---------- forçar atualização (não apaga os dados) ----------
  async function atualizarApp() {
    if (DESKTOP) { DESKTOP.openExternal('https://github.com/almircs/fluydra/releases/latest'); aviso('Abrindo a página com o instalador mais novo…'); return; }
    aviso('Buscando a versão mais nova…');
    try {
      if ('serviceWorker' in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
      if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
    } catch (_) {}
    location.replace(location.pathname + '?atualizado=' + Date.now());
  }

  // ---------- metas ----------
  const metasCfg = () => estado.cfg;

  // ---------- Helyx ----------
  function eventosHelyx(k) {
    const hx = estado.helyx;
    if (!hx) return [];
    const ev = [];
    for (const c of hx.consultas || []) if (c.date === k && c.status !== 'cancelada') ev.push({ tipo: 'consulta', texto: `Consulta${c.specialty ? ' ' + c.specialty : ''}${c.time ? ' ' + c.time : ''}` });
    for (const m of hx.medicamentos || []) {
      if (m.start_date === k) ev.push({ tipo: 'med', texto: `Início: ${m.name}` });
      if (m.end_date === k) ev.push({ tipo: 'med', texto: `Fim: ${m.name}` });
    }
    return ev;
  }
  function proximaConsulta() {
    const hx = estado.helyx;
    if (!hx) return null;
    const lim = C.somaDias(hoje(), 14);
    return (hx.consultas || []).filter((c) => c.date >= hoje() && c.date <= lim && c.status !== 'cancelada').sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))[0] || null;
  }
  function importarHelyx(texto) {
    try {
      const j = JSON.parse(texto);
      if (j.formato !== 'helyx') return aviso('Este arquivo não é um backup do Helyx.');
      const medicos = {}; for (const d of j.medicos || []) medicos[d.id] = d.name || d.nome || '';
      const so = (o, campos) => { const r = {}; for (const c of campos) if (o[c] !== undefined && o[c] !== null && o[c] !== '') r[c] = o[c]; return r; };
      const dataISO = (x) => (x ? String(x).slice(0, 10) : null);
      estado.helyx = {
        importadoEm: new Date().toISOString(),
        consultas: (j.consultas || []).map((c) => Object.assign(so(c, ['time', 'specialty', 'status', 'location']), { date: dataISO(c.date), medico: medicos[c.doctor_id] || c.doctor_name || '' })).filter((c) => c.date),
        medicamentos: (j.medicamentos || []).map((m) => Object.assign(so(m, ['name', 'dosage', 'schedule', 'frequency', 'status']), { start_date: dataISO(m.start_date), end_date: dataISO(m.end_date) })).filter((m) => m.name),
      };
      // medições do Helyx (pressão, peso, glicemia) entram como dados do Fluydra
      const novas = [];
      for (const m of j.medicoes || []) {
        const t = Date.parse(String(m.measured_at || '').replace(' ', 'T'));
        if (!Number.isFinite(t)) continue;
        if (m.type === 'pressao' && m.value1 && m.value2) { novas.push(['pas', t, t, Number(m.value1)]); novas.push(['pad', t, t, Number(m.value2)]); }
        else if (m.type === 'peso' && m.value1) novas.push(['peso', t, t, Number(m.value1)]);
        else if (m.type === 'glicemia' && m.value1) novas.push(['glicose', t, t, Number(m.value1)]);
      }
      if (novas.length) estado.amostras = C.mesclar(estado.amostras, novas);
      salvar(); recalcular(); desenhar();
      aviso(`✓ Helyx: ${estado.helyx.consultas.length} consultas, ${estado.helyx.medicamentos.length} medicamentos${novas.length ? `, ${novas.length} medições` : ''}`);
    } catch (e) { aviso('Não consegui ler o backup do Helyx: ' + e.message); }
  }

  // ---------- descobertas (calculadas uma vez por dia escolhido) ----------
  let _desc = { k: null, n: 0, v: [] };
  function descobertasCache() {
    if (_desc.k !== diaAtual || _desc.n !== estado.amostras.length + Object.keys(estado.diario).length) _desc = { k: diaAtual, n: estado.amostras.length + Object.keys(estado.diario).length, v: C.descobertas(dias, diaAtual, estado.cfg, estado.diario) };
    return _desc.v;
  }

  // ---------- TREINOS ----------
  function aneisAtividade(a) {
    const anelA = (r, frac, cor) => { const c = 2 * Math.PI * r; return `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${cor}" stroke-opacity=".18" stroke-width="11"/><circle cx="60" cy="60" r="${r}" fill="none" stroke="${cor}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${Math.max(0.01, c * Math.min(1, frac || 0))} ${c}" transform="rotate(-90 60 60)"/>`; };
    const f = (v, m) => (v != null && m ? v / m : 0);
    return `<div class="aneis-ativ"><svg viewBox="0 0 120 120">${anelA(50, f(a.mov, a.movMeta), '#ff3b5c')}${anelA(37, f(a.ex, a.exMeta), '#a6f300')}${anelA(24, f(a.pe, a.peMeta), '#22d3ee')}</svg>
      <div class="aneis-txt"><div><i style="background:#ff3b5c"></i>Movimento <b>${a.mov ?? '–'}/${a.movMeta ?? '–'}</b> kcal</div><div><i style="background:#a6f300"></i>Exercício <b>${a.ex ?? '–'}/${a.exMeta ?? '–'}</b> min</div><div><i style="background:#22d3ee"></i>Em pé <b>${a.pe ?? '–'}/${a.peMeta ?? '–'}</b> h</div></div></div>`;
  }
  function desenharTreinos() {
    const el = $('#tela-treinos');
    if (!estado.amostras.length) { el.innerHTML = '<div class="cartao sub" style="margin-top:12px">Sem dados ainda. Importe a exportação do app Saúde (Mais → Importar arquivo) para ver seus treinos.</div>'; return; }
    const d = dias[diaAtual] || { treinos: [] };
    const c = C.cargaTreino(dias, diaAtual, estado.cfg);
    let h = '';
    const ontemD = dias[C.somaDias(diaAtual, -1)];
    const an = d.aneis ? [d.aneis, ''] : ontemD && ontemD.aneis ? [ontemD.aneis, ' (ontem)'] : null;
    if (an) h += `<div class="cartao"><div class="rot-maiusc" style="margin-bottom:8px">Anéis de atividade${an[1]}</div>${aneisAtividade(an[0])}</div>`;
    // carga
    const corFaixa = { abaixo: 'var(--rec-medio)', ideal: 'var(--rec-bom)', alta: 'var(--rec-medio)', risco: 'var(--rec-ruim)' };
    const txtFaixa = { abaixo: 'Abaixo do seu habitual: o condicionamento pode cair se continuar assim.', ideal: 'Na faixa ideal: você treina no ritmo que o corpo está acostumado.', alta: 'Acima do habitual: atenção ao cansaço e à recuperação.', risco: 'Bem acima do habitual: risco maior de lesão e cansaço. Pegue mais leve.' };
    h += `<div class="cartao"><div class="rot-maiusc">Carga de treino</div>`;
    if (c.faixa) {
      const pos = Math.min(100, (c.razao / 2) * 100);
      h += `<div class="grande" style="margin-top:6px;color:${corFaixa[c.faixa]}">${n1(c.razao)}<small>× · ${({ abaixo: 'baixa', ideal: 'ideal', alta: 'alta', risco: 'muito alta' })[c.faixa]}</small></div>
        <div class="regua carga"><div class="marcador" style="left:${pos}%"></div></div>
        <div class="regua-rot pos"><span style="left:0">0</span><span style="left:40%">0,8</span><span style="left:65%">1,3</span><span style="left:75%">1,5</span><span style="left:100%">2+</span></div>
        <p class="sub" style="margin:8px 0 0">${txtFaixa[c.faixa]} Esforço médio da última semana: ${n1(c.aguda)} · das últimas 4 semanas: ${n1(c.cronica)}.</p>`;
    } else h += `<p class="sub" style="margin:6px 0 0">Precisa de pelo menos 10 dias de esforço nas últimas 4 semanas.</p>`;
    h += `</div>`;
    // semanas e tipos
    const maxS = Math.max(...c.semanas, 1);
    h += `<div class="cartao"><div class="rot-maiusc" style="margin-bottom:10px">Minutos de exercício por semana</div><div class="zonas">${c.semanas.map((m, i) => `<div class="zona"><span>${i === 0 ? 'Esta semana' : i === 1 ? 'Semana passada' : `${i} semanas atrás`}</span><span class="b" style="width:${(m / maxS) * 100}%;background:${m >= 150 ? 'var(--rec-bom)' : 'var(--esforco)'}"></span><span class="t">${m} min</span></div>`).join('')}</div>
      <p class="sub" style="margin:8px 0 0">Referência: pelo menos 150 min por semana de atividade moderada.</p>`;
    const tipos = Object.entries(c.porTipo).sort((a, b) => b[1] - a[1]);
    if (tipos.length) h += `<div class="legenda" style="margin-top:10px">${tipos.map(([t, m]) => `<span><b style="color:var(--texto)">${esc(t)}</b> ${C.hm(m)}</span>`).join('')}</div><p class="sub" style="margin:4px 0 0">Últimas 4 semanas, por tipo.</p>`;
    h += `</div>`;
    // lista
    h += `<div class="cartao"><div class="rot-maiusc" style="margin-bottom:4px">Treinos (90 dias)</div>`;
    if (!c.treinos.length) h += `<p class="sub" style="margin:6px 0 0">Nenhum treino encontrado. Os treinos vêm da exportação completa do app Saúde.</p>`;
    h += c.treinos.slice(0, 40).map((t) => `<div class="treino"><div><b>${esc(t.tipo)}</b><span class="sub"> · ${fmtData(C.chaveDia(t.ini), { weekday: 'short', day: '2-digit', month: '2-digit' })} ${fmtHora(t.ini)}</span></div>
      <div class="treino-n"><span>${C.hm(t.min || 0)}</span>${t.kcal ? `<span>${t.kcal} kcal</span>` : ''}${t.dist ? `<span>${n1(t.dist)} km</span>` : ''}${t.fcMed ? `<span>FC ${t.fcMed}${t.fcMax ? `/${t.fcMax}` : ''}</span>` : ''}</div></div>`).join('');
    h += `</div>`;
    el.innerHTML = h;
  }

  // ---------- SAÚDE: cartões extras ----------
  function saudeExtras() {
    const k = diaAtual;
    const R = (f, n) => C.resumoCampo(dias, k, f, n);
    const tend = (r, casas = 0, un = '', menorMelhor = false) => {
      if (!Number.isFinite(r.media) || !Number.isFinite(r.anterior)) return '';
      const dif = r.media - r.anterior;
      if (Math.abs(dif) < 10 ** -casas / 2) return ' · estável';
      const bom = menorMelhor ? dif < 0 : dif > 0;
      return ` · <span style="color:${bom ? 'var(--rec-bom)' : 'var(--rec-medio)'}">${dif > 0 ? '▲' : '▼'} ${fmtV(Math.abs(dif), casas)}${un}</span> vs. 3 meses antes`;
    };
    const linha = (nome, r, casas, un, ref, menorMelhor, alerta) => (r.ultimo ? `<div class="linha-metr"><span class="n">${nome}</span><span class="val" ${alerta ? 'style="color:var(--rec-ruim)"' : ''}>${fmtV(r.ultimo.v, casas)} <small>${un}</small></span>
      <span class="cmp">média 30 dias ${fmtV(r.media, casas)}${un ? ' ' + un : ''}${tend(r, casas, un ? ' ' + un : '', menorMelhor)}${ref ? ` · ref ${ref}` : ''}</span></div>` : '');
    let h = '';

    // descobertas
    const desc = descobertasCache();
    h += `<div class="cartao"><div class="rot-maiusc" style="margin-bottom:6px">Descobertas</div>${desc.length ? desc.slice(0, 8).map((x) => `<p style="margin:0 0 8px"><span style="color:${x.positivo ? 'var(--rec-bom)' : 'var(--rec-medio)'}">◆</span> ${esc(x.texto)} <span class="sub">(${x.n} dias)</span></p>`).join('') : '<p class="sub" style="margin:0">Ainda sem padrões fortes. Com algumas semanas de dados (e o diário respondido), o Fluydra mostra o que mais muda o seu sono e a sua recuperação.</p>'}
      <p class="sub" style="margin:4px 0 0">Comparações dos últimos 120 dias. Mostram associação, não causa.</p></div>`;

    // coração
    const fccam = R((x) => x.x.fccam), fcrec = R((x) => x.x.fcrec, 60), pas = R((x) => x.x.pas, 30), pad = R((x) => x.x.pad, 30), gli = R((x) => x.x.glicose, 30);
    const alertas = [], ecgs = [];
    for (let i = 0; i < 365; i++) { const x = dias[C.somaDias(k, -i)]; if (!x) continue; alertas.push(...(x.alertas || [])); ecgs.push(...(x.ecgs || [])); }
    const nomeAl = { alta: 'FC alta', baixa: 'FC baixa', irregular: 'Ritmo irregular', hipertensao: 'Possível hipertensão', apneia: 'Possível apneia do sono' };
    let pa = '';
    if (pas.ultimo && pad.ultimo) {
      const s = pas.ultimo.v, d2 = pad.ultimo.v;
      const cls = s >= 140 || d2 >= 90 ? ['var(--rec-ruim)', 'alta — converse com seu médico'] : s >= 120 || d2 >= 80 ? ['var(--rec-medio)', 'acima do ideal'] : ['var(--rec-bom)', 'ideal'];
      pa = `<div class="linha-metr"><span class="n">Pressão arterial</span><span class="val" style="color:${cls[0]}">${Math.round(s)}/${Math.round(d2)} <small>mmHg</small></span><span class="cmp">${cls[1]} · média 30 dias ${fmtV(pas.media)}/${fmtV(pad.media)} · ref ideal abaixo de 120/80 · medida em ${fmtData(pas.ultimo.data, { day: '2-digit', month: '2-digit' })}</span></div>`;
    }
    const corpoCor = fccam.ultimo || fcrec.ultimo || pa || gli.ultimo || alertas.length || ecgs.length;
    if (corpoCor) {
      h += `<div class="cartao"><div class="rot-maiusc" style="margin-bottom:4px">Coração</div>
        ${linha('FC média caminhando', fccam, 0, 'bpm', '', true)}
        ${linha('Recuperação cardíaca (1 min)', fcrec, 0, 'bpm', 'queda acima de 12', false, fcrec.ultimo && fcrec.ultimo.v <= 12)}
        ${pa}
        ${linha('Glicemia', gli, 0, 'mg/dL', 'jejum 70–99', false, gli.ultimo && gli.ultimo.v >= 126)}
        <div class="linha-metr"><span class="n">Alertas do relógio (12 meses)</span><span class="val">${alertas.length}</span><span class="cmp">${alertas.length ? alertas.sort((a, b) => b.ini - a.ini).slice(0, 5).map((a) => `${nomeAl[a.tipo] || a.tipo} em ${fmtData(C.chaveDia(a.ini), { day: '2-digit', month: '2-digit', year: '2-digit' })}`).join(' · ') : 'nenhum alerta de FC alta, baixa ou ritmo irregular'}</span></div>
        ${ecgs.length ? `<div class="linha-metr"><span class="n">ECGs (12 meses)</span><span class="val">${ecgs.length}</span><span class="cmp">${ecgs.sort((a, b) => b.ini - a.ini).slice(0, 5).map((e) => `${fmtData(C.chaveDia(e.ini), { day: '2-digit', month: '2-digit', year: '2-digit' })}: ${esc(e.classe)}`).join(' · ')}</span></div>` : ''}
        <p class="sub" style="margin:8px 0 0">FC caminhando mais baixa com o tempo indica melhor condicionamento. Na recuperação cardíaca, quanto mais a FC cai no 1º minuto após o exercício, melhor.</p></div>`;
    }

    // mobilidade
    const mob = [
      ['Estabilidade ao caminhar', R((x) => x.x.estab), 0, '%', '', false],
      ['Velocidade ao caminhar', R((x) => x.x.velcam), 1, 'km/h', '3,6 ou mais', false],
      ['Comprimento do passo', R((x) => x.x.passo), 0, 'cm', '', false],
      ['Assimetria ao caminhar', R((x) => x.x.assim), 1, '%', 'quanto menor, melhor', true],
      ['Apoio duplo', R((x) => x.x.apoio), 1, '%', '20–40', true],
      ['Velocidade em escadas', R((x) => x.x.escada), 2, 'm/s', '', false],
      ['Caminhada de 6 min (estimada)', R((x) => x.x.c6min, 90), 0, 'm', '', false],
    ].filter((m) => m[1].ultimo);
    if (mob.length) h += `<div class="cartao"><div class="rot-maiusc" style="margin-bottom:4px">Mobilidade</div>${mob.map((m) => linha(m[0], m[1], m[2], m[3], m[4], m[5], m[0] === 'Velocidade ao caminhar' && m[1].ultimo.v < 2.9)).join('')}
      <p class="sub" style="margin:8px 0 0">O iPhone mede o jeito de caminhar quando você anda com ele no bolso. Queda na velocidade ou na estabilidade ao longo dos meses vale atenção. Exercícios de equilíbrio e força nas pernas ajudam.</p></div>`;

    // corpo
    const peso = R((x) => x.x.peso, 30), imc = R((x) => x.x.imc, 30), gord = R((x) => x.x.gordura, 30);
    if (peso.ultimo || imc.ultimo || gord.ultimo) h += `<div class="cartao"><div class="rot-maiusc" style="margin-bottom:4px">Corpo</div>
      ${linha('Peso', peso, 1, 'kg', '', false)}${linha('IMC', imc, 1, '', '18,5–24,9', false, imc.ultimo && (imc.ultimo.v >= 30 || imc.ultimo.v < 18.5))}${linha('Gordura corporal', gord, 1, '%', '', true)}</div>`;

    // rotina e ambiente
    const luz = R((x) => x.x.luz, 7), empe = R((x) => x.x.empe, 7), ruido = R((x) => x.x.ruido, 7), fone = R((x) => x.x.fone, 7), agua = R((x) => x.x.agua, 7), caf = R((x) => x.x.cafeina, 7);
    const rot = [
      luz.ultimo && linha('Luz do dia', luz, 0, 'min', '30 min ou mais, de manhã', false),
      empe.ultimo && linha('Tempo em pé', empe, 0, 'min', '', false),
      ruido.ultimo && linha('Ruído ambiente', ruido, 0, 'dB', 'abaixo de 80', true, ruido.ultimo.v >= 80),
      fone.ultimo && linha('Volume do fone', fone, 0, 'dB', 'abaixo de 80', true, fone.ultimo.v >= 80),
      agua.ultimo && linha('Água', agua, 0, 'mL', '', false),
      caf.ultimo && linha('Cafeína', caf, 0, 'mg', 'até 400 mg/dia', true, caf.ultimo.v > 400),
    ].filter(Boolean);
    if (rot.length) h += `<div class="cartao"><div class="rot-maiusc" style="margin-bottom:4px">Rotina e ambiente <span class="sub">(média 7 dias)</span></div>${rot.join('')}</div>`;

    // mente
    const mente = R((x) => x.x.mente, 7), humor = R((x) => x.x.humor, 30);
    if (mente.ultimo || humor.ultimo) h += `<div class="cartao"><div class="rot-maiusc" style="margin-bottom:4px">Mente</div>${linha('Atenção plena', mente, 0, 'min', '', false)}${linha('Estado de espírito', humor, 1, '', '−1 a +1', false)}
      <button class="btn sec largo" data-acao="respirar">Respiração guiada</button></div>`;

    // Helyx
    h += helyxCartao();
    h += `<button class="btn sec largo" data-acao="tendencias" style="margin-bottom:12px">Ver tendências de 12 meses</button>`;
    return h;
  }

  function helyxCartao() {
    const hx = estado.helyx;
    if (!hx) return `<div class="cartao"><div class="rot-maiusc">Helyx</div><p class="sub" style="margin:6px 0 10px">Importe um backup do Helyx (arquivo .helyx) para ver consultas e medicamentos no calendário e o efeito de cada remédio no seu sono e na sua recuperação. Pressão, peso e glicemia anotados no Helyx também entram aqui.</p><button class="btn sec largo" data-acao="importarHelyx">Importar backup do Helyx</button></div>`;
    const ativos = hx.medicamentos.filter((m) => m.status !== 'encerrado' && m.status !== 'suspenso');
    const recentes = hx.medicamentos.filter((m) => m.start_date && m.start_date >= C.somaDias(hoje(), -180)).sort((a, b) => b.start_date.localeCompare(a.start_date));
    const efeito = (m) => {
      const e = C.efeitoPeriodo(dias, m.start_date, estado.cfg);
      const p = [];
      const dd = (a, b, rot, un, menor) => { if (!Number.isFinite(a) || !Number.isFinite(b)) return; const d = b - a; if (Math.abs(d) < (un === 'min' ? 10 : 1)) { p.push(`${rot} igual`); return; } p.push(`${rot} <span style="color:${(menor ? d < 0 : d > 0) ? 'var(--rec-bom)' : 'var(--rec-medio)'}">${d > 0 ? '▲' : '▼'} ${un === 'min' ? C.hm(Math.abs(d)) : Math.round(Math.abs(d)) + ' ' + un}</span>`); };
      dd(e.antes.hrv, e.depois.hrv, 'HRV', 'ms'); dd(e.antes.fcr, e.depois.fcr, 'FC rep.', 'bpm', true); dd(e.antes.sono, e.depois.sono, 'sono', 'min'); dd(e.antes.rec, e.depois.rec, 'recuperação', 'pts');
      return p.length ? p.join(' · ') : 'sem dados suficientes 14 dias antes e depois';
    };
    const consultas = hx.consultas.filter((c) => c.status !== 'cancelada').sort((a, b) => b.date.localeCompare(a.date));
    const futuras = consultas.filter((c) => c.date >= hoje()).reverse(), passadas = consultas.filter((c) => c.date < hoje()).slice(0, 3);
    return `<div class="cartao"><div class="cartao-topo"><span class="rot-maiusc">Helyx</span><span class="sub">importado em ${new Date(hx.importadoEm).toLocaleDateString('pt-BR')}</span></div>
      ${futuras.length ? `<div class="linha-metr"><span class="n">Próximas consultas</span><span class="val">${futuras.length}</span><span class="cmp">${futuras.slice(0, 4).map((c) => `${fmtData(c.date, { day: '2-digit', month: '2-digit' })}${c.time ? ' ' + c.time : ''} ${esc(c.specialty || '')}${c.medico ? ' (' + esc(c.medico) + ')' : ''}`).join(' · ')}</span></div>` : ''}
      ${passadas.length ? `<div class="linha-metr"><span class="n">Últimas consultas</span><span class="val"></span><span class="cmp">${passadas.map((c) => `${fmtData(c.date, { day: '2-digit', month: '2-digit', year: '2-digit' })} ${esc(c.specialty || '')}`).join(' · ')}</span></div>` : ''}
      <div class="linha-metr"><span class="n">Medicamentos em uso</span><span class="val">${ativos.length}</span><span class="cmp">${ativos.slice(0, 8).map((m) => esc(m.name + (m.dosage ? ' ' + m.dosage : ''))).join(' · ') || '—'}</span></div>
      ${recentes.slice(0, 4).map((m) => `<div class="linha-metr"><span class="n">${esc(m.name)}</span><span class="val" style="font-size:13px">desde ${fmtData(m.start_date, { day: '2-digit', month: '2-digit', year: '2-digit' })}</span><span class="cmp">14 dias depois vs. antes: ${efeito(m)}</span></div>`).join('')}
      <p class="sub" style="margin:8px 0 0">Mudanças após começar um remédio podem ter outras causas. Não altere nenhum medicamento sem falar com o seu médico.</p>
      <button class="btn sec largo" data-acao="importarHelyx">Atualizar do Helyx</button></div>`;
  }

  // ---------- TENDÊNCIAS ----------
  function desenharTendencias(el) {
    const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    const series = [
      ['Sono por noite', (x) => (x.sono ? x.sono.minutos / 60 : NaN), 'h', 1, 'var(--sono)', 'barras'],
      ['Recuperação', (x) => { const r = C.avaliarDia(dias, x.data, estado.cfg); return r.recuperacao ? r.recuperacao.nota : NaN; }, '%', 0, 'var(--rec-bom)', 'barras'],
      ['HRV', (x) => x.hrv, 'ms', 0, 'var(--rem)', 'linha'],
      ['FC de repouso', (x) => x.fcRepouso, 'bpm', 0, 'var(--essencial)', 'linha'],
      ['Passos por dia', (x) => (x.passos > 0 ? x.passos : NaN), '', 0, 'var(--esforco)', 'barras'],
      ['FC média caminhando', (x) => x.x.fccam, 'bpm', 0, 'var(--essencial)', 'linha'],
      ['Velocidade ao caminhar', (x) => x.x.velcam, 'km/h', 1, 'var(--esforco)', 'linha'],
      ['Peso', (x) => x.x.peso, 'kg', 1, 'var(--sono)', 'linha'],
      ['VO₂ máx.', (x) => x.vo2max, '', 1, 'var(--rec-bom)', 'linha'],
    ];
    el.innerHTML = `<p class="sub" style="text-align:center">Média de cada mês, até ${fmtData(diaAtual, { day: '2-digit', month: 'long', year: 'numeric' })}</p><div id="tendGraf"></div>`;
    const area = $('#tendGraf');
    for (const [nome, f, un, casas, cor, tipo] of series) {
      const sm = C.serieMensal(dias, diaAtual, f, 12);
      const comValor = sm.filter((p) => Number.isFinite(p.v));
      if (comValor.length < 2) continue;
      const pts = sm.map((p) => { const [a, m] = p.mes.split('-').map(Number); return { rot: MES[m - 1], rotLongo: `${MES[m - 1]} ${a}`, v: { v: p.v }, extra: `<div style="color:var(--texto2)">${p.n} dias com dados</div>` }; });
      const prim = comValor[0].v, ult = comValor[comValor.length - 1].v;
      const div = document.createElement('div'); div.className = 'cartao grafico';
      div.innerHTML = `<h3>${nome}</h3><div class="sub">último mês ${fmtV(ult, casas)} ${un} · primeiro mês com dados ${fmtV(prim, casas)} ${un}</div><div class="area"></div>`;
      area.appendChild(div);
      grafico(div.querySelector('.area'), { tipo, pontos: pts, unidade: un, casas, series: [{ k: 'v', nome, cor, fmt: (v) => `${fmtV(v, casas)} ${un}` }] });
    }
    if (!area.children.length) area.innerHTML = '<div class="cartao sub">Precisa de pelo menos 2 meses com dados. Importe a exportação completa do app Saúde para ver o histórico.</div>';
  }

  // ---------- RELATÓRIO PARA O MÉDICO ----------
  let relDias = 30;
  function desenharRelatorio(el) {
    const fim = diaAtual, ini = C.somaDias(fim, -(relDias - 1));
    const lista = []; for (let i = relDias - 1; i >= 0; i--) { const kk = C.somaDias(fim, -i); if (dias[kk]) lista.push(dias[kk]); }
    const est = (f) => { const v = lista.map(f).filter(Number.isFinite); if (!v.length) return null; return { med: v.reduce((a, b) => a + b, 0) / v.length, min: Math.min(...v), max: Math.max(...v), n: v.length }; };
    const L = (nome, e, casas, un, ref) => (e ? `<tr><td>${nome}</td><td><b>${fmtV(e.med, casas)}</b> <small>${un}</small></td><td>${fmtV(e.min, casas)}–${fmtV(e.max, casas)}</td><td>${ref || ''}</td><td class="col-dias">${e.n}</td></tr>` : '');
    const rec = est((x) => { const r = C.avaliarDia(dias, x.data, estado.cfg); return r.recuperacao ? r.recuperacao.nota : NaN; });
    const alertas = lista.flatMap((x) => x.alertas || []), ecgs = lista.flatMap((x) => x.ecgs || []), treinos = lista.flatMap((x) => x.treinos || []);
    const nomeAl = { alta: 'FC alta', baixa: 'FC baixa', irregular: 'Ritmo irregular', hipertensao: 'Possível hipertensão', apneia: 'Possível apneia do sono' };
    const idade = C.idadeDe(estado.cfg, fim);
    const hx = estado.helyx;
    const meds = hx ? hx.medicamentos.filter((m) => m.status !== 'encerrado' && m.status !== 'suspenso') : [];
    el.innerHTML = `<div class="nao-imprimir"><div class="segmentado" id="relPer">${[30, 90].map((n) => `<button data-n="${n}" class="${n === relDias ? 'ativo' : ''}">${n} dias</button>`).join('')}<button data-acao="imprimir">${DESKTOP ? 'Salvar PDF' : 'Imprimir / PDF'}</button></div>
        <p class="sub" style="text-align:center;margin:-4px 0 10px">${DESKTOP ? 'O botão salva o relatório direto em PDF.' : 'No iPhone: Imprimir → abra a prévia com dois dedos (zoom) → Compartilhar → Salvar em Arquivos. No PC: Imprimir → Salvar como PDF.'}</p></div>
      <div class="relatorio" id="relatorio">
        <h1>Relatório de saúde — Fluydra</h1>
        <p>Período: <b>${fmtData(ini, { day: '2-digit', month: '2-digit', year: 'numeric' })} a ${fmtData(fim, { day: '2-digit', month: '2-digit', year: 'numeric' })}</b> (${relDias} dias, ${lista.length} com dados)${idade ? ` · Idade: ${idade} anos` : ''} · Gerado em ${new Date().toLocaleDateString('pt-BR')}</p>
        <p class="pequeno">Dados do Apple Watch/iPhone (app Saúde), organizados pelo Fluydra. Medidas de relógio são estimativas, não exames.</p>
        <h2>Sinais vitais e sono</h2>
        <table><thead><tr><th>Medida</th><th>Média</th><th>Mín–máx</th><th>Ref.</th><th class="col-dias">Dias</th></tr></thead><tbody>
          ${L('FC de repouso', est((x) => x.fcRepouso), 0, 'bpm', '60–100')}
          ${L('HRV (SDNN)', est((x) => x.hrv), 0, 'ms', 'individual')}
          ${L('Frequência respiratória (sono)', est((x) => x.respiracao), 1, 'rpm', '12–20')}
          ${L('Saturação de O₂', est((x) => x.oxigenio), 0, '%', '95–100')}
          ${L('Temperatura do pulso (sono)', est((x) => x.temperatura), 1, '°C', 'individual')}
          ${L('Distúrbios respiratórios (sono)', est((x) => x.disturbios), 1, '/h', '')}
          ${L('Sono por noite', est((x) => (x.sono ? x.sono.minutos / 60 : NaN)), 1, 'h', idade >= 65 ? '7–8' : '7–9')}
          ${L('Eficiência do sono', est((x) => (x.sono ? x.sono.eficiencia * 100 : NaN)), 0, '%', '≥ 85')}
          ${L('Recuperação (índice Fluydra)', rec, 0, '%', '')}
        </tbody></table>
        <h2>Coração e corpo</h2>
        <table><thead><tr><th>Medida</th><th>Média</th><th>Mín–máx</th><th>Ref.</th><th class="col-dias">Dias</th></tr></thead><tbody>
          ${L('Pressão sistólica', est((x) => x.x.pas), 0, 'mmHg', '< 120')}
          ${L('Pressão diastólica', est((x) => x.x.pad), 0, 'mmHg', '< 80')}
          ${L('Glicemia', est((x) => x.x.glicose), 0, 'mg/dL', 'jejum 70–99')}
          ${L('FC média caminhando', est((x) => x.x.fccam), 0, 'bpm', '')}
          ${L('Recuperação cardíaca 1 min', est((x) => x.x.fcrec), 0, 'bpm', '> 12')}
          ${L('VO₂ máx.', est((x) => x.vo2max), 1, 'mL/kg/min', '')}
          ${L('Peso', est((x) => x.x.peso), 1, 'kg', '')}
          ${L('IMC', est((x) => x.x.imc), 1, 'kg/m²', '18,5–24,9')}
        </tbody></table>
        <h2>Atividade e mobilidade</h2>
        <table><thead><tr><th>Medida</th><th>Média</th><th>Mín–máx</th><th>Ref.</th><th class="col-dias">Dias</th></tr></thead><tbody>
          ${L('Passos por dia', est((x) => (x.passos > 0 ? x.passos : NaN)), 0, 'passos', '≥ 7.500')}
          ${L('Exercício por dia', est((x) => (x.exercicio > 0 ? x.exercicio : NaN)), 0, 'min', '≥ 150/semana')}
          ${L('Velocidade ao caminhar', est((x) => x.x.velcam), 1, 'km/h', '≥ 3,6')}
          ${L('Estabilidade ao caminhar', est((x) => x.x.estab), 0, '%', '')}
          ${L('Assimetria ao caminhar', est((x) => x.x.assim), 1, '%', '')}
        </tbody></table>
        <p>Treinos no período: <b>${treinos.length}</b>${treinos.length ? ` (${C.hm(treinos.reduce((a, t) => a + (t.min || 0), 0))} no total)` : ''}.</p>
        <h2>Alertas e ECG</h2>
        <p>${alertas.length ? alertas.sort((a, b) => a.ini - b.ini).map((a) => `${nomeAl[a.tipo] || a.tipo} em ${new Date(a.ini).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`).join('; ') : 'Nenhum alerta de FC alta, baixa ou ritmo irregular no período.'}</p>
        ${ecgs.length ? `<p>ECGs: ${ecgs.map((e) => `${new Date(e.ini).toLocaleDateString('pt-BR')} — ${esc(e.classe)}`).join('; ')}</p>` : ''}
        ${meds.length ? `<h2>Medicamentos em uso (Helyx)</h2><p>${meds.map((m) => esc([m.name, m.dosage, m.schedule || m.frequency].filter(Boolean).join(' '))).join('; ')}</p>` : ''}
        <h2>Gráficos do período</h2>
        <div id="relGraf"></div>
        <p class="pequeno">Referências gerais para adultos. HRV e temperatura do pulso devem ser comparadas com o próprio histórico. Este relatório não substitui avaliação médica.</p>
      </div>`;
    $$('#relPer button[data-n]').forEach((b) => b.addEventListener('click', () => { relDias = Number(b.dataset.n); desenharRelatorio(el); }));
    // gráficos simples do período
    const serie = C.serie(dias, fim, relDias, estado.cfg);
    const pts = serie.map((r) => ({ rot: fmtData(r.data, { day: '2-digit', month: '2-digit' }), rotLongo: fmtData(r.data, { day: '2-digit', month: '2-digit' }), r, v: { sono: r.dia.sono ? r.dia.sono.minutos / 60 : NaN, fcr: r.dia.fcRepouso, hrv: r.dia.hrv } }));
    const g = $('#relGraf');
    for (const [nome, k2, un, cor, tipo] of [['Sono (horas)', 'sono', 'h', 'var(--sono)', 'barras'], ['FC de repouso (bpm)', 'fcr', 'bpm', 'var(--essencial)', 'linha'], ['HRV (ms)', 'hrv', 'ms', 'var(--rem)', 'linha']]) {
      if (!pts.some((p) => Number.isFinite(p.v[k2]))) continue;
      const d = document.createElement('div'); d.className = 'rel-graf'; d.innerHTML = `<h3>${nome}</h3><div class="area"></div>`; g.appendChild(d);
      grafico(d.querySelector('.area'), { tipo, pontos: pts, unidade: un, casas: k2 === 'sono' ? 1 : 0, series: [{ k: k2, nome, cor }] });
    }
  }

  // ---------- calendário ----------
  let calMes = null; // 'AAAA-MM'
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function irParaDia(k) {
    if (!k) return;
    if (k > hoje()) k = hoje();
    diaAtual = k; desenhar();
  }
  function abrirCalendario() {
    calMes = diaAtual.slice(0, 7); desenharCalendario(); $('#calData').value = diaAtual; $('#calData').max = hoje();
    const d = $('#dlgCalendario');
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
  }
  function desenharCalendario() {
    const [a, m] = calMes.split('-').map(Number);
    $('#calMes').textContent = `${MESES[m - 1]} ${a}`;
    const primeiro = new Date(a, m - 1, 1), nDias = new Date(a, m, 0).getDate();
    const ks = Object.keys(dias).sort();
    $('#calAnt').disabled = !ks.length || calMes <= ks[0].slice(0, 7);
    $('#calProx').disabled = calMes >= hoje().slice(0, 7);
    let h = '';
    for (let i = 0; i < primeiro.getDay(); i++) h += '<span></span>';
    const notas = [];
    for (let d = 1; d <= nDias; d++) {
      const k = `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const futuro = k > hoje();
      let cor = '', titulo = '', nota = '';
      if (dias[k]) {
        const r = avaliar(k);
        if (r.recuperacao) { cor = COR_REC[r.recuperacao.nivel]; nota = r.recuperacao.nota; notas.push(nota); titulo = `Recuperação ${nota}%`; }
        else { cor = 'var(--texto2)'; titulo = 'Com dados'; }
        if (r.dia.sono) titulo += ` · sono ${C.hm(r.dia.sono.minutos)}`;
      }
      const evs = eventosHelyx(k);
      if (evs.length) titulo += ' · ' + evs.map((e) => e.texto).join(' · ');
      h += `<button class="cal-dia ${k === diaAtual ? 'sel' : ''} ${k === hoje() ? 'hoje' : ''} ${dias[k] ? '' : 'vazio'}" data-k="${k}" ${futuro ? 'disabled' : ''} title="${titulo}">
        <span class="n">${d}</span>${evs.length ? `<b class="cal-ev" title="${esc(evs.map((e) => e.texto).join(', '))}">${evs.some((e) => e.tipo === 'consulta') ? '✚' : '●'}</b>` : ''}${cor ? `<i style="background:${cor}"></i>` : ''}${nota !== '' ? `<small>${nota}</small>` : ''}</button>`;
    }
    $('#calGrade').innerHTML = h;
    const comDados = Object.keys(dias).filter((k) => k.startsWith(calMes)).length;
    $('#calResumo').textContent = comDados ? `${comDados} dia(s) com dados neste mês${notas.length ? ` · recuperação média ${Math.round(notas.reduce((x, y) => x + y, 0) / notas.length)}%` : ''}` : 'Nenhum dado neste mês.';
  }
  const mudarMes = (n) => { const [a, m] = calMes.split('-').map(Number); const d = new Date(a, m - 1 + n, 1); calMes = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; desenharCalendario(); };
  $('#diaTitulo').addEventListener('click', abrirCalendario);
  $('#calAnt').addEventListener('click', () => mudarMes(-1));
  $('#calProx').addEventListener('click', () => mudarMes(1));
  $('#calFechar').addEventListener('click', () => { const d = $('#dlgCalendario'); d.close ? d.close() : d.removeAttribute('open'); });
  $('#calGrade').addEventListener('click', (e) => { const b = e.target.closest('.cal-dia'); if (!b || b.disabled) return; irParaDia(b.dataset.k); $('#dlgCalendario').close(); });
  $$('[data-cal]').forEach((b) => b.addEventListener('click', () => {
    const ks = Object.keys(dias).sort();
    const alvo = { hoje: hoje(), ontem: C.somaDias(hoje(), -1), semana: C.somaDias(hoje(), -7), ultimo: ks[ks.length - 1] }[b.dataset.cal];
    irParaDia(alvo); $('#dlgCalendario').close();
  }));
  $('#calData').addEventListener('change', (e) => { if (e.target.value) { irParaDia(e.target.value); $('#dlgCalendario').close(); } });
  $('#dlgCalendario').addEventListener('click', (e) => { if (e.target.id === 'dlgCalendario') e.target.close(); });

  // deslizar para os lados troca o dia (telas Início, Saúde e Diário)
  let toqueX = null, toqueY = null;
  $('main').addEventListener('touchstart', (e) => { toqueX = e.touches[0].clientX; toqueY = e.touches[0].clientY; }, { passive: true });
  $('main').addEventListener('touchend', (e) => {
    if (toqueX === null || telaAtual === 'mais') return;
    const dx = e.changedTouches[0].clientX - toqueX, dy = e.changedTouches[0].clientY - toqueY;
    toqueX = null;
    if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
    if (dx > 0 && !$('#diaAnterior').disabled) $('#diaAnterior').click();
    if (dx < 0 && !$('#diaSeguinte').disabled) $('#diaSeguinte').click();
  }, { passive: true });

  // ---------- valores de referência ----------
  // Faixas gerais para adultos em repouso. HRV e temperatura do pulso não têm faixa geral útil: valem a sua faixa pessoal.
  const REF = {
    fcRepouso: { txt: '60–100', min: 60, max: 100, nota: 'Atletas e pessoas muito ativas podem ficar abaixo de 60.' },
    hrv: { txt: 'pessoal', nota: 'Varia muito com a idade e de pessoa para pessoa: compare com a sua faixa.' },
    respiracao: { txt: '12–20', min: 12, max: 20 },
    oxigenio: { txt: '95–100', min: 95, max: 100 },
    temperatura: { txt: 'pessoal', nota: 'O relógio mede a pele do pulso; vale a variação em relação ao seu normal.' },
  };
  const fmtV = (v, casas) => (Number.isFinite(v) ? (casas ? v.toFixed(casas).replace('.', ',') : Math.round(v)) : '--');
  const faixaTxt = (m) => (m.faixa ? `${fmtV(m.faixa[0], m.casas)}–${fmtV(m.faixa[1], m.casas)}` : '—');
  const foraGeral = (k, v) => { const r = REF[k]; return r && r.min !== undefined && Number.isFinite(v) && (v < r.min || v > r.max); };
  function refSono() { const i = C.idadeDe(estado.cfg, diaAtual); return i && i >= 65 ? '7–8 h' : '7–9 h'; }

  // ---------- painel holográfico (tema Holo) ----------
  const CORPO = 'M92,70 L72,77 Q60,81 57,95 L49,150 L41,204 Q39,214 45,216 L51,214 L59,160 L67,119 L70,152 L68,206 L72,262 L74,330 L72,371 Q71,381 80,381 L90,381 L93,372 L95,300 L98,240 L100,233 L102,240 L105,300 L107,372 L110,381 L120,381 Q129,381 128,371 L126,330 L128,262 L132,206 L130,152 L133,119 L141,160 L149,214 L155,216 Q161,214 159,204 L151,150 L143,95 Q140,81 128,77 L108,70 L108,60 L92,60 Z';
  function painelHolo(r) {
    const d = r.dia, mon = C.monitorSaude(dias, diaAtual);
    const cor = r.recuperacao ? COR_REC[r.recuperacao.nivel] : 'var(--holo)';
    const v = (k) => mon.find((m) => m.k === k);
    const chip = (m, pos) => {
      if (!m) return '';
      const ok = Number.isFinite(m.valor);
      const val = ok ? (m.casas ? m.valor.toFixed(m.casas).replace('.', ',') : Math.round(m.valor)) : '--';
      const st = m.status === 'fora' || foraGeral(m.k, m.valor) ? 'fora' : m.status === 'normal' ? 'ok' : '';
      const ref = REF[m.k];
      return `<div class="holo-chip ${pos} ${st}"><span>${m.nome.replace('Frequência respiratória', 'Respiração').replace('Oxigênio no sangue', 'SpO₂').replace('Temperatura do pulso', 'Temp. pulso')}</span><b>${val}<small>${ok ? m.un : ''}</small></b>
        <em>${ref && ref.min !== undefined ? `ref ${ref.txt}<br>` : ''}seu ${faixaTxt(m)}</em></div>`;
    };
    const naFaixa = mon.filter((m) => m.status === 'normal').length, medidos = mon.filter((m) => m.status === 'normal' || m.status === 'fora').length;
    return `<div class="holo-painel" style="--corpo:${cor}">
      <div class="holo-cab"><span>SCAN // ${fmtData(diaAtual, { day: '2-digit', month: '2-digit' })}</span><span>${r.recuperacao ? 'RECUPERAÇÃO ' + TXT_REC[r.recuperacao.nivel].toUpperCase() : medidos ? `${naFaixa}/${medidos} NA FAIXA` : 'CALIBRANDO'}</span></div>
      <div class="holo-palco">
        <svg class="holo-svg" viewBox="0 0 200 420" aria-hidden="true">
          <defs>
            <pattern id="gradeCorpo" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M6 0H0V6" fill="none" stroke="var(--corpo)" stroke-width=".55" opacity=".75"/></pattern>
            <clipPath id="clipCorpo"><ellipse cx="100" cy="36" rx="19" ry="23"/><path d="${CORPO}"/></clipPath>
            <linearGradient id="varredura" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--corpo)" stop-opacity="0"/><stop offset=".5" stop-color="var(--corpo)" stop-opacity=".9"/><stop offset="1" stop-color="var(--corpo)" stop-opacity="0"/></linearGradient>
            <filter id="brilho" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          </defs>
          <g class="holo-aneis">
            <circle cx="100" cy="210" r="96" fill="none" stroke="var(--holo)" stroke-width=".6" stroke-dasharray="2 5" opacity=".55"/>
            <g class="gira"><circle cx="100" cy="210" r="86" fill="none" stroke="var(--holo)" stroke-width="1.4" stroke-dasharray="40 14 6 14" opacity=".55"/></g>
            <g class="gira-inv"><circle cx="100" cy="210" r="76" fill="none" stroke="var(--holo)" stroke-width=".7" stroke-dasharray="1 3" opacity=".7"/></g>
          </g>
          <g class="holo-base">
            <ellipse cx="100" cy="392" rx="70" ry="13" fill="none" stroke="var(--holo)" stroke-width="1.2" opacity=".8"/>
            <ellipse cx="100" cy="392" rx="52" ry="9" fill="none" stroke="var(--holo)" stroke-width=".7" stroke-dasharray="3 3" opacity=".8"/>
            <ellipse cx="100" cy="392" rx="30" ry="5" fill="var(--holo)" opacity=".35" filter="url(#brilho)"/>
          </g>
          <g filter="url(#brilho)">
            <g clip-path="url(#clipCorpo)"><rect width="200" height="420" fill="url(#gradeCorpo)"/><rect width="200" height="420" fill="var(--corpo)" opacity=".12"/>
              <rect class="varre" x="0" y="0" width="200" height="40" fill="url(#varredura)" opacity=".55"/></g>
            <ellipse cx="100" cy="36" rx="19" ry="23" fill="none" stroke="var(--corpo)" stroke-width="1.2"/>
            <path d="${CORPO}" fill="none" stroke="var(--corpo)" stroke-width="1.2" stroke-linejoin="round"/>
          </g>
        </svg>
        <div class="holo-resumo esq">Recuperação ${r.recuperacao ? r.recuperacao.nota + '%' : '--'} · HRV ${n0(d.hrv)} ms<br>FC repouso ${n0(d.fcRepouso)} bpm · Sono ${d.sono ? C.hm(d.sono.minutos) : '--'}</div>
        <div class="holo-resumo dir">Esforço ${r.esforco ? n1(r.esforco.valor) : '--'} / 21<br>Passos ${d.passos ? Math.round(d.passos).toLocaleString('pt-BR') : '--'}</div>
      </div>
      <div class="holo-onda" aria-hidden="true">${Array.from({ length: 48 }, (_, i) => `<i style="height:${(18 + 70 * Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.21))).toFixed(0)}%;animation-delay:${(i * 0.04).toFixed(2)}s"></i>`).join('')}</div>
    </div>`;
  }

  // ---------- cartão de sinais vitais ----------
  function cartaoVitais(dHoje) {
    const k = diaAtual;
    const mon = C.monitorSaude(dias, k);
    const ultimo = (f) => { for (let i = 0; i < 120; i++) { const x = dias[C.somaDias(k, -i)]; if (x) { const v = f(x); if (Number.isFinite(v)) return { v, data: x.data, hoje: i === 0 }; } } return null; };
    const faixa = (f, piso) => { const v = []; for (let i = 1; i <= 30; i++) { const x = dias[C.somaDias(k, -i)]; if (x) { const y = f(x); if (Number.isFinite(y)) v.push(y); } } if (v.length < 5) return null; const m = v.reduce((a, b) => a + b, 0) / v.length; const sd = Math.max(Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)), piso); return [m - 2 * sd, m + 2 * sd]; };
    const linhas = mon.map((m) => ({ nome: m.nome.replace('Frequência respiratória', 'Respiração').replace('Oxigênio no sangue', 'Oxigênio (SpO₂)').replace('Temperatura do pulso', 'Temp. do pulso'), un: m.un, casas: m.casas, faixa: m.faixa, ref: REF[m.k], ult: ultimo((x) => x[m.k]), k: m.k }));
    const fccam = ultimo((x) => x.x.fccam), vel = ultimo((x) => x.x.velcam);
    if (fccam) linhas.push({ nome: 'FC caminhando', un: 'bpm', casas: 0, faixa: faixa((x) => x.x.fccam, 2), ult: fccam, ref: null });
    if (vel) linhas.push({ nome: 'Velocidade ao caminhar', un: 'km/h', casas: 1, faixa: faixa((x) => x.x.velcam, 0.15), ult: vel, ref: { txt: '≥ 3,6', min: 3.6, max: 99 } });
    let ok = 0, medidos = 0;
    const html = linhas.map((l) => {
      const v = l.ult ? l.ult.v : NaN;
      const fora = l.faixa && Number.isFinite(v) && (v < l.faixa[0] || v > l.faixa[1]);
      const foraG = l.ref && l.ref.min !== undefined && Number.isFinite(v) && (v < l.ref.min || v > l.ref.max) && l.k !== 'fcRepouso';
      const antigo = l.ult && !l.ult.hoje;
      if (l.ult && l.ult.hoje && l.faixa) { medidos++; if (!fora && !foraG) ok++; }
      const cor = !l.ult ? 'var(--texto2)' : antigo ? 'var(--texto2)' : fora || foraG ? 'var(--rec-ruim)' : l.faixa ? 'var(--rec-bom)' : 'var(--texto)';
      let barra = '';
      if (l.faixa && Number.isFinite(v)) {
        const [a, b] = l.faixa, larg = b - a, mn = a - larg / 2, mx = b + larg / 2;
        barra = `<div class="vt-barra"><div class="vt-ok"></div><div class="vt-pt" style="left:${Math.max(2, Math.min(98, ((v - mn) / (mx - mn)) * 100))}%;background:${cor}"></div></div>`;
      }
      const refTxt = [l.ref && l.ref.min !== undefined ? `ref ${l.ref.txt}` : '', l.faixa ? `sua ${fmtV(l.faixa[0], l.casas)}–${fmtV(l.faixa[1], l.casas)}` : 'calibrando', antigo ? `<b style="color:var(--rec-medio)">último em ${fmtData(l.ult.data, { day: '2-digit', month: '2-digit' })}</b>` : ''].filter(Boolean).join(' · ');
      return `<div class="vt-linha"><div class="vt-topo"><span class="vt-nome">${l.nome}</span><span class="vt-val" style="color:${antigo ? 'var(--texto)' : cor}">${l.ult ? fmtV(v, l.casas) : '--'} <small>${l.ult ? l.un : ''}</small></span></div>${barra}<div class="vt-ref">${refTxt}</div></div>`;
    }).join('');
    if (!html) return '';
    return `<div class="cartao toque" data-ir="saude"><div class="cartao-topo"><span class="rot-maiusc">Sinais vitais</span>${medidos ? `<span class="chip ${ok === medidos ? 'ok' : 'fora'}">${ok}/${medidos} na faixa</span>` : '<span class="sub">sem medição hoje</span>'}</div>${html}
      <p class="sub" style="margin:8px 0 0">Ponto verde = dentro da sua faixa (últimos 30 dias). Quando não há medição no dia, aparece o último valor, com a data.</p></div>`;
  }

  // ---------- Coração, corpo e mobilidade ----------
  function alturaCm() {
    if (estado.cfg.altura) return estado.cfg.altura;
    for (let i = 0; i < 3650; i++) { const x = dias[C.somaDias(diaAtual, -i)]; if (x && Number.isFinite(x.x?.altura)) return x.x.altura; }
    return null;
  }
  function cartaoCoracaoCorpo() {
    const R = (f, n) => C.resumoCampo(dias, diaAtual, f, n);
    const idade = C.idadeDe(estado.cfg, diaAtual);
    const itens = [];
    const quando = (u) => (u.data === diaAtual ? 'hoje' : fmtData(u.data, { day: '2-digit', month: '2-digit', year: u.data.slice(0, 4) === diaAtual.slice(0, 4) ? undefined : '2-digit' }));
    const add = (rot, u, txt, un, ref, cor) => itens.push(`<div class="mini"><div class="rot">${rot}</div><div class="v" ${cor ? `style="color:${cor}"` : ''}>${txt}${un ? `<small>${un}</small>` : ''}</div><div class="ref-mini">${ref}</div><div class="rot" style="margin-top:2px">${quando(u)}</div></div>`);
    const bom = 'var(--rec-bom)', medio = 'var(--rec-medio)', ruim = 'var(--rec-ruim)';

    const fccam = R((x) => x.x.fccam);
    if (fccam.ultimo) add('FC caminhando', fccam.ultimo, fmtV(fccam.ultimo.v, 0), 'bpm', Number.isFinite(fccam.media) ? `menor = melhor · média 30d ${fmtV(fccam.media, 0)}` : 'menor = melhor');
    const fcrec = R((x) => x.x.fcrec, 60);
    if (fcrec.ultimo) add('Recup. cardíaca', fcrec.ultimo, fmtV(fcrec.ultimo.v, 0), 'bpm', 'ref: queda acima de 12', fcrec.ultimo.v > 12 ? bom : ruim);
    const pas = R((x) => x.x.pas, 60), pad = R((x) => x.x.pad, 60);
    if (pas.ultimo && pad.ultimo) { const a = pas.ultimo.v, b = pad.ultimo.v; add('Pressão', pas.ultimo, `${Math.round(a)}/${Math.round(b)}`, 'mmHg', 'ideal abaixo de 120/80', a >= 140 || b >= 90 ? ruim : a >= 120 || b >= 80 ? medio : bom); }
    const vo2 = R((x) => x.vo2max, 365);
    if (vo2.ultimo) { const esp = idade ? 47 - 0.32 * (idade - 20) : null; add('VO₂ máx.', vo2.ultimo, fmtV(vo2.ultimo.v, 1), '', esp ? `ref p/ idade: ${fmtV(esp, 0)} ou mais` : 'maior = melhor', esp ? (vo2.ultimo.v >= esp ? bom : medio) : ''); }
    const peso = R((x) => x.x.peso, 3650);
    const alt = alturaCm();
    if (peso.ultimo) {
      const faixa = alt ? `peso saudável p/ ${fmtV(alt, 0)} cm: ${fmtV(18.5 * (alt / 100) ** 2, 0)}–${fmtV(24.9 * (alt / 100) ** 2, 0)} kg` : 'informe a altura em Mais';
      add('Peso', peso.ultimo, fmtV(peso.ultimo.v, 1), 'kg', faixa);
    }
    // IMC: o do app Saúde, ou calculado pelo peso e altura
    const imcReg = R((x) => x.x.imc, 3650);
    let imc = null, imcU = null;
    if (imcReg.ultimo && (!peso.ultimo || imcReg.ultimo.data >= peso.ultimo.data)) { imc = imcReg.ultimo.v; imcU = imcReg.ultimo; }
    else if (peso.ultimo && alt) { imc = peso.ultimo.v / (alt / 100) ** 2; imcU = peso.ultimo; }
    if (imc) {
      const cls = imc < 18.5 ? ['abaixo do peso', medio] : imc < 25 ? ['peso normal', bom] : imc < 30 ? ['sobrepeso', medio] : ['obesidade', ruim];
      add('IMC', imcU, fmtV(imc, 1), '', `${cls[0]} · ref 18,5–24,9`, cls[1]);
    }
    const vel = R((x) => x.x.velcam);
    if (vel.ultimo) add('Velocidade', vel.ultimo, fmtV(vel.ultimo.v, 1), 'km/h', 'ref 3,6 ou mais', vel.ultimo.v >= 3.6 ? bom : ruim);
    const est = R((x) => x.x.estab);
    if (est.ultimo) add('Estabilidade', est.ultimo, fmtV(est.ultimo.v, 0), '%', 'maior = menor risco de queda');
    const gli = R((x) => x.x.glicose, 60);
    if (gli.ultimo) add('Glicemia', gli.ultimo, fmtV(gli.ultimo.v, 0), 'mg/dL', 'jejum 70–99', gli.ultimo.v >= 126 ? ruim : gli.ultimo.v >= 100 ? medio : bom);
    if (!itens.length) return '';
    return `<div class="cartao toque" data-ir="saude"><div class="cartao-topo"><span class="rot-maiusc">Coração, corpo e mobilidade</span><span class="seta">›</span></div><div class="grade2">${itens.join('')}</div>
      <p class="sub" style="margin:8px 0 0">Referências gerais para adultos. Data embaixo de cada valor: quando foi medido.</p></div>`;
  }

  // mostrador de frequência respiratória (último valor medido, com referência 12–20 rpm)
  function mostradorRespiracao() {
    let u = null;
    for (let i = 0; i < 365 && !u; i++) { const x = dias[C.somaDias(diaAtual, -i)]; if (x && Number.isFinite(x.respiracao)) u = { v: x.respiracao, data: x.data, hoje: i === 0 }; }
    if (!u) return `<button class="mostrador" data-ir="saude">${anel(NaN, '', '–')}<div class="nome">RESPIRAÇÃO</div><div class="estado">sem dados</div><div class="ref">ref 12–20 rpm</div></button>`;
    const dentro = u.v >= 12 && u.v <= 20;
    const cor = dentro ? 'var(--rec-bom)' : 'var(--rec-ruim)';
    // anel: escala 0–30 rpm
    return `<button class="mostrador" data-ir="saude">${anel(u.v / 30, cor, n1(u.v))}<div class="nome">RESPIRAÇÃO</div>
      <div class="estado">${n1(u.v)} rpm · ${dentro ? 'normal' : u.v < 12 ? 'abaixo da ref.' : 'acima da ref.'}${u.hoje ? '' : ` · ${fmtData(u.data, { day: '2-digit', month: '2-digit' })}`}</div><div class="ref">ref 12–20 rpm (no sono)</div></button>`;
  }

  // ---------- INÍCIO ----------
  function desenharInicio() {
    const el = $('#tela-inicio');
    if (!estado.amostras.length) {
      el.innerHTML = `<div class="cartao" style="margin-top:12px"><h2>Bem-vindo ao Fluydra</h2>
        <p class="sub">Sono, recuperação, esforço e estresse a partir do seu Apple Watch, comparados com o seu próprio normal. Configure o Atalho do iPhone para trazer os dados, ou veja o app funcionando com dados de exemplo.</p>
        <div class="linha-botoes"><button class="btn" data-acao="guia">Configurar o Atalho</button><button class="btn sec" data-acao="exemplo">Ver exemplo</button></div></div>`;
      return;
    }
    const r = avaliar(diaAtual), d = r.dia;
    const e = r.esforco;
    const B = { avisos: '', holo: '', dials: '', vitais: '', estresse: '', semana: '', atividade: '', noite: '', plano: '', esforco: '', mais: '', coach: '' };
    B.holo = (estado.cfg.tema || 'holo') === 'holo' ? painelHolo(r) : '';
    B.dials = `<div class="mostradores">
      ${mostradorRespiracao()}
      <button class="mostrador" data-det="recuperacao">${anel(r.recuperacao ? r.recuperacao.nota / 100 : NaN, r.recuperacao ? COR_REC[r.recuperacao.nivel] : '', r.recuperacao ? r.recuperacao.nota + '%' : '–')}<div class="nome">RECUPERAÇÃO</div><div class="estado">${r.recuperacao ? TXT_REC[r.recuperacao.nivel] : r.calibrando ? 'calibrando' : 'sem dados'}</div><div class="ref">bom ≥67 · baixo &lt;34</div></button>
      <button class="mostrador" data-det="esforco">${anel(e ? e.valor / 21 : NaN, 'var(--esforco)', e ? n1(e.valor) : '–')}<div class="nome">ESFORÇO</div><div class="estado">${e ? (e.valor >= 18 ? 'Máximo' : e.valor >= 14 ? 'Alto' : e.valor >= 10 ? 'Moderado' : 'Leve') : 'sem dados'}</div><div class="ref">${r.esforcoAlvo ? `hoje ${r.esforcoAlvo[0]}–${r.esforcoAlvo[1]}` : 'escala 0–21'}</div></button>
    </div>`;

    B.vitais = cartaoVitais(d);
    if (exemploMisturado()) B.avisos += `<div class="cartao aviso-sono"><div class="rot-maiusc">Dados de exemplo misturados</div>
      <p style="margin:6px 0 8px">Este aparelho tem dados de exemplo junto com os seus. Eles alteram as médias, as notas e as faixas.</p>
      <button class="btn largo" data-acao="limparExemplo">Remover dados de exemplo</button></div>`;
    {
      let noites = 0, comDados = 0;
      for (let i = 0; i < 14; i++) { const x = dias[C.somaDias(diaAtual, -i)]; if (x) { comDados++; if (x.sono) noites++; } }
      if (comDados >= 7 && noites <= 2) B.avisos += `<div class="cartao aviso-sono"><div class="rot-maiusc">O sono não está chegando</div>
        <p style="margin:6px 0 4px">Nas últimas 2 semanas, chegaram dados do relógio, mas ${noites ? 'quase nenhuma noite de sono' : 'nenhuma noite de sono'}. Sem o sono, ficam de fora o Plano de sono, a nota de Sono e parte da Recuperação.</p>
        <ol class="sub" style="margin:4px 0 0;padding-left:18px"><li>No iPhone: app <b>Saúde → Sono → Configurar</b> (ou "Horário de Sono") e ligue <b>Rastrear o Sono com o Apple Watch</b>.</li>
        <li>Durma com o relógio, com pelo menos 30% de bateria (carregue antes de deitar, por exemplo no banho).</li>
        <li>O Watch precisa estar no <b>Foco Sono</b> (liga sozinho no horário configurado).</li></ol></div>`;
    }
    if (r.calibrando) B.avisos += `<div class="cartao"><b>Aprendendo o seu normal</b><p class="sub" style="margin:4px 0 0">A recuperação compara HRV e FC de repouso com a sua média. ${r.calibrando.faltam ? `Faltam ${r.calibrando.faltam} dia(s) de dados.` : ''} Importe 30 dias no Atalho para começar já calibrado.</p></div>`;

    // Resumo da semana (7 dias × 7 dias anteriores, com minigráfico de 14 dias)
    B.semana = resumoSemana();

    // Última noite
    if (d.sono) {
      const s2 = d.sono, est = s2.estagios;
      const partes = est ? [['profundo', est.profundo], ['essencial', est.essencial], ['rem', est.rem], ['acordado', s2.acordado]].filter((p) => p[1] > 0) : [];
      const tot = partes.reduce((a, p) => a + p[1], 0) || 1;
      B.noite = `<div class="cartao toque" data-det="sono"><div class="cartao-topo"><span class="rot-maiusc">Última noite</span><span class="seta">›</span></div>
        <div class="grade2">
          <div class="mini"><div class="rot">Dormiu</div><div class="v">${C.hm(s2.minutos)}</div></div>
          <div class="mini"><div class="rot">Deitou · acordou</div><div class="v" style="font-size:15px">${fmtHora(s2.deitar)} · ${fmtHora(s2.levantar)}</div></div>
          <div class="mini"><div class="rot">Eficiência</div><div class="v">${Math.round(s2.eficiencia * 100)}<small>%</small></div></div>
        </div>
        ${partes.length ? `<div class="estagios">${partes.map(([k2, v]) => `<span style="flex:${v / tot};background:${COR[k2]}"></span>`).join('')}</div>
        <div class="legenda">${partes.map(([k2, v]) => `<span><i style="background:${COR[k2]}"></i>${NOME_EST[k2]} ${C.hm(v)}</span>`).join('')}</div>` : ''}</div>`;
    }

    // Esforço sugerido
    if (r.esforcoAlvo) {
      const [a, b] = r.esforcoAlvo;
      B.esforco = `<div class="cartao toque" data-det="esforco"><div class="cartao-topo"><span class="rot-maiusc">Esforço sugerido hoje</span><span class="seta">›</span></div>
        <div class="grande">${a}–${b}<small>${e ? `agora ${n1(e.valor)}` : ''}</small></div>
        <div class="regua"><div class="faixa" style="left:${(a / 21) * 100}%;width:${((b - a) / 21) * 100}%"></div>${e ? `<div class="marcador" style="left:${(e.valor / 21) * 100}%"></div>` : ''}</div>
        <div class="regua-rot"><span>0 leve</span><span>10</span><span>14</span><span>21 máximo</span></div>
        <p class="sub" style="margin:8px 0 0">${r.recuperacao.nota >= 67 ? 'Recuperação alta: o corpo aguenta um dia puxado.' : r.recuperacao.nota >= 34 ? 'Recuperação moderada: treine, mas sem buscar recorde.' : 'Recuperação baixa: atividade leve e descanso ativo.'}</p></div>`;
    }

    // Plano de sono
    const plano = diaAtual === hoje() ? C.planoSono(dias, diaAtual, estado.cfg) : null;
    if (plano && plano.opcoes) {
      const nec = plano.necessidade;
      B.plano = `<div class="cartao toque" data-det="sono"><div class="cartao-topo"><span class="rot-maiusc">Plano de sono para esta noite</span><span class="seta">›</span></div>
        <div class="sub" style="margin-bottom:10px">Para acordar às <b style="color:var(--texto)">${plano.acordar}</b> você precisa de <b style="color:var(--texto)">${C.hm(nec.total)}</b> (meta ${C.hm(nec.base)}${nec.divida ? ` + dívida ${C.hm(nec.divida)}` : ''}${nec.esforco ? ` + esforço ${C.hm(nec.esforco)}` : ''})</div>
        <div class="plano">${plano.opcoes.map((o, i) => `<div class="opc ${i === 1 ? 'destaque' : ''}"><span>${o.nome} <span class="pct">${o.pct}%</span></span><span class="pct">${C.hm(o.horas)}</span><b>${o.deitar}</b></div>`).join('')}</div>
        <p class="sub" style="margin:8px 0 0">Horário para deitar, já contando ~15 min para pegar no sono.</p></div>`;
    }

    // Estresse
    if (r.estresse) {
      const v = r.estresse.escala;
      B.estresse = `<div class="cartao"><div class="cartao-topo"><span class="rot-maiusc">Monitor de estresse</span><button class="btn pequeno sec" data-acao="respirar">Respirar</button></div>
        <div class="grande">${n1(v)}<small>de 3 · ${v >= 2 ? 'alto' : v >= 1 ? 'moderado' : 'baixo'}</small></div>
        <div class="regua estresse"><div class="marcador" style="left:${(v / 3) * 100}%"></div></div>
        <div class="regua-rot"><span>0</span><span>1</span><span>2</span><span>3</span></div>
        <p class="sub" style="margin:8px 0 0;cursor:pointer" data-det="estresse">Estimado pela HRV e FC de repouso em relação ao seu normal. Ver histórico ›</p></div>`;
    }

    // Atividade (o dia escolhido; se ainda vazio, mostra o dia anterior)
    {
      const ontemK = C.somaDias(diaAtual, -1), dOntem = dias[ontemK];
      const temAtiv = (x) => x && (x.passos || x.energia || x.exercicio || x.aneis || Number.isFinite(x.x?.empe) || Number.isFinite(x.x?.luz));
      const da = temAtiv(d) ? d : temAtiv(dOntem) ? dOntem : null;
      if (da) {
        const ehOntem = da !== d;
        const it = [];
        const mi = (rot, v, un, cor) => it.push(`<div class="mini"><div class="rot">${rot}</div><div class="v" ${cor ? `style="color:${cor}"` : ''}>${v}${un ? `<small>${un}</small>` : ''}</div></div>`);
        if (da.passos) mi('Passos', Math.round(da.passos).toLocaleString('pt-BR'), '', da.passos >= (estado.cfg.metaPassos || 7500) ? 'var(--rec-bom)' : '');
        if (da.energia) mi('Calorias ativas', Math.round(da.energia), 'kcal');
        if (da.exercicio) mi('Exercício', Math.round(da.exercicio), 'min', da.exercicio >= (estado.cfg.metaExercicio || 30) ? 'var(--rec-bom)' : '');
        if (Number.isFinite(da.x?.empe)) mi('Em pé', C.hm(da.x.empe), '');
        if (Number.isFinite(da.x?.luz)) mi('Luz do dia', Math.round(da.x.luz), 'min', da.x.luz >= 30 ? 'var(--rec-bom)' : '');
        const fcDia = Number.isFinite(da.fcMedia) ? `<p class="sub" style="margin:8px 0 0">Frequência cardíaca no dia: média ${n0(da.fcMedia)} · mín. ${n0(da.fcMin)} · máx. ${n0(da.fcMax)} bpm</p>` : '';
        B.atividade = `<div class="cartao toque" data-ir="treinos"><div class="cartao-topo"><span class="rot-maiusc">Atividade${ehOntem ? ' de ontem' : ''}</span><span class="seta">›</span></div>
          ${da.aneis ? `<div class="aneis-mini">${aneisAtividade(da.aneis)}</div>` : ''}
          <div class="grade2">${it.join('')}</div>${fcDia}</div>`;
      }
    }

    // Último treino
    {
      let ult = null;
      for (let i = 0; i < 30 && !ult; i++) { const x = dias[C.somaDias(diaAtual, -i)]; if (x && x.treinos && x.treinos.length) ult = x.treinos.slice().sort((a, b) => b.ini - a.ini)[0]; }
      if (ult) B.mais += `<div class="cartao toque" data-ir="treinos"><div class="cartao-topo"><span class="rot-maiusc">Último treino</span><span class="seta">›</span></div>
        <div class="grande" style="font-size:22px">${esc(ult.tipo)}<small>${fmtData(C.chaveDia(ult.ini), { weekday: 'short', day: '2-digit', month: '2-digit' })} ${fmtHora(ult.ini)}</small></div>
        <div class="treino-n" style="margin-top:6px"><span>${C.hm(ult.min || 0)}</span>${ult.kcal ? `<span>${ult.kcal} kcal</span>` : ''}${ult.dist ? `<span>${n1(ult.dist)} km</span>` : ''}${ult.fcMed ? `<span>FC média ${ult.fcMed}${ult.fcMax ? ` · máx. ${ult.fcMax}` : ''}</span>` : ''}</div></div>`;
    }

    // Coração, corpo e mobilidade (últimos valores, com referência)
    B.mais += cartaoCoracaoCorpo();

    // Metas e sequências
    const mts = C.metas(dias, diaAtual, metasCfg());
    if (mts.length) B.mais += `<div class="cartao"><div class="cartao-topo"><span class="rot-maiusc">Metas</span><span class="sub">últimos 7 dias</span></div>
      ${mts.map((g) => `<div class="meta"><span class="meta-st ${g.hoje === true ? 'ok' : g.hoje === false ? 'nao' : ''}">${g.hoje === true ? '✓' : g.hoje === false ? '✕' : '…'}</span>
        <span class="meta-nome">${g.nome}${g.sequencia >= 2 ? ` <span class="seq">🔥 ${g.sequencia} dias</span>` : ''}</span>
        <span class="meta-sem">${g.semana.map((v) => `<i class="${v === true ? 'ok' : v === false ? 'nao' : ''}"></i>`).join('')}</span></div>`).join('')}
      <p class="sub" style="margin:8px 0 0">Melhor sequência (120 dias): ${mts.map((g) => `${g.nome.toLowerCase()} ${g.melhor}`).join(' · ')}. Ajuste as metas em Mais.</p></div>`;

    // Próxima consulta (Helyx)
    const prox = proximaConsulta();
    if (prox) B.mais += `<div class="cartao toque" data-ir="saude"><div class="cartao-topo"><span class="rot-maiusc">Próxima consulta</span><span class="seta">›</span></div>
      <div class="grande" style="font-size:22px">${fmtData(prox.date, { weekday: 'long', day: '2-digit', month: 'long' })}${prox.time ? ` · ${prox.time}` : ''}</div>
      <p class="sub" style="margin:4px 0 0">${esc([prox.specialty, prox.medico, prox.location].filter(Boolean).join(' · ') || 'Consulta')} — do Helyx. O relatório para o médico está em Mais.</p></div>`;

    // Diário
    const resp = estado.diario[diaAtual];
    if (!resp || !Object.keys(resp).length) B.mais += `<div class="cartao toque" data-ir="diario"><div class="cartao-topo"><span class="rot-maiusc">Diário</span><span class="seta">›</span></div><p class="sub" style="margin:0">Responda em 20 segundos o que você fez ontem (café, álcool, tela, treino…). Com o tempo o Fluydra mostra o que mais afeta a sua recuperação.</p></div>`;

    B.coach = `<h3 class="secao">Coach</h3><div class="dicas">${r.dicas.map((x) => `<div class="dica"><span class="ic" style="background:${x.tipo === 'alerta' ? 'var(--rec-ruim)' : x.tipo === 'aviso' ? 'var(--rec-medio)' : 'var(--rec-bom)'}">${x.tipo === 'bom' ? '✓' : '!'}</span><div><b>${esc(x.titulo)}</b><p>${esc(x.texto)}</p></div></div>`).join('')}</div>`;
    el.innerHTML = `<div class="ini-topo">
        <div class="ini-esq">${B.vitais}${B.estresse}</div>
        <div class="ini-centro">${B.holo}${B.dials}</div>
        <div class="ini-dir">${B.semana}${B.atividade}</div>
      </div>
      <div class="ini-faixa">${B.noite}${B.plano}${B.esforco}</div>
      <div class="ini-mais">${B.mais}</div>
      ${B.coach}
      ${B.avisos ? `<h3 class="secao">Avisos</h3><div class="ini-avisos">${B.avisos}</div>` : ''}
      <p class="rodape-nota">O Fluydra não é um dispositivo médico. As notas são estimativas comparadas com o seu próprio normal.</p>`;
  }

  // ---------- resumo da semana ----------
  function faisca(vals, cor) {
    const v = vals.map((x) => (Number.isFinite(x) ? x : null));
    const ok = v.filter((x) => x !== null);
    if (ok.length < 2) return '<svg class="faisca" viewBox="0 0 84 24"></svg>';
    const mn = Math.min(...ok), mx = Math.max(...ok), amp = mx - mn || 1;
    let d2 = '', ab = false, ultimo = null;
    v.forEach((x, i) => { if (x === null) { ab = false; return; } const px = (i / (v.length - 1)) * 80 + 2, py = 21 - ((x - mn) / amp) * 18; d2 += `${ab ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)} `; ab = true; ultimo = [px, py]; });
    return `<svg class="faisca" viewBox="0 0 84 24" aria-hidden="true"><path d="${d2}" fill="none" stroke="${cor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${ultimo ? `<circle cx="${ultimo[0]}" cy="${ultimo[1]}" r="2.6" fill="${cor}"/>` : ''}</svg>`;
  }
  function resumoSemana() {
    const ks14 = []; for (let i = 13; i >= 0; i--) ks14.push(C.somaDias(diaAtual, -i));
    const av = {}; const A = (k) => (av[k] = av[k] || C.avaliarDia(dias, k, estado.cfg));
    const linhas = [
      ['Recuperação', (k) => A(k).recuperacao?.nota, 0, '%', false, 'var(--rec-bom)'],
      ['Sono', (k) => (dias[k]?.sono ? dias[k].sono.minutos / 60 : NaN), 1, 'h', false, 'var(--sono)'],
      ['HRV', (k) => dias[k]?.hrv, 0, 'ms', false, 'var(--rem)'],
      ['FC de repouso', (k) => dias[k]?.fcRepouso, 0, 'bpm', true, 'var(--essencial)'],
      ['Esforço', (k) => A(k).esforco?.valor, 1, '', null, 'var(--esforco)'],
      ['Passos', (k) => (dias[k]?.passos > 0 ? dias[k].passos : NaN), 0, '', false, 'var(--esforco)'],
      ['Exercício', (k) => (dias[k]?.exercicio > 0 ? dias[k].exercicio : NaN), 0, 'min', false, 'var(--rec-medio)'],
    ];
    const med = (a) => { const v = a.filter(Number.isFinite); return v.length >= 3 ? v.reduce((x, y) => x + y, 0) / v.length : NaN; };
    const html = linhas.map(([nome, f, casas, un, menorMelhor, cor]) => {
      const vals = ks14.map(f);
      const atual = med(vals.slice(7)), ant = med(vals.slice(0, 7));
      if (!Number.isFinite(atual)) return '';
      let dif = '';
      if (Number.isFinite(ant)) {
        const dv = atual - ant, lim = 10 ** -casas / 2;
        if (Math.abs(dv) < Math.max(lim, Math.abs(ant) * 0.02)) dif = '<span class="sub">estável</span>';
        else { const bom = menorMelhor === null ? null : menorMelhor ? dv < 0 : dv > 0; dif = `<span style="color:${bom === null ? 'var(--texto2)' : bom ? 'var(--rec-bom)' : 'var(--rec-medio)'}">${dv > 0 ? '▲' : '▼'} ${nome === 'Sono' ? C.hm(Math.abs(dv) * 60) : nome === 'Passos' ? Math.round(Math.abs(dv)).toLocaleString('pt-BR') : fmtV(Math.abs(dv), casas)}</span>`; }
      }
      const valTxt = nome === 'Sono' ? C.hm(atual * 60) : nome === 'Passos' ? Math.round(atual).toLocaleString('pt-BR') : fmtV(atual, casas) + (un ? ` <small>${un}</small>` : '');
      return `<div class="sem-linha"><span class="sem-nome">${nome}</span>${faisca(vals, cor)}<span class="sem-val">${valTxt}</span><span class="sem-dif">${dif}</span></div>`;
    }).join('');
    if (!html) return '';
    return `<div class="cartao"><div class="cartao-topo"><span class="rot-maiusc">Resumo da semana</span><span class="sub">média 7 dias · vs. semana anterior</span></div>${html}
      <p class="sub" style="margin:8px 0 0">Minigráfico: últimos 14 dias. ▲▼ verde = melhorou, amarelo = piorou.</p></div>`;
  }

  // ---------- DETALHES ----------
  let sobAtual = null;
  function abrirDetalhe(tipo, redesenho) {
    sobAtual = tipo;
    const t = { sono: 'Sono', recuperacao: 'Recuperação', esforco: 'Esforço', estresse: 'Estresse', guia: 'Atalho do iPhone', tendencias: 'Tendências', relatorio: 'Relatório' }[tipo];
    $('#sobTitulo').textContent = t;
    $('#sobreposta').hidden = false;
    const el = $('#sobConteudo');
    if (tipo === 'guia') { el.innerHTML = guiaHtml(); return; }
    if (tipo === 'tendencias') { desenharTendencias(el); return; }
    if (tipo === 'relatorio') { desenharRelatorio(el); return; }
    const r = avaliar(diaAtual), d = r.dia, b = r.base;
    const titData = `<div class="sub" style="text-align:center">${fmtData(diaAtual, { weekday: 'long', day: '2-digit', month: 'long' })}</div>`;
    let h = titData;
    const cmp = (v, base, un, casas = 0) => (!Number.isFinite(v) || !Number.isFinite(base) ? 'sem linha de base ainda' : (Math.abs(v - base) < 0.5 * 10 ** -casas ? `igual ao seu normal (${base.toFixed(casas).replace('.', ',')})` : `${v - base >= 0 ? '+' : '−'}${Math.abs(v - base).toFixed(casas).replace('.', ',')} ${un} vs. seu normal (${base.toFixed(casas).replace('.', ',')})`));
    const linha = (n, val, c) => `<div class="linha-metr"><span class="n">${n}</span><span class="val">${val}</span>${c ? `<span class="cmp">${c}</span>` : ''}</div>`;

    if (tipo === 'sono') {
      const s = d.sono;
      h += `<div class="heroi">${anel(r.sono ? r.sono.desempenho / 100 : NaN, 'var(--sono)', r.sono ? r.sono.desempenho + '%' : '–', 'DESEMPENHO', 170, 11)}</div>`;
      if (s) {
        let barra = '', leg = '';
        if (s.estagios) {
          const partes = [['acordado', s.acordado], ['rem', s.estagios.rem], ['essencial', s.estagios.essencial], ['profundo', s.estagios.profundo]].filter((p) => p[1] > 0);
          const tot = partes.reduce((a, p) => a + p[1], 0);
          barra = `<div class="estagios">${partes.map(([k, v]) => `<span style="flex:${v / tot};background:${COR[k]}"></span>`).join('')}</div>`;
          leg = `<div class="legenda">${partes.map(([k, v]) => `<span><i style="background:${COR[k]}"></i>${NOME_EST[k]} ${C.hm(v)} (${Math.round((v / tot) * 100)}%)</span>`).join('')}</div>`;
        }
        h += `<div class="cartao"><div class="rot-maiusc">Fases do sono</div>${barra}${leg}</div>`;
        h += `<div class="cartao">
          ${linha('Horas de sono', C.hm(s.minutos), `necessidade da noite: ${C.hm(r.necessidade.total)}`)}
          ${linha('Horário', `${fmtHora(s.deitar)} – ${fmtHora(s.levantar)}`, '')}
          ${linha('Eficiência', Math.round(s.eficiencia * 100) + '%', `${C.hm(s.acordado)} acordado durante a noite`)}
          ${linha('Regularidade', Number.isFinite(r.sono.desvioHorario) ? Math.round(Math.max(0, 100 - r.sono.desvioHorario / 1.2)) + '%' : '–', Number.isFinite(r.sono.desvioHorario) ? `dormiu ${C.hm(r.sono.desvioHorario)} ${'fora do seu horário médio'}` : 'precisa de mais noites')}
          ${linha('Sono restaurador', Number.isFinite(r.sono.restaurador) ? Math.round(r.sono.restaurador * 100) + '%' : '–', 'profundo + REM (bom: acima de 40%)')}
          ${linha('Frequência respiratória', Number.isFinite(d.respiracao) ? n1(d.respiracao) + ' rpm' : '–', '')}
        </div>`;
      } else h += `<div class="cartao sub">Sem registro de sono nesta noite.</div>`;
      h += `<div class="segmentado" id="perDet"></div><div id="grafDet"></div>`;
    }
    if (tipo === 'recuperacao') {
      h += `<div class="heroi">${anel(r.recuperacao ? r.recuperacao.nota / 100 : NaN, r.recuperacao ? COR_REC[r.recuperacao.nivel] : '', r.recuperacao ? r.recuperacao.nota + '%' : '–', r.recuperacao ? TXT_REC[r.recuperacao.nivel].toUpperCase() : 'CALIBRANDO', 170, 11)}</div>`;
      h += `<div class="cartao">
        ${linha('HRV', `${n0(d.hrv)} ms`, cmp(d.hrv, b.hrv?.ms, 'ms'))}
        ${linha('FC de repouso', `${n0(d.fcRepouso)} bpm`, cmp(d.fcRepouso, b.fcr?.m, 'bpm'))}
        ${linha('Frequência respiratória', Number.isFinite(d.respiracao) ? n1(d.respiracao) + ' rpm' : '–', '')}
        ${linha('Desempenho do sono', r.sono ? r.sono.desempenho + '%' : '–', '')}
      </div><p class="sub" style="margin:0 4px 12px">A recuperação pesa a HRV durante o sono (50%), a FC de repouso (25%) e o sono (25%), sempre contra a sua média de 30 dias.</p>`;
      h += `<div class="segmentado" id="perDet"></div><div id="grafDet"></div>`;
    }
    if (tipo === 'esforco') {
      const e = r.esforco;
      h += `<div class="heroi">${anel(e ? e.valor / 21 : NaN, 'var(--esforco)', e ? n1(e.valor) : '–', 'DE 21', 170, 11)}</div>`;
      if (e) {
        h += `<div class="cartao">${linha('Fonte do cálculo', e.fonte === 'fc' ? 'Frequência cardíaca' : 'Calorias ativas', e.fonte === 'fc' ? `FC máx. usada: ${e.fcMax} bpm` : 'importe a FC do dia para um cálculo mais preciso')}
          ${linha('Calorias ativas', e.kcal ? Math.round(e.kcal) + ' kcal' : '–', '')}
          ${linha('Minutos de exercício', e.exercicio ? Math.round(e.exercicio) + ' min' : '–', '')}
          ${r.esforcoAlvo ? linha('Faixa sugerida hoje', `${r.esforcoAlvo[0]}–${r.esforcoAlvo[1]}`, 'conforme a sua recuperação') : ''}</div>`;
        if (e.zonas) {
          const mx = Math.max(...e.zonas, 1), nomes = ['Zona 1', 'Zona 2', 'Zona 3', 'Zona 4', 'Zona 5'], pcts = ['50–60%', '60–70%', '70–80%', '80–90%', '90–100%'];
          h += `<div class="cartao"><div class="rot-maiusc" style="margin-bottom:10px">Zonas de frequência cardíaca</div><div class="zonas">${e.zonas.map((z, i) => `<div class="zona"><span>${nomes[i]} <span class="pct">${pcts[i]}</span></span><span class="b" style="width:${(z / mx) * 100}%;opacity:${0.45 + i * 0.13}"></span><span class="t">${C.hm(z)}</span></div>`).join('')}</div></div>`;
        }
      } else h += `<div class="cartao sub">Sem frequência cardíaca nem calorias ativas neste dia.</div>`;
      h += `<div class="segmentado" id="perDet"></div><div id="grafDet"></div>`;
    }
    if (tipo === 'estresse') {
      const v = r.estresse?.escala;
      h += `<div class="heroi">${anel(Number.isFinite(v) ? v / 3 : NaN, 'var(--rec-medio)', n1(v), 'DE 3', 170, 11)}</div>
        <div class="cartao"><p class="sub" style="margin:0">O estresse fisiológico sobe quando a HRV cai e a FC de repouso sobe em relação ao seu normal: trabalho puxado, noite mal dormida, álcool, calor ou início de doença. Uma sessão de respiração lenta ajuda o corpo a desacelerar.</p>
        <button class="btn largo" data-acao="respirar">Iniciar respiração guiada</button></div>
        <div class="segmentado" id="perDet"></div><div id="grafDet"></div>`;
    }
    el.innerHTML = h;
    if (!redesenho) $('#sobreposta').scrollTo(0, 0);
    desenharGraficosDetalhe(tipo);
  }
  $('#sobVoltar').addEventListener('click', () => { $('#sobreposta').hidden = true; sobAtual = null; esconderTip(); });

  function desenharGraficosDetalhe(tipo) {
    const per = $('#perDet');
    if (!per) return;
    per.innerHTML = [7, 30, 90].map((n) => `<button data-n="${n}" class="${n === periodo ? 'ativo' : ''}">${n} dias</button>`).join('');
    $$('button', per).forEach((b) => b.addEventListener('click', () => { periodo = Number(b.dataset.n); desenharGraficosDetalhe(tipo); }));
    const area = $('#grafDet'); area.innerHTML = '';
    const fim = diaAtual;
    const serie = C.serie(dias, fim, periodo, estado.cfg);
    const pts = serie.map((r) => ({
      rot: fmtData(r.data, { day: '2-digit', month: '2-digit' }),
      rotLongo: fmtData(r.data, { weekday: 'short', day: '2-digit', month: 'short' }),
      r,
      v: {
        rec: r.recuperacao?.nota, est: r.estresse?.escala, esf: r.esforco?.valor, des: r.sono?.desempenho,
        profundo: r.dia.sono?.estagios ? r.dia.sono.estagios.profundo / 60 : NaN,
        essencial: r.dia.sono?.estagios ? r.dia.sono.estagios.essencial / 60 : NaN,
        rem: r.dia.sono?.estagios ? r.dia.sono.estagios.rem / 60 : NaN,
        dormindo: r.dia.sono && !r.dia.sono.estagios ? r.dia.sono.minutos / 60 : NaN,
        hrv: r.dia.hrv, fcr: r.dia.fcRepouso,
      },
    }));
    const media = (k) => { const v = pts.map((p) => p.v[k]).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; };
    const cartao = (titulo, sub, leg) => {
      const div = document.createElement('div'); div.className = 'cartao grafico';
      div.innerHTML = `<h3>${titulo}</h3><div class="sub">${sub}</div><div class="area"></div>${leg ? `<div class="legenda" style="margin:6px 0 2px">${leg}</div>` : ''}`;
      area.appendChild(div); return div.querySelector('.area');
    };
    if (tipo === 'sono') {
      pts.forEach((p) => { const s = p.r.dia.sono; p.extra = s ? `<div style="margin-top:3px;color:var(--texto2)">Total ${C.hm(s.minutos)} · ${fmtHora(s.deitar)}–${fmtHora(s.levantar)}</div>` : ''; });
      const leg = ['profundo', 'essencial', 'rem'].map((k) => `<span><i style="background:${COR[k]}"></i>${NOME_EST[k]}</span>`).join('') + `<span><i style="background:var(--texto2);height:2px;vertical-align:3px"></i>Meta</span>`;
      const tot = pts.map((p) => p.r.dia.sono?.minutos).filter(Number.isFinite);
      grafico(cartao('Horas de sono', tot.length ? `média ${C.hm(tot.reduce((a, b) => a + b, 0) / tot.length)} por noite` : 'sem registros', leg),
        { tipo: 'barras', pontos: pts, ref: estado.cfg.metaSono, refRotulo: `meta ${estado.cfg.metaSono}h`, series: ['profundo', 'essencial', 'rem', 'dormindo'].map((k) => ({ k, nome: NOME_EST[k], cor: COR[k], fmt: (v) => C.hm(v * 60) })) });
      grafico(cartao('Desempenho do sono', Number.isFinite(media('des')) ? `média ${Math.round(media('des'))}% da necessidade` : ''),
        { tipo: 'linha', pontos: pts, max: 100, unidade: '%', series: [{ k: 'des', nome: 'Desempenho', cor: 'var(--sono)' }] });
    }
    if (tipo === 'recuperacao') {
      grafico(cartao('Recuperação', Number.isFinite(media('rec')) ? `média ${Math.round(media('rec'))}%` : 'aprendendo o seu normal'),
        { tipo: 'barras', pontos: pts, max: 100, series: [{ k: 'rec', nome: 'Recuperação', cor: (p) => COR_REC[p.r.recuperacao?.nivel] || 'var(--eixo)', fmt: (v) => `${v}%` }] });
      const ult = serie[serie.length - 1].base;
      grafico(cartao('HRV', `maior que o normal = mais recuperado${ult.hrv ? ` · seu normal ${Math.round(ult.hrv.ms)} ms` : ''}`),
        { tipo: 'linha', pontos: pts, ref: ult.hrv?.ms, refRotulo: 'seu normal', unidade: 'ms', series: [{ k: 'hrv', nome: 'HRV', cor: 'var(--rem)' }] });
      grafico(cartao('FC de repouso', `menor que o normal = melhor${ult.fcr ? ` · seu normal ${Math.round(ult.fcr.m)} bpm` : ''}`),
        { tipo: 'linha', pontos: pts, ref: ult.fcr?.m, refRotulo: 'seu normal', unidade: 'bpm', series: [{ k: 'fcr', nome: 'FC de repouso', cor: 'var(--essencial)' }] });
    }
    if (tipo === 'esforco') grafico(cartao('Esforço diário', Number.isFinite(media('esf')) ? `média ${n1(media('esf'))} de 21` : ''),
      { tipo: 'barras', pontos: pts, max: 21, series: [{ k: 'esf', nome: 'Esforço', cor: 'var(--esforco)', fmt: (v) => n1(v) }] });
    if (tipo === 'estresse') grafico(cartao('Estresse', Number.isFinite(media('est')) ? `média ${n1(media('est'))} de 3` : ''),
      { tipo: 'linha', pontos: pts, max: 3, series: [{ k: 'est', nome: 'Estresse', cor: 'var(--rec-medio)', fmt: (v) => n1(v) }] });
  }

  // ---------- gráficos ----------
  const tip = $('#tooltip');
  function mostrarTip(ev, html) {
    tip.innerHTML = html; tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = ev.clientX + 14, y = ev.clientY - h - 10;
    if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
    if (y < 8) y = ev.clientY + 16;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  const esconderTip = () => (tip.hidden = true);

  /** Gráfico genérico: tipo 'barras' (empilhadas) ou 'linha'. Um eixo só. */
  function grafico(el, { tipo, pontos, series, max, min = 0, ref, refRotulo, unidade, casas = 0 }) {
    const W = Math.max(280, el.clientWidth || 320), H = 170;
    const m = { e: 34, d: 14, t: 18, b: 22 };
    const pw = W - m.e - m.d, ph = H - m.t - m.b;
    const n = pontos.length;
    const passo = pw / n;
    const vals = [];
    pontos.forEach((p) => series.forEach((s) => { const v = p.v[s.k]; if (Number.isFinite(v)) vals.push(v); }));
    if (tipo === 'barras') pontos.forEach((p) => vals.push(series.reduce((a, s) => a + (Number.isFinite(p.v[s.k]) ? p.v[s.k] : 0), 0)));
    if (Number.isFinite(ref)) vals.push(ref);
    let vMax = max ?? Math.max(...vals, 1);
    let vMin = tipo === 'linha' ? Math.min(...vals) : min;
    if (max !== undefined) vMin = min;
    else if (tipo === 'linha') { const folga = (vMax - vMin) * 0.15 || 2; vMax += folga; vMin = Math.max(0, vMin - folga); }
    // marcas "redondas" no eixo (1, 2, 5, 10, 20, 25…)
    const bruto = (vMax - vMin) / 3, mag = 10 ** Math.floor(Math.log10(bruto || 1));
    let passoY = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((f) => f >= bruto) || 10 * mag;
    if (max !== undefined && Number.isInteger(max / 3) && max <= 30) passoY = max / 3;
    vMin = Math.floor(vMin / passoY) * passoY; vMax = Math.ceil(vMax / passoY) * passoY;
    const y = (v) => m.t + ph - ((v - vMin) / (vMax - vMin || 1)) * ph;
    const x = (i) => m.e + passo * i + passo / 2;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img">`;
    // grade e eixo
    for (let v = vMin, i = 0; v <= vMax + 1e-9; v += passoY, i++) {
      const yy = y(v);
      s += `<line x1="${m.e}" x2="${W - m.d}" y1="${yy}" y2="${yy}" stroke="${i ? 'var(--grade)' : 'var(--eixo)'}" stroke-width="1"/>`;
      s += `<text x="${m.e - 6}" y="${yy + 4}" text-anchor="end">${Number.isInteger(passoY) ? Math.round(v) : v.toFixed(1)}</text>`;
    }
    const cadaRot = Math.ceil(n / 7);
    pontos.forEach((p, i) => { if ((n - 1 - i) % cadaRot === 0) s += `<text x="${x(i)}" y="${H - 6}" text-anchor="${i === n - 1 && x(i) + 18 > W ? 'end' : 'middle'}">${p.rot}</text>`; });
    if (Number.isFinite(ref)) s += `<line x1="${m.e}" x2="${W - m.d}" y1="${y(ref)}" y2="${y(ref)}" stroke="var(--texto2)" stroke-dasharray="4 4" stroke-width="1"/><text x="${m.e + 4}" y="${y(ref) - 5}" text-anchor="start">${refRotulo || ''}</text>`;

    if (tipo === 'barras') {
      const bw = Math.max(3, Math.min(22, passo * 0.62));
      pontos.forEach((p, i) => {
        let acum = 0;
        const partes = series.filter((sr) => Number.isFinite(p.v[sr.k]) && p.v[sr.k] > 0);
        partes.forEach((sr, j) => {
          const v = p.v[sr.k];
          const y0 = y(acum), y1 = y(acum + v);
          const topo = j === partes.length - 1;
          const h = Math.max(0, y0 - y1 - (topo ? 0 : 2)); // 2px de espaço entre segmentos
          const cor = typeof sr.cor === 'function' ? sr.cor(p) : sr.cor;
          if (topo) {
            const r = Math.min(4, bw / 2, h);
            s += `<path d="M${x(i) - bw / 2},${y0} V${y1 + r} q0,-${r} ${r},-${r} H${x(i) + bw / 2 - r} q${r},0 ${r},${r} V${y0} Z" fill="${cor}"/>`;
          } else s += `<rect x="${x(i) - bw / 2}" y="${y1 + 2}" width="${bw}" height="${h}" fill="${cor}"/>`;
          acum += v;
        });
      });
    } else {
      series.forEach((sr) => {
        let d = '', ab = false;
        pontos.forEach((p, i) => { const v = p.v[sr.k]; if (Number.isFinite(v)) { d += `${ab ? 'L' : 'M'}${x(i)},${y(v)} `; ab = true; } else ab = false; });
        s += `<path d="${d}" fill="none" stroke="${sr.cor}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
        if (n <= 31) pontos.forEach((p, i) => { const v = p.v[sr.k]; if (Number.isFinite(v)) s += `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${sr.cor}" stroke="var(--cartao)" stroke-width="2"/>`; });
      });
    }
    s += `<line class="mira" x1="0" x2="0" y1="${m.t}" y2="${m.t + ph}" stroke="var(--texto2)" stroke-width="1" visibility="hidden"/>`;
    s += `<rect x="${m.e}" y="0" width="${pw}" height="${H}" fill="transparent" class="alvo"/></svg>`;
    el.innerHTML = s;
    const svg = el.querySelector('svg'), mira = svg.querySelector('.mira');
    const mover = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ((ev.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(n - 1, Math.floor((px - m.e) / passo)));
      const p = pontos[i];
      mira.setAttribute('x1', x(i)); mira.setAttribute('x2', x(i)); mira.setAttribute('visibility', 'visible');
      const visiveis = tipo === 'barras' ? series.filter((sr) => Number.isFinite(p.v[sr.k])) : series;
      const linhas = (visiveis.length ? visiveis : series.slice(0, 1)).map((sr) => { const v = p.v[sr.k]; const cor = typeof sr.cor === 'function' ? sr.cor(p) : sr.cor; return `<div><i style="background:${cor}"></i>${sr.nome}: ${Number.isFinite(v) ? (sr.fmt ? sr.fmt(v) : v.toFixed(casas) + (unidade ? ' ' + unidade : '')) : '–'}</div>`; }).join('');
      mostrarTip(ev, `<b>${p.rotLongo}</b>${linhas}${p.extra || ''}`);
    };
    svg.addEventListener('pointermove', mover);
    svg.addEventListener('pointerdown', mover);
    svg.addEventListener('pointerleave', () => { esconderTip(); mira.setAttribute('visibility', 'hidden'); });
  }


  // ---------- SAÚDE ----------
  function desenharSaude() {
    const el = $('#tela-saude');
    if (!estado.amostras.length) { el.innerHTML = '<div class="cartao sub" style="margin-top:12px">Sem dados ainda. Importe pelo Atalho ou carregue os dados de exemplo em Mais.</div>'; return; }
    let h = '';
    const iv = C.idadeFluydra(dias, diaAtual, estado.cfg);
    h += `<div class="cartao"><div class="rot-maiusc">Idade Fluydra</div>`;
    if (iv.erro === 'nascimento') {
      h += `<p class="sub" style="margin:8px 0">Informe sua data de nascimento para calcular a sua idade biológica estimada.</p>
        <label class="campo">Nascimento <input type="date" id="nascRapido"></label>`;
    } else if (iv.erro === 'dados') {
      h += `<p class="sub" style="margin:8px 0 0">Precisa de pelo menos 7 dias de sono, FC de repouso e passos para estimar.</p>`;
    } else {
      const dif = iv.diferenca;
      h += `<div class="idade"><div><div class="num" style="color:${dif <= 0 ? 'var(--rec-bom)' : 'var(--rec-medio)'}">${n1(iv.idadeFluydra)}</div><div class="sub">Idade Fluydra</div></div>
          <div><div class="num">${iv.idade}</div><div class="sub">Idade real</div></div></div>
        <p style="text-align:center;margin:8px 0 4px"><span class="chip ${dif <= 0 ? 'ok' : 'fora'}">${dif === 0 ? 'Igual à sua idade' : `${n1(Math.abs(dif))} anos ${dif < 0 ? 'mais jovem' : 'mais velho'}`}</span>
        ${iv.ritmo !== null ? `<span class="chip">Ritmo ${n1(iv.ritmo)}x</span>` : ''}</p>
        ${iv.ritmo !== null ? `<p class="sub" style="text-align:center;margin:0">${iv.ritmo < 1 ? 'Ritmo abaixo de 1x: seus hábitos dos últimos 30 dias estão melhores que os do mês anterior.' : iv.ritmo > 1 ? 'Ritmo acima de 1x: seus hábitos dos últimos 30 dias pioraram em relação ao mês anterior.' : 'Ritmo 1x: hábitos estáveis em relação ao mês anterior.'}</p>` : ''}`;
    }
    h += `</div>`;
    if (iv.fatores && iv.fatores.length) {
      h += `<div class="cartao"><div class="rot-maiusc" style="margin-bottom:4px">O que pesa na sua idade (30 dias)</div>${iv.fatores.map((f) => `<div class="fator"><span>${f.nome}</span><span class="anos" style="color:${f.anos < 0 ? 'var(--rec-bom)' : f.anos > 0 ? 'var(--rec-ruim)' : 'var(--texto2)'}">${f.anos > 0 ? '+' : f.anos < 0 ? '−' : ''}${f.anos ? n1(Math.abs(f.anos)) + ' anos' : 'neutro'}</span><span class="cmp">${f.valorTxt} · ideal: ${f.meta}</span></div>`).join('')}
        <p class="sub" style="margin:10px 0 0">Estimativa simplificada inspirada em marcadores de longevidade (sono, regularidade, FC de repouso, passos, VO₂ máx. e atividade). Não substitui exames.</p></div>`;
    }

    const mon = C.monitorSaude(dias, diaAtual);
    const comValor = mon.filter((v) => v.status === 'normal' || v.status === 'fora');
    const fora = mon.filter((v) => v.status === 'fora');
    h += `<div class="cartao"><div class="cartao-topo"><span class="rot-maiusc">Monitor de saúde</span>${comValor.length ? `<span class="chip ${fora.length ? 'fora' : 'ok'}">${comValor.length - fora.length} de ${comValor.length} na faixa</span>` : ''}</div>`;
    h += mon.map((v) => {
      const val = Number.isFinite(v.valor) ? (v.casas ? v.valor.toFixed(v.casas).replace('.', ',') : Math.round(v.valor)) + ' ' + v.un : '–';
      let barra = '', chip = '';
      if (v.faixa) {
        const [a, b] = v.faixa, larg = b - a, min = a - larg / 2, max = b + larg / 2;
        const pos = Math.max(2, Math.min(98, ((v.valor - min) / (max - min)) * 100));
        barra = `<div class="faixa-v"><div class="ok"></div>${Number.isFinite(v.valor) ? `<div class="pt" style="left:${pos}%;background:${v.status === 'fora' ? 'var(--rec-ruim)' : 'var(--rec-bom)'}"></div>` : ''}</div>`;
      }
      chip = v.status === 'normal' ? '<span class="chip ok">✓ na faixa</span>' : v.status === 'fora' ? '<span class="chip fora">! fora da faixa</span>' : v.status === 'calibrando' ? '<span class="chip cal">calibrando</span>' : '<span class="chip cal">sem dados</span>';
      return `<div class="vital"><span><b>${v.nome}</b><br><span class="sub">${val}${v.faixa ? ` · faixa ${v.casas ? v.faixa[0].toFixed(v.casas).replace('.', ',') : Math.round(v.faixa[0])}–${v.casas ? v.faixa[1].toFixed(v.casas).replace('.', ',') : Math.round(v.faixa[1])}` : ''}</span></span>${chip}${barra}</div>`;
    }).join('');
    h += `<p class="sub" style="margin:10px 0 0">A faixa é a sua própria, dos últimos 30 dias. Vários sinais fora da faixa ao mesmo tempo costumam indicar cansaço, álcool, calor ou início de doença. Se persistir ou houver sintomas, procure um médico.</p></div>`;

    const vo2 = [];
    for (let i = 0; i < 120; i++) { const x = dias[C.somaDias(diaAtual, -i)]; if (x && Number.isFinite(x.vo2max)) { vo2.push([x.data, x.vo2max]); break; } }
    if (vo2.length) h += `<div class="cartao"><div class="rot-maiusc">VO₂ máx. (condicionamento cardiorrespiratório)</div><div class="grande" style="margin-top:6px">${n1(vo2[0][1])}<small>mL/kg/min · medido em ${fmtData(vo2[0][0], { day: '2-digit', month: '2-digit' })}</small></div>
      <p class="sub" style="margin:6px 0 0">O Apple Watch estima o VO₂ máx. em caminhadas ou corridas ao ar livre. É um dos marcadores mais ligados à longevidade.</p></div>`;
    h += saudeExtras();
    el.innerHTML = h;
    const nasc = $('#nascRapido');
    if (nasc) nasc.addEventListener('change', () => { if (nasc.value) { estado.cfg.nascimento = nasc.value; salvar(); desenharSaude(); } });
  }

  // ---------- DIÁRIO ----------
  function desenharDiario() {
    const el = $('#tela-diario');
    const resp = estado.diario[diaAtual] || {};
    const ref = fmtData(C.somaDias(diaAtual, -1), { weekday: 'long', day: '2-digit', month: 'short' });
    let h = `<div class="cartao"><div class="rot-maiusc">Diário</div><p class="sub" style="margin:6px 0 4px">Sobre o dia anterior a esta noite de sono (<b style="color:var(--texto)">${ref}</b>):</p>
      ${C.HABITOS.map((q) => `<div class="pergunta"><span>${q.nome}</span><div class="sn" data-h="${q.k}"><button data-v="1" class="${resp[q.k] === true ? 'sim' : ''}">Sim</button><button data-v="0" class="${resp[q.k] === false ? 'nao' : ''}">Não</button></div></div>`).join('')}
    </div>`;
    const ef = C.efeitosDiario(dias, estado.diario, estado.cfg);
    const prontos = ef.filter((x) => Number.isFinite(x.dif)).sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif));
    const faltando = ef.filter((x) => !Number.isFinite(x.dif) && (x.nSim || x.nNao));
    h += `<div class="cartao"><div class="rot-maiusc" style="margin-bottom:4px">O que afeta a sua recuperação</div>`;
    if (!prontos.length) h += `<p class="sub" style="margin:6px 0 0">Responda o diário por alguns dias. Cada hábito precisa de pelo menos 3 respostas "Sim" e 3 "Não" para comparar.</p>`;
    h += prontos.map((x) => `<div class="efeito"><span>${x.nome}</span><span class="d" style="color:${x.dif > 0 ? 'var(--rec-bom)' : x.dif < 0 ? 'var(--rec-ruim)' : 'var(--texto2)'}">${x.dif > 0 ? '+' : x.dif < 0 ? '−' : ''}${Math.abs(x.dif)}%</span><span class="sub">recuperação nos dias com “sim” vs. “não”${x.difSono !== null ? ` · sono ${x.difSono >= 0 ? '+' : '−'}${C.hm(Math.abs(x.difSono))}` : ''} · ${x.nSim + x.nNao} dias</span></div>`).join('');
    if (faltando.length) h += `<p class="sub" style="margin:10px 0 0">Ainda coletando: ${faltando.map((x) => x.nome.toLowerCase()).join(', ')}.</p>`;
    h += `</div><p class="rodape-nota">Correlação não é causa, mas padrões que se repetem por semanas costumam valer a pena testar.</p>`;
    el.innerHTML = h;
    $$('.sn', el).forEach((g) => $$('button', g).forEach((b) => b.addEventListener('click', () => {
      const r = (estado.diario[diaAtual] = estado.diario[diaAtual] || {});
      const v = b.dataset.v === '1';
      if (r[g.dataset.h] === v) delete r[g.dataset.h]; else r[g.dataset.h] = v;
      if (!Object.keys(r).length) delete estado.diario[diaAtual];
      salvar(); desenharDiario();
    })));
  }

  // ---------- MAIS ----------
  function desenharMais() {
    const el = $('#tela-mais');
    const ks = Object.keys(dias).sort(), c = estado.cfg;
    el.innerHTML = `
      <div class="cartao"><div class="rot-maiusc" style="margin-bottom:4px">Ajustes</div>
        <label class="campo">Meta de sono (horas)<input type="number" id="cfgMeta" min="5" max="11" step="0.25" value="${c.metaSono}"></label>
        <label class="campo">Data de nascimento<input type="date" id="cfgNasc" value="${c.nascimento || ''}"></label>
        <label class="campo">Horário de acordar<input type="time" id="cfgAcordar" value="${c.acordar || ''}" placeholder="automático"></label>
        <label class="campo">Tema<select id="cfgTema"><option value="holo">Holográfico</option><option value="classico">Clássico</option></select></label>
        <label class="campo">Altura (cm, para o IMC)<input type="number" id="cfgAltura" min="100" max="230" step="1" value="${c.altura || ''}" placeholder="${alturaCm() ? Math.round(alturaCm()) + ' (do app Saúde)' : 'ex.: 172'}"></label>
        <label class="campo">Meta de passos<input type="number" id="cfgPassos" min="1000" max="30000" step="500" value="${c.metaPassos || 7500}"></label>
        <label class="campo">Meta de exercício (min)<input type="number" id="cfgEx" min="5" max="180" step="5" value="${c.metaExercicio || 30}"></label>
        <label class="campo">Deitar até<input type="time" id="cfgDeitar" value="${c.metaDeitar || '23:00'}"></label>
        <label class="campo">FC máxima (opcional)<input type="number" id="cfgFcMax" min="120" max="220" value="${c.fcMax || ''}" placeholder="${C.idadeDe(c, hoje()) ? Math.round(208 - 0.7 * C.idadeDe(c, hoje())) : 'automática'}"></label>
        <p class="sub" style="margin:4px 0 0">Sem horário de acordar, o Fluydra usa a média das suas últimas noites. A FC máxima padrão é estimada pela idade (208 − 0,7 × idade).</p>
      </div>
      <div class="blocos">
        <button class="bloco" data-acao="guia"><span class="ico">⚡</span>Configurar o Atalho</button>
        <button class="bloco" data-acao="importar"><span class="ico">⬇</span>Importar do Atalho</button>
        <button class="bloco" data-acao="respirar"><span class="ico">◎</span>Respiração guiada</button>
        <button class="bloco" data-acao="relatorio"><span class="ico">🩺</span>Relatório para o médico</button>
        <button class="bloco" data-acao="tendencias"><span class="ico">📈</span>Tendências de 12 meses</button>
        <button class="bloco" data-acao="importarHelyx"><span class="ico">✚</span>Importar backup do Helyx</button>
        <button class="bloco" data-acao="helyx"><span class="ico">⇪</span>Exportar para o Helyx</button>
        <button class="bloco" data-acao="csv"><span class="ico">▦</span>Exportar CSV</button>
        <button class="bloco" data-acao="tabela"><span class="ico">☰</span>Tabela de dados</button>
        <button class="bloco" data-acao="backup"><span class="ico">⤓</span>Fazer backup</button>
        <button class="bloco" data-acao="restaurar"><span class="ico">⤒</span>Restaurar backup</button>
        <button class="bloco" data-acao="arquivo"><span class="ico">📄</span>Importar arquivo (.zip do Saúde)</button>
        <button class="bloco" data-acao="exemplo"><span class="ico">✦</span>Dados de exemplo</button>
        <button class="bloco" data-acao="atualizarApp"><span class="ico">⟳</span>Buscar atualização do app</button>
        <button class="bloco" data-acao="limparExemplo"><span class="ico">⌫</span>Remover dados de exemplo</button>
        <button class="bloco perigo" data-acao="apagar"><span class="ico">✕</span>Apagar tudo</button>
      </div>
      <div class="cartao sub">${estado.amostras.length ? `${estado.amostras.length.toLocaleString('pt-BR')} registros · ${ks.length} dias (${fmtData(ks[0], { day: '2-digit', month: '2-digit', year: 'numeric' })} a ${fmtData(ks[ks.length - 1], { day: '2-digit', month: '2-digit', year: 'numeric' })})${estado.ultimaImportacao ? `<br>Última importação: ${new Date(estado.ultimaImportacao).toLocaleString('pt-BR')}` : ''}` : 'Nenhum dado ainda.'}<br>Os dados ficam só neste aparelho, neste navegador. Faça backup de vez em quando.</div>
      <div id="tabelaDados"></div>
      <p class="rodape-nota">Fluydra · versão <b id="versaoApp">${esc(DESKTOP ? `${DESKTOP.versao} (computador)` : document.querySelector('meta[name=fluydra-versao]')?.content || 'dev')}</b>${DESKTOP ? ' · dados salvos em arquivo no computador, com cópia automática por dia (menu Arquivo)' : ''} · ${estado.amostras.length.toLocaleString('pt-BR')} registros</p>`;
    const salvarCfg = (k, v, msg) => { if (v === '' || v === null) delete estado.cfg[k]; else estado.cfg[k] = v; salvar(); aviso(msg); };
    $('#cfgMeta').addEventListener('change', (e) => { const v = Number(e.target.value); if (v >= 5 && v <= 11) salvarCfg('metaSono', v, 'Meta de sono atualizada'); });
    $('#cfgNasc').addEventListener('change', (e) => salvarCfg('nascimento', e.target.value, 'Data de nascimento salva'));
    $('#cfgAcordar').addEventListener('change', (e) => salvarCfg('acordar', e.target.value, 'Horário de acordar salvo'));
    $('#cfgTema').value = estado.cfg.tema || 'holo';
    $('#cfgTema').addEventListener('change', (e) => { estado.cfg.tema = e.target.value; salvar(); aplicarTema(); aviso('Tema alterado'); });
    $('#cfgAltura').addEventListener('change', (e) => salvarCfg('altura', Number(e.target.value) || '', 'Altura salva'));
    $('#cfgPassos').addEventListener('change', (e) => salvarCfg('metaPassos', Number(e.target.value) || '', 'Meta de passos salva'));
    $('#cfgEx').addEventListener('change', (e) => salvarCfg('metaExercicio', Number(e.target.value) || '', 'Meta de exercício salva'));
    $('#cfgDeitar').addEventListener('change', (e) => salvarCfg('metaDeitar', e.target.value, 'Horário de deitar salvo'));
    $('#cfgFcMax').addEventListener('change', (e) => salvarCfg('fcMax', e.target.value ? Number(e.target.value) : '', 'FC máxima salva'));
  }
  function tabelaDados() {
    const serie = C.serie(dias, diaAtual, 30, estado.cfg).reverse();
    $('#tabelaDados').innerHTML = `<div class="cartao tabela"><table><thead><tr><th>Dia</th><th>Sono</th><th>Recup.</th><th>Esforço</th><th>Estresse</th><th>Dormiu</th><th>HRV</th><th>FC rep.</th></tr></thead><tbody>${serie.map((r) => `<tr><td>${fmtData(r.data, { day: '2-digit', month: '2-digit', weekday: 'short' })}</td><td>${r.sono ? r.sono.desempenho + '%' : '–'}</td><td>${r.recuperacao ? r.recuperacao.nota + '%' : '–'}</td><td>${r.esforco ? n1(r.esforco.valor) : '–'}</td><td>${r.estresse ? n1(r.estresse.escala) : '–'}</td><td>${r.dia.sono ? C.hm(r.dia.sono.minutos) : '–'}</td><td>${n0(r.dia.hrv)}</td><td>${n0(r.dia.fcRepouso)}</td></tr>`).join('')}</tbody></table></div>`;
    $('#tabelaDados').scrollIntoView({ behavior: 'smooth' });
  }

  // ---------- ações (delegação) ----------
  document.addEventListener('click', (ev) => {
    const det = ev.target.closest('[data-det]');
    if (det) return abrirDetalhe(det.dataset.det);
    const ir = ev.target.closest('[data-ir]');
    if (ir) return irPara(ir.dataset.ir);
    const a = ev.target.closest('[data-acao]');
    if (!a) return;
    const acao = a.dataset.acao;
    const semDados = () => { if (!estado.amostras.length) { aviso('Sem dados ainda'); return true; } return false; };
    if (acao === 'guia') abrirDetalhe('guia');
    else if (acao === 'relatorio') { if (!semDados()) abrirDetalhe('relatorio'); }
    else if (acao === 'tendencias') { if (!semDados()) abrirDetalhe('tendencias'); }
    else if (acao === 'imprimir') { if (DESKTOP) DESKTOP.savePDF(`Relatorio-Fluydra-${hoje()}.pdf`).then((r) => { if (r && r.saved) aviso('PDF salvo em ' + r.path); }); else window.print(); }
    else if (acao === 'limparExemplo') limparExemplo();
    else if (acao === 'atualizarApp') atualizarApp();
    else if (acao === 'importarHelyx') $('#arquivo').click();
    else if (acao === 'importar') abrirImportar();
    else if (acao === 'respirar') abrirRespirar();
    else if (acao === 'exemplo') carregarExemplo();
    else if (acao === 'tabela') { if (!semDados()) tabelaDados(); }
    else if (acao === 'helyx') { if (!semDados()) baixar(`fluydra-para-helyx-${hoje()}.json`, JSON.stringify(C.exportarHelyx(dias, estado.cfg), null, 2), 'application/json'); }
    else if (acao === 'csv') {
      if (semDados()) return;
      const cab = 'data;sono_min;profundo_min;essencial_min;rem_min;eficiencia_%;hrv_ms;fc_repouso;fc_media;passos;kcal_ativas;desempenho_sono_%;recuperacao_%;esforco;estresse_0a3';
      const lin = Object.keys(dias).sort().map((k) => {
        const r = avaliar(k), d = r.dia, s = d.sono;
        return [k, s?.minutos, s?.estagios?.profundo, s?.estagios?.essencial, s?.estagios?.rem, s ? Math.round(s.eficiencia * 100) : '', Number.isFinite(d.hrv) ? d.hrv.toFixed(1) : '', Number.isFinite(d.fcRepouso) ? d.fcRepouso.toFixed(1) : '', Number.isFinite(d.fcMedia) ? Math.round(d.fcMedia) : '', d.passos || '', d.energia ? Math.round(d.energia) : '', r.sono?.desempenho, r.recuperacao?.nota, r.esforco?.valor, r.estresse?.escala]
          .map((v) => (v == null ? '' : String(v).replace('.', ','))).join(';');
      });
      baixar(`fluydra-${hoje()}.csv`, '\ufeff' + [cab, ...lin].join('\n'), 'text/csv');
    }
    else if (acao === 'backup') baixar(`fluydra-backup-${hoje()}.json`, JSON.stringify({ formato: 'fluydra-backup-v1', ...estado }), 'application/json');
    else if (acao === 'restaurar' || acao === 'arquivo') $('#arquivo').click();
    else if (acao === 'apagar') {
      if (!confirm('Apagar todos os dados do Fluydra neste aparelho (inclusive o diário)? Faça um backup antes, se quiser guardar.')) return;
      estado = { amostras: [], cfg: estado.cfg, diario: {}, ultimaImportacao: null };
      salvar(); diaAtual = null; recalcular(); desenhar(); aviso('Dados apagados');
    }
  });

  // ---------- importar ----------
  function importarTexto(texto) {
    const t = String(texto || '').trim();
    if (!t) return { erro: 'Nada para importar — a área de transferência está vazia.' };
    if (t.startsWith('{')) return restaurarJson(t);
    const { amostras, ignoradas } = C.lerTexto(t);
    if (!amostras.length) return { erro: 'Não encontrei dados do Atalho nesse texto. Confira se cada linha está no formato TIPO|início|fim|valor.' };
    const antes = estado.amostras.length;
    estado.amostras = C.mesclar(estado.amostras, amostras);
    estado.ultimaImportacao = new Date().toISOString();
    salvar(); diaAtual = null; recalcular(); desenhar();
    const cont = {};
    amostras.forEach((a) => (cont[a[0]] = (cont[a[0]] || 0) + 1));
    const nomes = { sono: 'sono', hrv: 'HRV', fcr: 'FC repouso', fc: 'FC', passos: 'passos', resp: 'respiração', energia: 'calorias', exercicio: 'exercício', spo2: 'oxigênio', temp: 'temperatura', vo2: 'VO₂' };
    return { ok: `${estado.amostras.length - antes} registros novos (${Object.entries(cont).map(([k, v]) => `${nomes[k]} ${v}`).join(', ')})${ignoradas ? ` · ${ignoradas} linha(s) ignorada(s)` : ''}.` };
  }
  function restaurarJson(t) {
    try {
      const j = JSON.parse(t);
      if (!['fluydra-backup-v1', 'vytal-backup-v1'].includes(j.formato) || !Array.isArray(j.amostras)) return { erro: 'Este arquivo não é um backup do Fluydra.' };
      if (estado.amostras.length && !confirm('Restaurar o backup SUBSTITUI todos os dados deste aparelho pelos do arquivo. Continuar?')) return { erro: 'Restauração cancelada.' };
      estado = { amostras: j.amostras, cfg: Object.assign({ metaSono: 8 }, j.cfg), diario: j.diario || {}, ultimaImportacao: j.ultimaImportacao || null };
      salvar(); diaAtual = null; recalcular(); desenhar();
      return { ok: `backup restaurado (${j.amostras.length} registros)` };
    } catch (e) { return { erro: 'Arquivo inválido: ' + e.message }; }
  }
  function mostrarResultado(r) {
    const el = $('#resultadoImportar');
    el.style.color = r.erro ? 'var(--rec-ruim)' : 'var(--rec-bom)';
    el.textContent = r.erro || '✓ ' + r.ok;
    if (r.ok) aviso('Dados importados');
  }
  function abrirImportar() { $('#resultadoImportar').textContent = ''; $('#dlgImportar').showModal(); }
  $('#btnImportarTopo').addEventListener('click', abrirImportar);
  $('#btnColar').addEventListener('click', async () => {
    try {
      const r = importarTexto(await navigator.clipboard.readText()); mostrarResultado(r);
      if (r.ok) setTimeout(() => { $('#dlgImportar').close(); irPara('inicio'); }, 900);
    } catch (e) {
      mostrarResultado({ erro: 'O navegador não liberou a área de transferência. Abra “Colar manualmente”, toque e segure no campo e escolha Colar.' });
      $('#dlgImportar details').open = true;
    }
  });
  $('#btnImportarTexto').addEventListener('click', () => { const r = importarTexto($('#txtImportar').value); mostrarResultado(r); if (r.ok) $('#txtImportar').value = ''; });
  $('#arquivo').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (/\.(zip|xml)$/i.test(f.name)) return importarSaude(f);
    if (/\.helyx$/i.test(f.name)) return importarHelyx(await f.text());
    const r = importarTexto(await f.text());
    aviso(r.erro || 'Importado: ' + r.ok);
  });
  async function importarSaude(arquivo) {
    const el = $('#toast');
    const mostrar = (t) => { el.textContent = t; el.hidden = false; clearTimeout(aviso.t); };
    mostrar(`Lendo exportação do Saúde (${(arquivo.size / 1048576).toFixed(0)} MB)…`);
    try {
      const r = await window.FluydraSaude.importarArquivo(arquivo, (p) => mostrar(`Lendo exportação do Saúde… ${Math.round(p * 100)}%`));
      if (!r.amostras.length) { aviso('Nenhum dado de sono, HRV ou frequência cardíaca encontrado nesse arquivo.'); return; }
      const antes = estado.amostras.length;
      estado.amostras = C.mesclar(estado.amostras, r.amostras);
      estado.ultimaImportacao = new Date().toISOString();
      salvar(); diaAtual = null; recalcular(); desenhar();
      const ks = Object.keys(dias).sort();
      aviso(`✓ ${(estado.amostras.length - antes).toLocaleString('pt-BR')} registros importados · ${ks.length} dias de histórico`);
    } catch (e) {
      aviso('Não consegui ler o arquivo: ' + e.message);
    }
  }

  function carregarExemplo() {
    if (estado.amostras.length && !confirm('Isso MISTURA dados inventados com os seus e altera as notas. Para tirar depois, use "Remover dados de exemplo". Continuar?')) return;
    importarTexto(C.exemplo(45));
    // diário de exemplo para mostrar os efeitos
    const ks = Object.keys(dias).sort().slice(-30);
    ks.forEach((k, i) => { if (!estado.diario[k]) { const r = avaliar(k); const ruim = r.recuperacao && r.recuperacao.nota < 45; estado.diario[k] = { alcool: ruim && i % 2 === 0, tela: ruim || i % 4 === 0, treino: i % 7 === 1 || i % 7 === 3 || i % 7 === 5, cafe: i % 3 === 0 }; } });
    salvar(); desenhar();
    aviso('Dados de exemplo carregados (45 dias)');
    irPara('inicio');
  }

  // ---------- respiração guiada ----------
  let respTimer = null;
  function abrirRespirar() { $('#respirar').hidden = false; $('#respTexto').textContent = 'Pronto?'; $('#respInfo').textContent = 'Inspire 4 s · expire 6 s'; $('#respIniciar').hidden = false; }
  function pararRespirar() { clearTimeout(respTimer); respTimer = null; $('#respCirculo').style.transform = 'scale(1)'; }
  $('#respFechar').addEventListener('click', () => { pararRespirar(); $('#respirar').hidden = true; });
  $$('#respDur button').forEach((b) => b.addEventListener('click', () => $$('#respDur button').forEach((x) => x.classList.toggle('ativo', x === b))));
  $('#respIniciar').addEventListener('click', () => {
    const min = Number($('#respDur .ativo').dataset.min);
    const fim = Date.now() + min * 60000;
    $('#respIniciar').hidden = true;
    const circ = $('#respCirculo');
    const ciclo = () => {
      const resta = fim - Date.now();
      if (resta <= 0) { pararRespirar(); $('#respTexto').textContent = 'Pronto ✓'; $('#respInfo').textContent = 'Sessão concluída'; $('#respIniciar').hidden = false; return; }
      $('#respInfo').textContent = `${Math.floor(resta / 60000)}:${String(Math.floor((resta % 60000) / 1000)).padStart(2, '0')} restantes`;
      $('#respTexto').textContent = 'Inspire'; circ.style.transitionDuration = '4s'; circ.style.transform = 'scale(1.55)';
      respTimer = setTimeout(() => {
        $('#respTexto').textContent = 'Expire'; circ.style.transitionDuration = '6s'; circ.style.transform = 'scale(1)';
        respTimer = setTimeout(ciclo, 6000);
      }, 4000);
    };
    ciclo();
  });

  // ---------- guia do Atalho ----------
  function guiaHtml() {
    return `<div class="cartao"><p style="margin:0">O iPhone não deixa sites lerem o app Saúde. Quem faz a ponte é um <b>Atalho</b> (app Atalhos, que já vem no iPhone): ele lê os dados, copia e abre o Fluydra, que importa com um toque.</p>
      <button class="btn largo" data-acao="importar">Importar agora</button></div>
    <div class="cartao guia">
    <h2>Como criar o Atalho “Fluydra”</h2>
    <p class="sub">Faça uma vez só, no iPhone. Leva uns 15 minutos.</p>
    <ol>
      <li>Abra o app <b>Atalhos</b>, toque em <b>+</b> e dê o nome <b>Fluydra</b>.</li>
      <li>Adicione a ação <span class="acao">Buscar Amostras de Saúde</span>. Ajuste: <i>Tipo</i> = <b>Variabilidade da Frequência Cardíaca</b>; <i>Data de Início</i> está <b>nos últimos 30 dias</b>; Limite desligado.</li>
      <li>Adicione <span class="acao">Repetir com Cada</span> sobre as amostras. Dentro da repetição:
        <ul>
          <li><span class="acao">Formatar Data</span> da <i>Data de Início</i> do Item de Repetição → formato <b>ISO 8601</b>, incluir hora.</li>
          <li>Outra <span class="acao">Formatar Data</span> da <i>Data de Término</i> → ISO 8601.</li>
          <li><span class="acao">Texto</span>: <code>HRV|</code>(data início)<code>|</code>(data término)<code>|</code>(<i>Valor</i> do Item de Repetição)</li>
        </ul>
        Depois do <b>Fim da Repetição</b>: <span class="acao">Adicionar à Variável</span> → variável <b>Dados</b>.</li>
      <li>Duplique o bloco (passos 2 e 3) para cada tipo abaixo, trocando o tipo e o começo do texto:
        <table><tr><th>Tipo no app Saúde</th><th>Texto começa com</th></tr>
          <tr><td>Frequência Cardíaca em Repouso</td><td><code>FCR|</code></td></tr>
          <tr><td>Análise do Sono</td><td><code>SONO|</code></td></tr>
          <tr><td>Frequência Respiratória</td><td><code>RESP|</code></td></tr>
          <tr><td>Saturação de Oxigênio</td><td><code>SPO2|</code></td></tr>
          <tr><td>Temperatura do Pulso Durante o Sono</td><td><code>TEMP|</code></td></tr>
          <tr><td>VO₂ máx. (Condicionamento Cardiorrespiratório)</td><td><code>VO2|</code></td></tr>
          <tr><td>Passos — com <i>Agrupar por</i> = <b>Dia</b></td><td><code>PASSOS|</code></td></tr>
          <tr><td>Energia Ativa — <i>Agrupar por</i> = <b>Dia</b></td><td><code>ENERGIA|</code></td></tr>
          <tr><td>Minutos de Exercício — <i>Agrupar por</i> = <b>Dia</b></td><td><code>EXERCICIO|</code></td></tr>
          <tr><td>Frequência Cardíaca — só <b>nos últimos 2 dias</b></td><td><code>FC|</code></td></tr>
          <tr><td colspan="2" class="sub" style="padding-top:10px"><b>Opcionais (mais dados):</b></td></tr>
          <tr><td>FC Média ao Caminhar</td><td><code>FCCAM|</code></td></tr>
          <tr><td>Recuperação Cardíaca</td><td><code>FCREC|</code></td></tr>
          <tr><td>Estabilidade ao Caminhar</td><td><code>ESTAB|</code></td></tr>
          <tr><td>Velocidade ao Caminhar</td><td><code>VELCAM|</code></td></tr>
          <tr><td>Comprimento do Passo</td><td><code>PASSO|</code></td></tr>
          <tr><td>Assimetria ao Caminhar</td><td><code>ASSIM|</code></td></tr>
          <tr><td>Apoio Duplo</td><td><code>APOIO|</code></td></tr>
          <tr><td>Tempo à Luz do Dia — <i>Agrupar por</i> Dia</td><td><code>LUZ|</code></td></tr>
          <tr><td>Tempo em Pé — <i>Agrupar por</i> Dia</td><td><code>EMPE|</code></td></tr>
          <tr><td>Nível de Ruído Ambiente</td><td><code>RUIDO|</code></td></tr>
          <tr><td>Distúrbios Respiratórios</td><td><code>DISTURB|</code></td></tr>
          <tr><td>Peso / IMC / Gordura Corporal</td><td><code>PESO|</code> <code>IMC|</code> <code>GORDURA|</code></td></tr>
          <tr><td>Pressão Sistólica / Diastólica</td><td><code>PAS|</code> <code>PAD|</code></td></tr>
          <tr><td>Glicose no Sangue</td><td><code>GLICOSE|</code></td></tr>
          <tr><td>Água / Cafeína — <i>Agrupar por</i> Dia</td><td><code>AGUA|</code> <code>CAFEINA|</code></td></tr>
          <tr><td>Minutos de Atenção Plena</td><td><code>MENTE|</code></td></tr>
          <tr><td colspan="2" class="sub">Treinos, anéis de atividade, alertas do coração e ECG vêm pela exportação completa do app Saúde (Mais → Importar arquivo).</td></tr>
        </table>
        <p class="sub" style="margin-top:6px">A FC traz muitos registros; por isso só 2 dias. Ela deixa o Esforço mais preciso e mostra as zonas. Nos dias sem FC, o Esforço usa as calorias ativas. Temperatura e oxigênio dependem do modelo do relógio; se não tiver, pule.</p></li>
      <li>No final: <span class="acao">Combinar Texto</span> da variável <b>Dados</b> com <b>Nova Linha</b> → <span class="acao">Copiar para Área de Transferência</span> → <span class="acao">Abrir URLs</span> com o endereço do Fluydra seguido de <code>#importar</code>.</li>
      <li>Rode o Atalho. Na primeira vez o iPhone pede permissão para ler o app Saúde: libere os tipos usados.</li>
    </ol>
    <h3>Formato de cada linha</h3>
    <pre>HRV|2026-12-20T03:12:00-03:00|2026-12-20T03:12:00-03:00|42 ms
SONO|2026-12-19T23:10:00-03:00|2026-12-20T00:05:00-03:00|Essencial
ENERGIA|2026-12-19T00:00:00-03:00|2026-12-19T23:59:59-03:00|612 kcal</pre>
    <h3>Histórico completo de uma vez</h3>
    <p class="sub">No iPhone: app <b>Saúde</b> → sua foto (canto superior direito) → <b>Exportar Todos os Dados de Saúde</b> → salve o .zip no Arquivos (ou mande para o computador). No Fluydra: <b>Mais → Importar arquivo</b> e escolha o .zip, sem descompactar. Pode levar alguns minutos se o arquivo for grande. São lidos até 800 dias (cerca de 2 anos e 2 meses); frequência cardíaca, só os últimos 14 dias.</p>
    <h3>Automático todo dia</h3>
    <p class="sub">Atalhos → aba <b>Automação</b> → <b>+</b> → <b>Horário do Dia</b> (uns 30 min depois de acordar) → <b>Executar Imediatamente</b> → atalho Fluydra. Depois da primeira importação, troque “nos últimos 30 dias” por “nos últimos 3 dias” para ficar mais rápido; o Fluydra ignora registros repetidos.</p>
    <h3>Instalar como app</h3>
    <p class="sub">No Safari, abra o Fluydra → <b>Compartilhar</b> → <b>Adicionar à Tela de Início</b>.</p></div>`;
  }

  function aplicarTema() {
    const t = estado.cfg.tema || 'holo';
    document.documentElement.dataset.tema = t;
    try { localStorage.setItem('fluydra.tema', t); } catch (_) {}
    document.querySelector('meta[name=theme-color]').content = t === 'holo' ? '#020b1f' : '#101518';
  }

  // computador: avisa quando há instalador mais novo na página Releases
  if (DESKTOP) setTimeout(async () => {
    try {
      const r = await fetch('https://api.github.com/repos/almircs/fluydra/releases/latest');
      if (!r.ok) return;
      const j = await r.json();
      const nova = String(j.tag_name || '').replace(/^v/, '');
      const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
      if (nova && cmp(nova, DESKTOP.versao) > 0) aviso(`Versão ${nova} disponível: Mais → Buscar atualização do app`);
    } catch (_) {}
  }, 3000);

  // ---------- início ----------
  aplicarTema();
  let tRes;
  addEventListener('resize', () => { clearTimeout(tRes); tRes = setTimeout(() => { if (sobAtual && sobAtual !== 'guia') desenharGraficosDetalhe(sobAtual); }, 200); });
  recalcular();
  desenhar();
  const verHash = () => { if (location.hash === '#importar') { history.replaceState(null, '', location.pathname); irPara('inicio'); abrirImportar(); } };
  verHash();
  addEventListener('hashchange', verHash);
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const tinhaControle = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then((reg) => reg.update()).catch(() => {});
    // quando uma versão nova assume, recarrega uma vez para não misturar arquivos antigos e novos
    let recarregou = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinhaControle && !recarregou) { recarregou = true; location.reload(); } });
  }
  // teclado (PC): ← → trocam o dia, C abre o calendário
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select') || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowLeft' && !$('#diaAnterior').disabled) { e.preventDefault(); $('#diaAnterior').click(); }
    else if (e.key === 'ArrowRight' && !$('#diaSeguinte').disabled) { e.preventDefault(); $('#diaSeguinte').click(); }
    else if (e.key.toLowerCase() === 'c') abrirCalendario();
  });
})();
