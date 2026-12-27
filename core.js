/* Fluydra — núcleo de cálculo (sem interface).
 * Lê o texto enviado pelo Atalho do iPhone, agrupa por dia e calcula
 * sono, recuperação e estresse a partir de HRV, FC de repouso e sono.
 * Funciona no navegador (window.FluydraCore) e no Node (testes).
 */
(function (root) {
  'use strict';

  const DIA = 86400000;
  const TIPOS = {
    HRV: 'hrv', VFC: 'hrv', VARIABILIDADE: 'hrv', HRV_SDNN: 'hrv',
    FCR: 'fcr', RHR: 'fcr', FC_REPOUSO: 'fcr', REPOUSO: 'fcr', RESTING: 'fcr',
    FC: 'fc', HR: 'fc', FREQUENCIA: 'fc', HEART: 'fc',
    SONO: 'sono', SLEEP: 'sono',
    PASSOS: 'passos', STEPS: 'passos',
    RESP: 'resp', RESPIRACAO: 'resp',
    ENERGIA: 'energia', KCAL: 'energia', ATIVA: 'energia', CALORIAS: 'energia',
    EXERCICIO: 'exercicio', EXERCISE: 'exercicio',
    SPO2: 'spo2', OXIGENIO: 'spo2', OXIGENACAO: 'spo2',
    TEMP: 'temp', TEMPERATURA: 'temp',
    VO2: 'vo2', VO2MAX: 'vo2', CONDICIONAMENTO: 'vo2',
    // novos (exportação do Saúde e Atalho)
    FCCAM: 'fccam', FC_CAMINHADA: 'fccam', FCREC: 'fcrec', RECUPERACAO_CARDIACA: 'fcrec',
    ESTAB: 'estab', ESTABILIDADE: 'estab', VELCAM: 'velcam', VELOCIDADE: 'velcam', PASSO: 'passo', COMPRIMENTO_PASSO: 'passo',
    ASSIM: 'assim', ASSIMETRIA: 'assim', APOIO: 'apoio', APOIO_DUPLO: 'apoio', ESCADA: 'escada', C6MIN: 'c6min',
    LUZ: 'luz', LUZ_DO_DIA: 'luz', EMPE: 'empe', EM_PE: 'empe', RUIDO: 'ruido', FONE: 'fone',
    MENTE: 'mente', ATENCAO_PLENA: 'mente', HUMOR: 'humor', DISTURB: 'disturb', DISTURBIOS: 'disturb',
    PESO: 'peso', IMC: 'imc', ALTURA: 'altura', GORDURA: 'gordura', PAS: 'pas', SISTOLICA: 'pas', PAD: 'pad', DIASTOLICA: 'pad',
    GLICOSE: 'glicose', GLICEMIA: 'glicose', AGUA: 'agua', CAFEINA: 'cafeina',
    TREINO: 'treino', ALERTA: 'alerta', ECG: 'ecg', ANEIS: 'aneis',
  };
  // como cada tipo extra vira um valor por dia
  const EXTRAS = {
    fccam: 'media', fcrec: 'media', estab: 'media', velcam: 'media', passo: 'media', assim: 'media', apoio: 'media', escada: 'media', c6min: 'media',
    luz: 'soma', empe: 'soma', ruido: 'media', fone: 'media', mente: 'soma', humor: 'media', disturb: 'media',
    peso: 'ultimo', imc: 'ultimo', gordura: 'ultimo', altura: 'ultimo', pas: 'media', pad: 'media', glicose: 'media', agua: 'soma', cafeina: 'soma',
  };
  const DIA_DO_SONO = { disturb: 1, resp: 1, spo2: 1, temp: 1 };
  const PERCENT = { estab: 1, assim: 1, apoio: 1, gordura: 1 };
  const NOMES_TREINO = {
    Walking: 'Caminhada', Running: 'Corrida', Cycling: 'Ciclismo', TraditionalStrengthTraining: 'Musculação', FunctionalStrengthTraining: 'Treino funcional',
    HighIntensityIntervalTraining: 'HIIT', Yoga: 'Ioga', Swimming: 'Natação', Elliptical: 'Elíptico', Rowing: 'Remo', MixedCardio: 'Cardio misto', Hiking: 'Trilha',
    Dance: 'Dança', SocialDance: 'Dança', CardioDance: 'Dança', CoreTraining: 'Core', Pilates: 'Pilates', Cooldown: 'Desaquecimento', StairClimbing: 'Escada',
    Flexibility: 'Alongamento', Soccer: 'Futebol', Tennis: 'Tênis', Basketball: 'Basquete', MindAndBody: 'Corpo e mente', TaiChi: 'Tai chi', WaterFitness: 'Hidroginástica',
    Stairs: 'Escadas', Boxing: 'Boxe', MartialArts: 'Artes marciais', Golf: 'Golfe', Volleyball: 'Vôlei', Other: 'Outro', Fishing: 'Pesca', Play: 'Brincadeira', PreparationAndRecovery: 'Recuperação',
  };
  const nomeTreino = (t) => NOMES_TREINO[String(t || '').replace('HKWorkoutActivityType', '')] || String(t || 'Treino').replace('HKWorkoutActivityType', '');

  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  function tipoDe(s) {
    const k = semAcento(s).toUpperCase().replace(/[\s-]+/g, '_');
    if (TIPOS[k]) return TIPOS[k];
    for (const chave of Object.keys(TIPOS)) if (k.startsWith(chave)) return TIPOS[chave];
    return null;
  }

  // Estágios do sono em português (iPhone em PT-BR) e inglês.
  function estagioDe(s) {
    const v = semAcento(s).toLowerCase();
    if (!v) return 'dormindo';
    if (v.includes('profund') || v.includes('deep')) return 'profundo';
    if (v.includes('rem')) return 'rem';
    if (v.includes('essencial') || v.includes('nucleo') || v.includes('leve') || v.includes('core') || v.includes('light')) return 'essencial';
    if (v.includes('acordad') || v.includes('despert') || v.includes('awake')) return 'acordado';
    if (v.includes('cama') || v.includes('bed')) return 'nacama';
    if (v.includes('dorm') || v.includes('asleep') || v.includes('sleep') || v.includes('unspec')) return 'dormindo';
    // Valores numéricos do HealthKit: 0 na cama, 1 dormindo, 2 acordado, 3 essencial, 4 profundo, 5 REM
    const n = Number(v);
    if (Number.isFinite(n)) return ['nacama', 'dormindo', 'acordado', 'essencial', 'profundo', 'rem'][n] || 'dormindo';
    return 'dormindo';
  }

  const MESES = { jan: 0, fev: 1, feb: 1, mar: 2, abr: 3, apr: 3, mai: 4, may: 4, jun: 5, jul: 6, ago: 7, aug: 7, set: 8, sep: 8, out: 9, oct: 9, nov: 10, dez: 11, dec: 11 };

  function lerData(s) {
    s = String(s || '').trim();
    if (!s) return NaN;
    let t = Date.parse(s);
    if (Number.isFinite(t)) return t;
    t = Date.parse(s.replace(' ', 'T'));
    if (Number.isFinite(t)) return t;
    // 20/12/2026 23:15(:00)
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})[ ,T]*(?:(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      const ano = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      return new Date(ano, m[2] - 1, m[1], m[4] || 0, m[5] || 0, m[6] || 0).getTime();
    }
    // 20 de dez. de 2026 23:15
    m = semAcento(s).toLowerCase().match(/^(\d{1,2})\s*(?:de\s*)?([a-z]{3})[a-z.]*\s*(?:de\s*)?(\d{4})[ ,a-z]*(?:(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m && MESES[m[2]] !== undefined) return new Date(Number(m[3]), MESES[m[2]], m[1], m[4] || 0, m[5] || 0, m[6] || 0).getTime();
    return NaN;
  }

  function lerNumero(s) {
    const m = String(s || '').replace(/\s/g, '').match(/-?\d+(?:[.,]\d+)?/);
    return m ? Number(m[0].replace(',', '.')) : NaN;
  }

  /** Converte o texto do Atalho em amostras [tipo, inicioMs, fimMs, valor]. */
  function lerTexto(texto) {
    const amostras = [];
    let ignoradas = 0;
    const linhas = String(texto || '').split(/\r?\n|;;/);
    for (let linha of linhas) {
      linha = linha.trim();
      if (!linha || linha.startsWith('#')) continue;
      const p = linha.split('|').map((x) => x.trim());
      if (p.length < 3) { ignoradas++; continue; }
      const tipo = tipoDe(p[0]);
      if (!tipo) { ignoradas++; continue; }
      const ini = lerData(p[1]);
      const fim = p.length >= 4 ? lerData(p[2]) : ini;
      const bruto = p.length >= 4 ? p.slice(3).join('|') : p[2];
      if (!Number.isFinite(ini)) { ignoradas++; continue; }
      let valor;
      if (tipo === 'sono') valor = estagioDe(bruto);
      else if (tipo === 'treino') { const q = bruto.split(';').map((x) => x.trim()); valor = { tipo: nomeTreino(q[0]), min: lerNumero(q[1]) || 0, kcal: lerNumero(q[2]) || null, fcMed: lerNumero(q[3]) || null, fcMax: lerNumero(q[4]) || null, dist: lerNumero(q[5]) || null }; }
      else if (tipo === 'alerta') valor = semAcento(bruto).toLowerCase().includes('irreg') ? 'irregular' : /baix|low/i.test(bruto) ? 'baixa' : /hipert|pressao/i.test(semAcento(bruto)) ? 'hipertensao' : /apne/i.test(bruto) ? 'apneia' : 'alta';
      else if (tipo === 'ecg') valor = { classe: bruto || 'ECG' };
      else if (tipo === 'aneis') { const q = bruto.split(';').map(lerNumero); valor = { mov: q[0], movMeta: q[1], ex: q[2], exMeta: q[3], pe: q[4], peMeta: q[5] }; }
      else {
        valor = lerNumero(bruto);
        if (!Number.isFinite(valor)) { ignoradas++; continue; }
        if (tipo === 'fc' || tipo === 'fcr') if (valor < 25 || valor > 230) { ignoradas++; continue; }
        if (tipo === 'spo2' && valor <= 1) valor *= 100;
        if (PERCENT[tipo] && valor <= 1) valor *= 100;
        if (tipo === 'spo2' && (valor < 70 || valor > 100)) { ignoradas++; continue; }
        if (tipo === 'temp' && (valor < 25 || valor > 43) && Math.abs(valor) > 5) { ignoradas++; continue; }
        if (tipo === 'hrv') { if (/\bs\b|seg/.test(bruto) && valor < 1) valor *= 1000; if (valor <= 0 || valor > 400) { ignoradas++; continue; } }
      }
      amostras.push([tipo, ini, Number.isFinite(fim) && fim >= ini ? fim : ini, valor]);
    }
    return { amostras, ignoradas };
  }

  /** Junta amostras novas às antigas, sem duplicar. */
  function mesclar(antigas, novas, diasGuardar = 800) {
    const mapa = new Map();
    const limite = Date.now() - diasGuardar * DIA, limiteFc = Date.now() - 30 * DIA;
    for (const a of antigas.concat(novas)) {
      if (a[2] < limite) continue;
      if (a[0] === 'fc') { if (a[1] < limiteFc) continue; mapa.set('fc|' + Math.floor(a[1] / 60000), a); } // FC: 1 por minuto, 30 dias
      else mapa.set(a.join('|'), a);
    }
    return [...mapa.values()].sort((a, b) => a[1] - b[1]);
  }

  // ---------- utilidades de data e estatística ----------
  const pad = (n) => String(n).padStart(2, '0');
  const chaveDia = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const diaParaMs = (k) => { const [a, m, d] = k.split('-').map(Number); return new Date(a, m - 1, d).getTime(); };
  const somaDias = (k, n) => { const d = new Date(diaParaMs(k)); d.setDate(d.getDate() + n); return chaveDia(d.getTime()); };
  const media = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);
  const dp = (v) => { if (v.length < 2) return NaN; const m = media(v); return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)); };
  const lim = (x, a, b) => Math.max(a, Math.min(b, x));
  // minutos depois das 18h (para comparar horários de dormir que cruzam a meia-noite)
  const minDesde18 = (ms) => { const d = new Date(ms); return ((d.getHours() * 60 + d.getMinutes()) - 18 * 60 + 1440) % 1440; };

  function unir(intervalos) {
    const s = intervalos.slice().sort((a, b) => a[0] - b[0]);
    const r = [];
    for (const [a, b] of s) {
      if (r.length && a <= r[r.length - 1][1]) r[r.length - 1][1] = Math.max(r[r.length - 1][1], b);
      else r.push([a, b]);
    }
    return r;
  }
  const duracao = (iv) => iv.reduce((t, [a, b]) => t + (b - a), 0);
  const subtrair = (iv, menos) => {
    // remove de iv os trechos cobertos por "menos" (ambos já unidos)
    let res = iv.map((x) => x.slice());
    for (const [ma, mb] of menos) {
      const nova = [];
      for (const [a, b] of res) {
        if (mb <= a || ma >= b) { nova.push([a, b]); continue; }
        if (ma > a) nova.push([a, ma]);
        if (mb < b) nova.push([mb, b]);
      }
      res = nova;
    }
    return res;
  };

  /** Agrupa amostras por dia (o sono conta no dia em que você acorda). */
  function resumirDias(amostras) {
    const dias = {};
    const dia = (k) => (dias[k] = dias[k] || { data: k, hrvAmostras: [], fcr: [], fc: [], fcAmostras: [], passos: 0, energia: 0, exercicio: 0, cum: { passos: {}, energia: {}, exercicio: {} }, treinos: [], alertas: [], ecgs: [], aneis: null, ex: {}, resp: [], spo2: [], temp: [], vo2: [], sonoIv: {} });
    // passos/calorias/exercício: o mesmo período importado de novo (ex.: hoje de manhã e à noite) fica só com o maior valor
    const somar = (tipo, ini, valor) => { const c = dia(chaveDia(ini)).cum[tipo], m = Math.floor(ini / 60000); c[m] = Math.max(c[m] || 0, valor); };

    for (const [tipo, ini, fim, valor] of amostras) {
      if (tipo === 'sono') {
        // noite começa às 18h: um cochilo às 14h fica no mesmo dia, dormir às 23h conta para o dia seguinte
        const k = chaveDia(ini + 6 * 3600000);
        const d = dia(k);
        (d.sonoIv[valor] = d.sonoIv[valor] || []).push([ini, Math.max(fim, ini)]);
      } else if (tipo === 'hrv') dia(chaveDia(ini)).hrvAmostras.push([ini, valor]);
      else if (tipo === 'fcr') dia(chaveDia(ini)).fcr.push(valor);
      else if (tipo === 'fc') { const d = dia(chaveDia(ini)); d.fc.push(valor); d.fcAmostras.push([ini, valor]); }
      else if (tipo === 'energia') somar('energia', ini, valor);
      else if (tipo === 'exercicio') somar('exercicio', ini, valor);
      else if (tipo === 'spo2') dia(chaveDia(ini + 6 * 3600000)).spo2.push(valor);
      else if (tipo === 'temp') dia(chaveDia(ini + 6 * 3600000)).temp.push(valor);
      else if (tipo === 'vo2') dia(chaveDia(ini)).vo2.push(valor);
      else if (tipo === 'treino') dia(chaveDia(ini)).treinos.push(Object.assign({ ini, fim }, valor));
      else if (tipo === 'alerta') dia(chaveDia(ini)).alertas.push({ ini, tipo: valor });
      else if (tipo === 'ecg') dia(chaveDia(ini)).ecgs.push(Object.assign({ ini }, valor));
      else if (tipo === 'aneis') dia(chaveDia(ini)).aneis = valor;
      else if (EXTRAS[tipo]) {
        const d = dia(chaveDia(ini + (DIA_DO_SONO[tipo] ? 6 * 3600000 : 0)));
        const modo = EXTRAS[tipo], e = (d.ex[tipo] = d.ex[tipo] || (modo === 'media' ? [] : modo === 'soma' ? {} : [0, NaN]));
        if (modo === 'media') e.push(valor);
        else if (modo === 'soma') { const m = Math.floor(ini / 60000); e[m] = Math.max(e[m] || 0, valor); }
        else if (ini >= e[0]) { e[0] = ini; e[1] = valor; }
      }
      else if (tipo === 'passos') somar('passos', ini, valor);
      else if (tipo === 'resp') dia(chaveDia(ini + 6 * 3600000)).resp.push(valor);
    }

    for (const d of Object.values(dias)) {
      for (const t of ['passos', 'energia', 'exercicio']) d[t] = Object.values(d.cum[t]).reduce((a, b) => a + b, 0);
      delete d.cum;
      d.x = {};
      for (const [t, e] of Object.entries(d.ex)) {
        const modo = EXTRAS[t];
        const v = modo === 'media' ? (e.length ? media(e) : NaN) : modo === 'soma' ? Object.values(e).reduce((a, b) => a + b, 0) : e[1];
        if (Number.isFinite(v)) d.x[t] = v;
      }
      delete d.ex;
      d.disturbios = Number.isFinite(d.x.disturb) ? d.x.disturb : NaN;
      // minutos de treino também contam como exercício quando o Watch não mandou os minutos
      const minTreino = d.treinos.reduce((a, t) => a + (t.min || 0), 0);
      if (!d.exercicio && minTreino) d.exercicio = minTreino;
      const iv = {};
      for (const k of Object.keys(d.sonoIv)) iv[k] = unir(d.sonoIv[k]);
      const temEstagios = ['essencial', 'profundo', 'rem'].some((k) => iv[k] && iv[k].length);
      // sono = união de tudo que é "dormindo"; acordado durante a noite é descontado
      let dormindo = unir([...(iv.essencial || []), ...(iv.profundo || []), ...(iv.rem || []), ...(temEstagios ? [] : (iv.dormindo || []))]);
      if (!dormindo.length && iv.dormindo) dormindo = iv.dormindo;
      const acordado = iv.acordado || [];
      dormindo = subtrair(dormindo, acordado);
      const minDorm = duracao(dormindo) / 60000;
      if (minDorm >= 30) {
        const deitar = dormindo[0][0];
        const levantar = dormindo[dormindo.length - 1][1];
        const janela = (levantar - deitar) / 60000;
        const est = { profundo: 0, essencial: 0, rem: 0 };
        if (temEstagios) for (const k of Object.keys(est)) est[k] = duracao(subtrair(iv[k] || [], acordado)) / 60000;
        const minAcordado = Math.max(0, janela - minDorm);
        d.sono = {
          minutos: Math.round(minDorm),
          deitar, levantar,
          eficiencia: janela > 0 ? minDorm / janela : NaN,
          acordado: Math.round(minAcordado),
          estagios: temEstagios ? { profundo: Math.round(est.profundo), essencial: Math.round(est.essencial), rem: Math.round(est.rem) } : null,
          naCama: Math.round(duracao(unir(Object.values(iv).flat())) / 60000),
        };
        // HRV medido durante o sono vale mais (é o que Apple, Whoop e afins usam)
        const noturno = [];
        for (const dd of [d, dias[somaDias(d.data, -1)]]) if (dd) for (const [t, v] of dd.hrvAmostras) if (t >= deitar - 1800000 && t <= levantar + 1800000) noturno.push(v);
        d.hrvNoite = noturno.length ? media(noturno) : NaN;
      }
      d.hrvDia = d.hrvAmostras.length ? media(d.hrvAmostras.map((x) => x[1])) : NaN;
      d.hrv = Number.isFinite(d.hrvNoite) ? d.hrvNoite : d.hrvDia;
      d.fcRepouso = d.fcr.length ? media(d.fcr) : NaN;
      d.fcMedia = d.fc.length ? media(d.fc) : NaN;
      d.fcMin = d.fc.length ? Math.min(...d.fc) : NaN;
      d.fcMax = d.fc.length ? Math.max(...d.fc) : NaN;
      d.respiracao = d.resp.length ? media(d.resp) : NaN;
      d.oxigenio = d.spo2.length ? media(d.spo2) : NaN;
      d.temperatura = d.temp.length ? media(d.temp) : NaN;
      d.vo2max = d.vo2.length ? media(d.vo2) : NaN;
      d.fcAmostras.sort((a, b) => a[0] - b[0]);
      delete d.sonoIv; delete d.fcr; delete d.fc; delete d.resp; delete d.spo2; delete d.temp; delete d.vo2;
    }
    return dias;
  }

  /** Linha de base: até 30 dias anteriores (não inclui o próprio dia). */
  function linhaDeBase(dias, k, n = 30) {
    const hrv = [], fcr = [], sono = [], deitar = [];
    for (let i = 1; i <= n; i++) {
      const d = dias[somaDias(k, -i)];
      if (!d) continue;
      if (Number.isFinite(d.hrv) && d.hrv > 0) hrv.push(Math.log(d.hrv));
      if (Number.isFinite(d.fcRepouso)) fcr.push(d.fcRepouso);
      if (d.sono) { sono.push(d.sono.minutos / 60); if (i <= 14) deitar.push(minDesde18(d.sono.deitar)); }
    }
    return {
      hrv: hrv.length >= 4 ? { m: media(hrv), dp: Math.max(dp(hrv), 0.08), n: hrv.length, ms: Math.exp(media(hrv)) } : null,
      fcr: fcr.length >= 4 ? { m: media(fcr), dp: Math.max(dp(fcr), 2), n: fcr.length } : null,
      sono: sono.length >= 3 ? { m: media(sono), n: sono.length } : null,
      deitar: deitar.length >= 3 ? { m: media(deitar), dp: dp(deitar), n: deitar.length } : null,
      diasComDados: Math.max(hrv.length, fcr.length),
    };
  }

  function nivel(v, inverso = false) {
    if (!Number.isFinite(v)) return null;
    const alto = v >= 67, baixo = v < 34;
    if (inverso) return alto ? 'ruim' : baixo ? 'bom' : 'medio';
    return alto ? 'bom' : baixo ? 'ruim' : 'medio';
  }

  /** Calcula as notas de um dia. */
  function avaliarDia(dias, k, cfg = {}) {
    const meta = cfg.metaSono || 8;
    const d = dias[k] || { data: k };
    const base = linhaDeBase(dias, k);
    const r = { data: k, dia: d, base };

    // Sono 0–100
    if (d.sono) {
      const s = d.sono;
      const pDur = lim((s.minutos / 60 / meta - 0.5) / 0.5, 0, 1) * 50; // metade da meta = 0 ponto
      const pEf = Number.isFinite(s.eficiencia) ? lim((s.eficiencia - 0.7) / 0.25, 0, 1) * 20 : 14;
      let pRest = 14, restaurador = NaN;
      if (s.estagios && s.minutos > 0) { restaurador = (s.estagios.profundo + s.estagios.rem) / s.minutos; pRest = lim(restaurador / 0.4, 0, 1) * 20; }
      let pReg = 8, desvio = NaN;
      if (base.deitar) { desvio = Math.abs(minDesde18(s.deitar) - base.deitar.m); pReg = lim(1 - desvio / 90, 0, 1) * 10; }
      r.sono = { nota: Math.round(pDur + pEf + pRest + pReg), restaurador, desvioHorario: desvio };
    }

    // Recuperação e estresse dependem da linha de base pessoal
    const zHrv = base.hrv && Number.isFinite(d.hrv) && d.hrv > 0 ? lim((Math.log(d.hrv) - base.hrv.m) / base.hrv.dp, -2.5, 2.5) : null;
    const zFcr = base.fcr && Number.isFinite(d.fcRepouso) ? lim((d.fcRepouso - base.fcr.m) / base.fcr.dp, -2.5, 2.5) : null;
    const zSono = d.sono ? lim((d.sono.minutos / 60 - meta) / 1, -2.5, 1) : null;
    r.z = { hrv: zHrv, fcr: zFcr, sono: zSono };

    if (zHrv !== null || zFcr !== null) {
      let soma = 0, peso = 0;
      if (zHrv !== null) { soma += 0.5 * zHrv; peso += 0.5; }
      if (zFcr !== null) { soma += 0.25 * -zFcr; peso += 0.25; }
      if (zSono !== null) { soma += 0.25 * zSono; peso += 0.25; }
      r.recuperacao = { nota: Math.round(lim(62 + 18 * (soma / peso), 0, 100)) };
      let s = 0, p = 0;
      if (zHrv !== null) { s += 0.6 * -zHrv; p += 0.6; }
      if (zFcr !== null) { s += 0.4 * zFcr; p += 0.4; }
      r.estresse = { nota: Math.round(lim(35 + 20 * (s / p), 0, 100)) };
    } else {
      r.calibrando = { dias: base.diasComDados, faltam: Math.max(0, 4 - base.diasComDados) };
    }
    if (r.recuperacao) {
      r.recuperacao.nivel = nivel(r.recuperacao.nota);
      const n = r.recuperacao.nota;
      r.esforcoAlvo = n >= 67 ? [14, 18] : n >= 34 ? [10, 14] : [0, 10];
    }
    if (r.estresse) r.estresse.escala = Math.round((r.estresse.nota / 100) * 3 * 10) / 10;
    r.necessidade = necessidadeSono(dias, k, cfg);
    if (r.sono) r.sono.desempenho = Math.min(100, Math.round((d.sono.minutos / r.necessidade.total) * 100));
    r.esforco = esforco(dias, k, cfg);
    if (r.estresse) r.estresse.nivel = nivel(r.estresse.nota, true);
    if (r.sono) r.sono.nivel = nivel(r.sono.nota);
    r.dicas = dicas(dias, k, r, cfg);
    return r;
  }

  const hm = (min) => { min = Math.round(min); const h = Math.floor(min / 60), m = min % 60; return h ? `${h}h${m ? ' ' + pad(m) + 'min' : ''}` : `${m}min`; };
  const horaTexto = (minDe18) => { const t = (Math.round(minDe18) + 18 * 60) % 1440; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };

  /** Dicas por regras — tudo calculado aqui, nada sai do aparelho. */
  function dicas(dias, k, r, cfg) {
    const meta = cfg.metaSono || 8;
    const d = r.dia, b = r.base, lista = [];
    const add = (tipo, titulo, texto, prioridade) => lista.push({ tipo, titulo, texto, prioridade });

    // últimas 7 noites
    const noites = [];
    for (let i = 0; i < 7; i++) { const x = dias[somaDias(k, -i)]; if (x && x.sono) noites.push(x.sono); }

    if (r.recuperacao) {
      if (r.recuperacao.nota < 34) add('alerta', 'Dia de pegar leve', 'Sua recuperação está baixa. Prefira caminhada ou alongamento em vez de treino forte, e tente dormir mais cedo hoje.', 1);
      else if (r.recuperacao.nota >= 67) add('bom', 'Corpo pronto', 'Recuperação boa: se você treina, hoje é um bom dia para um treino mais puxado.', 5);
    }

    if (d.sono) {
      const falta = meta * 60 - d.sono.minutos;
      if (falta > 30) {
        let texto = `Você dormiu ${hm(d.sono.minutos)}, ${hm(falta)} abaixo da sua meta de ${meta}h.`;
        texto += ' Siga o Plano de sono: a faixa “Desempenho” já considera a dívida de sono e o esforço do dia.';
        add('alerta', 'Sono curto', texto, 2);
      }
      if (Number.isFinite(d.sono.eficiencia) && d.sono.eficiencia < 0.85) add('aviso', 'Muito tempo acordado na cama', `Você passou ${hm(d.sono.acordado)} acordado durante a noite. Evite café depois das 14h e, se não pegar no sono em uns 20 minutos, levante e faça algo calmo com pouca luz.`, 3);
      if (Number.isFinite(r.sono.restaurador) && r.sono.restaurador < 0.3) add('aviso', 'Pouco sono profundo e REM', 'Quarto escuro e fresco, jantar leve pelo menos 3 horas antes de deitar e evitar álcool à noite ajudam a aprofundar o sono.', 4);
    }

    if (noites.length >= 4) {
      const hs = noites.map((s) => minDesde18(s.deitar));
      const desvio = dp(hs), m = media(hs);
      if (desvio > 60) add('aviso', 'Horários irregulares', `O horário em que você dorme varia cerca de ${hm(desvio)} de uma noite para outra. Tente deitar sempre na mesma faixa de 30 minutos, inclusive no fim de semana.`, 3);
      if (m > 6.5 * 60) add('aviso', 'Dormindo tarde', `Você tem dormido em média às ${horaTexto(m)}. Antecipe 15 minutos por semana até chegar ao horário ideal.`, 4);
    }

    if (b.fcr && Number.isFinite(d.fcRepouso) && d.fcRepouso - b.fcr.m >= 5) add('alerta', 'Frequência de repouso alta', `Sua FC de repouso está em ${Math.round(d.fcRepouso)} bpm, ${Math.round(d.fcRepouso - b.fcr.m)} acima do seu normal. Cansaço, calor, álcool ou início de gripe costumam causar isso: hidrate-se e descanse. Se continuar por vários dias ou vier com outros sintomas, procure um médico.`, 1);

    // HRV abaixo da base por 3 dias seguidos
    let seguidos = 0;
    for (let i = 0; i < 3; i++) {
      const kk = somaDias(k, -i), x = dias[kk], bb = linhaDeBase(dias, kk);
      if (x && bb.hrv && Number.isFinite(x.hrv) && (Math.log(x.hrv) - bb.hrv.m) / bb.hrv.dp < -0.75) seguidos++;
    }
    if (seguidos === 3) add('alerta', 'Cansaço acumulado', 'Sua variabilidade cardíaca (HRV) está abaixo do normal há 3 dias. Reduza a intensidade dos treinos e reserve momentos de descanso.', 2);

    if (r.estresse && r.estresse.nota >= 67) add('aviso', 'Estresse alto', 'Faça pausas de respiração lenta (inspire 4 s, expire 6 s, por 5 minutos) — o app Atenção Plena do Watch ajuda. Uma caminhada leve também baixa o estresse.', 2);

    const passos = [];
    for (let i = 1; i <= 7; i++) { const x = dias[somaDias(k, -i)]; if (x && x.passos > 0) passos.push(x.passos); }
    if (passos.length >= 4 && media(passos) < 5000) add('aviso', 'Pouco movimento', `Média de ${Math.round(media(passos)).toLocaleString('pt-BR')} passos por dia na última semana. Caminhadas curtas ao longo do dia melhoram o sono e a recuperação.`, 4);

    if (r.esforco && r.recuperacao && r.esforco.valor > r.esforcoAlvo[1] + 2 && r.recuperacao.nota < 34) add('aviso', 'Esforço acima do recomendado', `Seu esforço de hoje (${r.esforco.valor}) passou da faixa indicada para a sua recuperação (${r.esforcoAlvo[0]}–${r.esforcoAlvo[1]}). Compense com uma noite de sono mais longa.`, 3);
    if (!lista.length) add('bom', 'Tudo dentro do seu normal', 'Seus números de hoje estão na sua faixa habitual. Mantenha a rotina.', 9);
    return lista.sort((a, b) => a.prioridade - b.prioridade);
  }

  /** Série para o histórico. */
  function serie(dias, fim, n, cfg) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) out.push(avaliarDia(dias, somaDias(fim, -i), cfg));
    return out;
  }

  /** Arquivo para o Helyx importar. */
  function exportarHelyx(dias, cfg) {
    const ks = Object.keys(dias).sort();
    return {
      formato: 'fluydra-helyx-v1',
      geradoEm: new Date().toISOString(),
      origem: 'Fluydra (Apple Watch via Atalhos)',
      dias: ks.map((k) => {
        const r = avaliarDia(dias, k, cfg), d = dias[k];
        const n = (x, c = 1) => (Number.isFinite(x) ? Math.round(x * c) / c : null);
        return {
          data: k,
          sono: d.sono ? { minutos: d.sono.minutos, deitar: new Date(d.sono.deitar).toISOString(), levantar: new Date(d.sono.levantar).toISOString(), eficiencia: n(d.sono.eficiencia, 100), estagios: d.sono.estagios } : null,
          hrvMs: n(d.hrv, 10), fcRepouso: n(d.fcRepouso, 10), fcMedia: n(d.fcMedia, 10), fcMin: n(d.fcMin), fcMax: n(d.fcMax),
          passos: d.passos || null,
          notas: { sono: r.sono ? r.sono.nota : null, recuperacao: r.recuperacao ? r.recuperacao.nota : null, estresse: r.estresse ? r.estresse.nota : null },
        };
      }),
    };
  }

  /** Dados de exemplo (para testar sem o relógio). */
  function exemplo(nDias = 45, hoje = new Date(), opc = {}) {
    // opc.soHoje + opc.semente: gera só o último dia a partir do estado do sorteio (usado para achar exemplos misturados)
    let semente = opc.soHoje ? opc.semente : 7;
    const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
    const g = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;
    const L = [];
    const iso = (ms) => new Date(ms).toISOString();
    const base = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();
    for (let i = opc.soHoje ? 0 : nDias - 1; i >= 0; i--) {
      if (i === 0 && opc.capturar) opc.capturar.semente = semente;
      const dia = base - i * DIA;
      const cansado = i === 2 || i === 1 || i === 9;
      const deitar = dia - 60 * 60000 * (1.3 + g() * 0.6 + (cansado ? -1 : 0)); // ~22:40
      let t = deitar;
      const totalMin = 60 * (7.5 + g() * 0.6 - (cansado ? 1.4 : 0));
      const fim = deitar + totalMin * 60000;
      L.push(`SONO|${iso(deitar - 10 * 60000)}|${iso(fim + 5 * 60000)}|Na Cama`);
      const ciclo = ['Essencial', 'Profundo', 'Essencial', 'REM'];
      let c = 0;
      while (t < fim) {
        const est = ciclo[c % 4];
        let dur = est === 'Profundo' ? (c < 6 ? 30 : 12) : est === 'REM' ? (c < 6 ? 12 : 28) : 35;
        dur = dur * (0.8 + rnd() * 0.4);
        const f = Math.min(fim, t + dur * 60000);
        L.push(`SONO|${iso(t)}|${iso(f)}|${est}`);
        t = f;
        if (rnd() < 0.12) { const a = t + (2 + rnd() * 8) * 60000; L.push(`SONO|${iso(t)}|${iso(a)}|Acordado`); t = a; }
        c++;
      }
      const hrv = Math.exp(Math.log(42) + g() * 0.18 - (cansado ? 0.35 : 0));
      for (let h = 1; h <= 5; h++) L.push(`HRV|${iso(deitar + h * 70 * 60000)}|${iso(deitar + h * 70 * 60000)}|${(hrv * (0.9 + rnd() * 0.2)).toFixed(1)} ms`);
      L.push(`HRV|${iso(dia + 15 * 3600000)}|${iso(dia + 15 * 3600000)}|${(hrv * 0.8).toFixed(1)}`);
      L.push(`FCR|${iso(dia + 9 * 3600000)}|${iso(dia + 9 * 3600000)}|${Math.round(60 + g() * 2 + (cansado ? 6 : 0))} bpm`);
      // FC a cada 10 min (mais denso nos últimos 14 dias), com treino em alguns dias
      const treino = (i % 7 === 1 || i % 7 === 3 || i % 7 === 5) && !cansado;
      const ultimo = i === 0 ? (hoje.getHours() * 60 + hoje.getMinutes()) : 1440;
      if (i < 14) for (let mnt = 0; mnt < ultimo; mnt += 10) {
        const h = mnt / 60;
        let hr = h < 6.3 ? 55 : h < 8 ? 70 : h < 22.5 ? 82 + 8 * Math.sin(h) : 60;
        if (treino && h >= 18 && h < 19) hr = 138 + 10 * rnd();
        L.push(`FC|${iso(dia + mnt * 60000)}|${iso(dia + mnt * 60000)}|${Math.round(hr + g() * 5)}`);
      }
      if (i > 0) {
        L.push(`PASSOS|${iso(dia)}|${iso(dia + DIA - 1)}|${Math.round(7200 + g() * 2500 + (treino ? 2500 : 0))}`);
        L.push(`ENERGIA|${iso(dia)}|${iso(dia + DIA - 1)}|${Math.round(380 + g() * 90 + (treino ? 420 : 0))} kcal`);
        L.push(`EXERCICIO|${iso(dia)}|${iso(dia + DIA - 1)}|${Math.round(18 + g() * 8 + (treino ? 45 : 0))}`);
      }
      L.push(`RESP|${iso(deitar + 3 * 3600000)}|${iso(deitar + 3 * 3600000)}|${(14.2 + g() * 0.4 + (cansado ? 0.8 : 0)).toFixed(1)}`);
      L.push(`SPO2|${iso(deitar + 4 * 3600000)}|${iso(deitar + 4 * 3600000)}|${Math.round(96 + g())}%`);
      L.push(`TEMP|${iso(deitar + 2 * 3600000)}|${iso(fim)}|${(35.6 + g() * 0.15 + (i === 1 ? 0.7 : 0)).toFixed(2)}`);
      if (i % 10 === 4) L.push(`VO2|${iso(dia + 18 * 3600000)}|${iso(dia + 18 * 3600000)}|${(31.5 + g()).toFixed(1)}`);
      // extras: treinos, anéis, coração, mobilidade, rotina, corpo
      const meio = dia + 12 * 3600000;
      if (treino) {
        const tipoT = ['Walking', 'TraditionalStrengthTraining', 'Walking', 'Cycling'][i % 4];
        const minT = Math.round(40 + g() * 8);
        L.push(`TREINO|${iso(dia + 18 * 3600000)}|${iso(dia + 18 * 3600000 + minT * 60000)}|${tipoT};${minT};${Math.round(minT * 7.5)};${Math.round(118 + g() * 6)};${Math.round(145 + g() * 8)};${tipoT === 'Walking' ? (minT / 12).toFixed(1) : tipoT === 'Cycling' ? (minT / 3).toFixed(1) : ''}`);
        L.push(`FCREC|${iso(dia + 19 * 3600000)}|${iso(dia + 19 * 3600000)}|${Math.round(24 + g() * 3)}`);
      }
      if (i > 0) L.push(`ANEIS|${iso(dia)}|${iso(dia + DIA - 1000)}|${Math.round(380 + g() * 90 + (treino ? 420 : 0))};600;${Math.round(18 + g() * 8 + (treino ? 45 : 0))};30;${Math.round(10 + g() * 2)};12`);
      L.push(`FCCAM|${iso(meio)}|${iso(meio)}|${Math.round(96 + g() * 3 - (45 - i) * 0.05)}`);
      L.push(`ESTAB|${iso(meio)}|${iso(meio)}|${(0.82 + g() * 0.03).toFixed(2)}`);
      L.push(`VELCAM|${iso(meio)}|${iso(meio)}|${(4.6 + g() * 0.15).toFixed(2)}`);
      L.push(`PASSO|${iso(meio)}|${iso(meio)}|${Math.round(68 + g() * 2)}`);
      L.push(`ASSIM|${iso(meio)}|${iso(meio)}|${(0.03 + Math.abs(g()) * 0.01).toFixed(3)}`);
      L.push(`APOIO|${iso(meio)}|${iso(meio)}|${(0.29 + g() * 0.01).toFixed(3)}`);
      if (i > 0) {
        L.push(`LUZ|${iso(dia)}|${iso(dia + DIA - 1000)}|${Math.round(32 + g() * 18 + (treino ? 25 : 0))}`);
        L.push(`EMPE|${iso(dia)}|${iso(dia + DIA - 1000)}|${Math.round(160 + g() * 40)}`);
        L.push(`RUIDO|${iso(meio)}|${iso(meio)}|${Math.round(66 + g() * 4)}`);
        L.push(`CAFEINA|${iso(dia)}|${iso(dia + DIA - 1000)}|${Math.round(160 + g() * 70 + (cansado ? 120 : 0))}`);
        L.push(`AGUA|${iso(dia)}|${iso(dia + DIA - 1000)}|${Math.round(1700 + g() * 300)}`);
      }
      if (i % 3 === 0) L.push(`PESO|${iso(dia + 7 * 3600000)}|${iso(dia + 7 * 3600000)}|${(82.4 - (45 - i) * 0.03 + g() * 0.2).toFixed(1)}`);
      if (i % 5 === 0) { L.push(`PAS|${iso(dia + 8 * 3600000)}|${iso(dia + 8 * 3600000)}|${Math.round(124 + g() * 5)}`); L.push(`PAD|${iso(dia + 8 * 3600000)}|${iso(dia + 8 * 3600000)}|${Math.round(79 + g() * 3)}`); }
      if (i % 4 === 2) L.push(`MENTE|${iso(dia + 21 * 3600000)}|${iso(dia + 21 * 3600000 + 5 * 60000)}|5`);
      L.push(`DISTURB|${iso(deitar + 4 * 3600000)}|${iso(deitar + 4 * 3600000)}|${(3.2 + g() * 0.6).toFixed(1)}`);
      if (i === 12) L.push(`ALERTA|${iso(dia + 15 * 3600000)}|${iso(dia + 15 * 3600000)}|alta`);
      if (i === 20) L.push(`ECG|${iso(dia + 10 * 3600000)}|${iso(dia + 10 * 3600000)}|Ritmo sinusal`);
    }
    return L.join('\n');
  }

  // ---------- Esforço (0–21), zonas de FC ----------
  function idadeDe(cfg, k) {
    if (!cfg.nascimento) return null;
    const n = new Date(cfg.nascimento + 'T12:00:00'), d = new Date(diaParaMs(k));
    let a = d.getFullYear() - n.getFullYear();
    if (d.getMonth() < n.getMonth() || (d.getMonth() === n.getMonth() && d.getDate() < n.getDate())) a--;
    return a;
  }
  function fcMaxima(cfg, k) { if (cfg.fcMax) return cfg.fcMax; const i = idadeDe(cfg, k); return i ? Math.round(208 - 0.7 * i) : 185; }

  function esforco(dias, k, cfg = {}) {
    const d = dias[k];
    if (!d) return null;
    const max = fcMaxima(cfg, k);
    const b = linhaDeBase(dias, k);
    const repouso = Number.isFinite(d.fcRepouso) ? d.fcRepouso : b.fcr ? b.fcr.m : 60;
    const am = d.fcAmostras || [];
    const zonas = [0, 0, 0, 0, 0]; // minutos em 50-60, 60-70, 70-80, 80-90, 90-100 % da FC máx.
    let trimp = 0, cobertura = 0;
    for (let i = 0; i < am.length; i++) {
      const prox = i + 1 < am.length ? am[i + 1][0] : am[i][0] + 60000;
      const min = Math.min(10, Math.max(0, (prox - am[i][0]) / 60000));
      const hr = am[i][1];
      const res = lim((hr - repouso) / (max - repouso), 0, 1);
      trimp += min * res * 0.64 * Math.exp(1.92 * res);
      cobertura += min;
      const pct = hr / max;
      if (pct >= 0.5) zonas[Math.min(4, Math.floor((pct - 0.5) * 10))] += min;
    }
    let valor = null, fonte = null;
    if (am.length >= 40 && cobertura >= 360) { valor = 21 * (1 - Math.exp(-trimp / 250)); fonte = 'fc'; }
    else if (d.energia > 0) { valor = 21 * (1 - Math.exp(-d.energia / 900)); fonte = 'energia'; }
    if (valor === null) return null;
    return { valor: Math.round(valor * 10) / 10, fonte, zonas: fonte === 'fc' ? zonas.map(Math.round) : null, fcMax: max, kcal: d.energia || null, exercicio: d.exercicio || null };
  }

  // ---------- Necessidade de sono e plano ----------
  function necessidadeSono(dias, k, cfg = {}) {
    const base = (cfg.metaSono || 8) * 60;
    let deficit = 0, n = 0;
    for (let i = 1; i <= 3; i++) { const x = dias[somaDias(k, -i)]; if (x && x.sono) { deficit += Math.max(0, base - x.sono.minutos); n++; } }
    const divida = n ? Math.min(90, (deficit / n) * 0.5) : 0;
    const e = esforco(dias, somaDias(k, -1), cfg);
    const ajusteEsforco = e && e.valor > 12 ? Math.min(45, (e.valor - 12) * 5) : 0;
    return { base, divida: Math.round(divida), esforco: Math.round(ajusteEsforco), total: Math.round(base + divida + ajusteEsforco) };
  }
  function planoSono(dias, k, cfg = {}) {
    // noite que termina amanhã: usa a necessidade de amanhã e o horário típico de acordar
    const amanha = somaDias(k, 1);
    const nec = necessidadeSono(Object.assign({}, dias), amanha, cfg);
    const acordar = [];
    for (let i = 0; i < 14; i++) { const x = dias[somaDias(k, -i)]; if (x && x.sono) acordar.push(minDesde18(x.sono.levantar)); }
    const ac = cfg.acordar ? (() => { const [h, m] = cfg.acordar.split(':').map(Number); return ((h * 60 + m) - 18 * 60 + 1440) % 1440; })() : acordar.length >= 3 ? media(acordar) : null;
    if (ac === null) return { necessidade: nec, opcoes: null };
    const latencia = 15;
    return {
      necessidade: nec, acordar: horaTexto(ac),
      opcoes: [['Pico', 1], ['Desempenho', 0.85], ['Mínimo', 0.7]].map(([nome, p]) => ({ nome, pct: Math.round(p * 100), deitar: horaTexto(ac - nec.total * p - latencia), horas: nec.total * p })),
    };
  }

  // ---------- Monitor de Saúde ----------
  const VITAIS = [
    { k: 'fcRepouso', nome: 'FC de repouso', un: 'bpm', casas: 0, piso: 2 },
    { k: 'hrv', nome: 'HRV', un: 'ms', casas: 0, piso: 0, log: true },
    { k: 'respiracao', nome: 'Frequência respiratória', un: 'rpm', casas: 1, piso: 0.4 },
    { k: 'oxigenio', nome: 'Oxigênio no sangue', un: '%', casas: 0, piso: 1 },
    { k: 'temperatura', nome: 'Temperatura do pulso', un: '°C', casas: 1, piso: 0.25 },
    { k: 'disturbios', nome: 'Distúrbios respiratórios', un: '/h', casas: 1, piso: 0.5 },
  ];
  function monitorSaude(dias, k) {
    const d = dias[k] || {};
    const existe = (v) => { for (let i = 0; i < 120; i++) { const x = dias[somaDias(k, -i)]; if (x && Number.isFinite(x[v.k])) return true; } return false; };
    return VITAIS.filter(existe).map((v) => {
      const hist = [];
      for (let i = 1; i <= 30; i++) { const x = dias[somaDias(k, -i)]; if (x && Number.isFinite(x[v.k]) && x[v.k] > 0) hist.push(v.log ? Math.log(x[v.k]) : x[v.k]); }
      const valor = d[v.k];
      if (hist.length < 5) return Object.assign({}, v, { valor, status: Number.isFinite(valor) ? 'calibrando' : 'semdados' });
      const m = media(hist);
      const s = v.log ? Math.max(dp(hist), 0.08) : Math.max(dp(hist), v.piso);
      const faixa = v.log ? [Math.exp(m - 2 * s), Math.exp(m + 2 * s)] : [m - 2 * s, m + 2 * s];
      const normal = v.log ? Math.exp(m) : m;
      let status = 'semdados';
      if (Number.isFinite(valor)) status = valor < faixa[0] || valor > faixa[1] ? 'fora' : 'normal';
      return Object.assign({}, v, { valor, normal, faixa, status });
    });
  }

  // ---------- Idade Fluydra (estimativa simplificada) ----------
  function janela(dias, k, n, f) { const r = []; for (let i = 0; i < n; i++) { const x = dias[somaDias(k, -i)]; if (x) { const v = f(x); if (Number.isFinite(v)) r.push(v); } } return r; }
  function fatoresIdade(dias, k, cfg) {
    const idade = idadeDe(cfg, k);
    const f = [];
    const add = (nome, valorTxt, anos, meta) => f.push({ nome, valorTxt, anos, meta });
    const sono = janela(dias, k, 30, (x) => (x.sono ? x.sono.minutos / 60 : NaN));
    if (sono.length >= 7) { const m = media(sono); add('Horas de sono', hm(m * 60) + '/noite', m < 6 ? 2.5 : m < 7 ? 1 : m <= 8.5 ? -1 : 1, '7 a 8h30'); }
    const deitar = janela(dias, k, 30, (x) => (x.sono ? minDesde18(x.sono.deitar) : NaN));
    if (deitar.length >= 7) { const s = dp(deitar); add('Regularidade do sono', `varia ${hm(s)}`, s < 30 ? -1.5 : s < 60 ? 0 : 1.5, 'menos de 30 min'); }
    const fcr = janela(dias, k, 30, (x) => x.fcRepouso);
    if (fcr.length >= 7) { const m = media(fcr); add('FC de repouso', `${Math.round(m)} bpm`, m < 55 ? -2 : m < 62 ? -1 : m < 70 ? 0 : m < 80 ? 1.5 : 3, 'abaixo de 62'); }
    const passos = janela(dias, k, 30, (x) => (x.passos > 0 ? x.passos : NaN));
    if (passos.length >= 7) { const m = media(passos); add('Passos por dia', Math.round(m).toLocaleString('pt-BR'), m >= 10000 ? -2 : m >= 7500 ? -1 : m >= 5000 ? 0 : 2, '7.500 ou mais'); }
    const vo2 = janela(dias, k, 90, (x) => x.vo2max);
    if (vo2.length && idade) {
      const v = vo2[0], esperado = 47 - 0.32 * (idade - 20), dif = v - esperado;
      add('VO₂ máx. (condicionamento)', `${v.toFixed(1).replace('.', ',')}`, dif > 5 ? -3 : dif > 0 ? -1 : dif > -5 ? 1 : 3, `${Math.round(esperado)} ou mais`);
    }
    // minutos semanais de atividade moderada e intensa
    const zonasOuEx = [];
    let z45 = 0, temZ = false;
    for (let i = 0; i < 28; i++) {
      const kk = somaDias(k, -i), x = dias[kk];
      if (!x) continue;
      const e = esforco(dias, kk, cfg);
      if (e && e.zonas) { temZ = true; zonasOuEx.push(e.zonas[1] + e.zonas[2]); z45 += e.zonas[3] + e.zonas[4]; }
      else if (x.exercicio > 0) zonasOuEx.push(x.exercicio);
    }
    if (zonasOuEx.length >= 7) { const sem = (media(zonasOuEx) * 7); add('Atividade moderada', `${Math.round(sem)} min/semana`, sem >= 150 ? -1.5 : sem >= 75 ? 0 : 1.5, '150 min/semana'); }
    if (temZ) { const sem = z45 / 4; add('Atividade intensa', `${Math.round(sem)} min/semana`, sem >= 20 ? -1 : 0.5, '20 min/semana'); }
    return f;
  }
  function idadeFluydra(dias, k, cfg = {}) {
    const idade = idadeDe(cfg, k);
    if (!idade) return { erro: 'nascimento' };
    const f = fatoresIdade(dias, k, cfg);
    if (f.length < 3) return { erro: 'dados', fatores: f, idade };
    const soma = lim(f.reduce((a, x) => a + x.anos, 0), -12, 12);
    const ant = fatoresIdade(dias, somaDias(k, -30), cfg);
    let ritmo = null;
    if (ant.length >= 3) { const sa = lim(ant.reduce((a, x) => a + x.anos, 0), -12, 12); ritmo = Math.round(lim(1 + (soma - sa) * 0.25, 0, 3) * 10) / 10; }
    return { idade, idadeFluydra: Math.round((idade + soma) * 10) / 10, diferenca: Math.round(soma * 10) / 10, ritmo, fatores: f };
  }

  // ---------- Diário: efeito de cada hábito ----------
  const HABITOS = [
    { k: 'alcool', nome: 'Bebeu álcool' }, { k: 'cafe', nome: 'Café depois das 14h' }, { k: 'tela', nome: 'Celular/TV na cama' },
    { k: 'jantar', nome: 'Jantou menos de 3h antes de dormir' }, { k: 'treino', nome: 'Treinou ou caminhou' }, { k: 'cochilo', nome: 'Cochilou de tarde' },
    { k: 'estresse', nome: 'Dia estressante' }, { k: 'leitura', nome: 'Leu antes de dormir' }, { k: 'respiracao', nome: 'Fez respiração ou meditação' },
    { k: 'trabalho', nome: 'Dia de trabalho fora' },
  ];
  function efeitosDiario(dias, diario, cfg = {}) {
    const res = [];
    for (const h of HABITOS) {
      const sim = [], nao = [], sonoS = [], sonoN = [];
      for (const [k, resp] of Object.entries(diario || {})) {
        if (!(h.k in resp)) continue;
        const r = avaliarDia(dias, k, cfg);
        if (!r.recuperacao) continue;
        (resp[h.k] ? sim : nao).push(r.recuperacao.nota);
        if (r.dia.sono) (resp[h.k] ? sonoS : sonoN).push(r.dia.sono.minutos);
      }
      if (sim.length >= 3 && nao.length >= 3) res.push({ ...h, dif: Math.round(media(sim) - media(nao)), difSono: sonoS.length && sonoN.length ? Math.round(media(sonoS) - media(sonoN)) : null, nSim: sim.length, nNao: nao.length });
      else res.push({ ...h, faltam: Math.max(0, 3 - sim.length) + Math.max(0, 3 - nao.length), nSim: sim.length, nNao: nao.length });
    }
    return res;
  }

  // ---------- Treinos e carga ----------
  function cargaTreino(dias, k, cfg = {}) {
    const esf = (i) => { const e = esforco(dias, somaDias(k, -i), cfg); return e ? e.valor : null; };
    const ult7 = [], ult28 = [];
    for (let i = 0; i < 28; i++) { const v = esf(i); if (v !== null) { ult28.push(v); if (i < 7) ult7.push(v); } }
    const aguda = ult7.length >= 3 ? media(ult7) : NaN, cronica = ult28.length >= 10 ? media(ult28) : NaN;
    const razao = Number.isFinite(aguda) && Number.isFinite(cronica) && cronica > 0 ? aguda / cronica : NaN;
    const faixa = !Number.isFinite(razao) ? null : razao < 0.8 ? 'abaixo' : razao <= 1.3 ? 'ideal' : razao <= 1.5 ? 'alta' : 'risco';
    const treinos = [], porTipo = {};
    for (let i = 0; i < 90; i++) { const x = dias[somaDias(k, -i)]; if (x && x.treinos) for (const t of x.treinos) { treinos.push(t); if (i < 28) porTipo[t.tipo] = (porTipo[t.tipo] || 0) + (t.min || 0); } }
    treinos.sort((a, b) => b.ini - a.ini);
    const semanas = [0, 1, 2, 3].map((s) => { let m = 0; for (let i = s * 7; i < s * 7 + 7; i++) { const x = dias[somaDias(k, -i)]; if (x) m += x.treinos.length ? x.treinos.reduce((a, t) => a + (t.min || 0), 0) : x.exercicio || 0; } return Math.round(m); });
    return { aguda, cronica, razao, faixa, treinos, porTipo, semanas };
  }

  // ---------- Mobilidade, corpo, rotina: último valor, média 30 dias e tendência ----------
  function resumoCampo(dias, k, f, n = 30) {
    let ultimo = null;
    const rec = [], ant = [];
    for (let i = 0; i < 120; i++) {
      const x = dias[somaDias(k, -i)];
      if (!x) continue;
      const v = f(x);
      if (!Number.isFinite(v)) continue;
      if (!ultimo) ultimo = { v, data: x.data };
      if (i < n) rec.push(v); else ant.push(v);
    }
    return { ultimo, media: rec.length ? media(rec) : NaN, anterior: ant.length >= 3 ? media(ant) : NaN, n: rec.length };
  }

  // ---------- Tendências mensais ----------
  function serieMensal(dias, k, f, meses = 12) {
    const fim = new Date(diaParaMs(k));
    const res = [];
    for (let i = meses - 1; i >= 0; i--) {
      const ini = new Date(fim.getFullYear(), fim.getMonth() - i, 1);
      const ate = new Date(fim.getFullYear(), fim.getMonth() - i + 1, 0);
      const vals = [];
      for (let t = ini.getTime(); t <= ate.getTime() && t <= fim.getTime(); t += DIA) { const x = dias[chaveDia(t + 3600000)]; if (x) { const v = f(x); if (Number.isFinite(v)) vals.push(v); } }
      res.push({ mes: `${ini.getFullYear()}-${pad(ini.getMonth() + 1)}`, v: vals.length >= 3 ? media(vals) : NaN, n: vals.length });
    }
    return res;
  }

  // ---------- Descobertas automáticas ----------
  function descobertas(dias, k, cfg = {}, diario = {}) {
    const res = [];
    const ks = []; for (let i = 1; i <= 120; i++) ks.push(somaDias(k, -i));
    const alvo = (kk) => { const r = avaliarDia(dias, kk, cfg); return { rec: r.recuperacao ? r.recuperacao.nota : NaN, hrv: r.dia.hrv, sono: r.dia.sono ? r.dia.sono.minutos : NaN }; };
    const cacheAlvo = {}; const A = (kk) => (cacheAlvo[kk] = cacheAlvo[kk] || alvo(kk));
    // fator do dia D -> efeito na noite/recuperação do dia D+1
    const fatores = [
      { nome: 'caminha mais (acima da sua mediana de passos)', f: (x) => (x.passos > 0 ? x.passos : NaN), mediana: true, contra: 'caminha menos' },
      { nome: 'treina', f: (x) => (x.treinos.length || x.exercicio >= 30 ? 1 : x.passos > 0 || x.exercicio > 0 ? 0 : NaN), bin: true, contra: 'não treina' },
      { nome: 'pega mais luz do dia', f: (x) => x.x.luz, mediana: true, contra: 'pega pouca luz' },
      { nome: 'toma mais cafeína', f: (x) => x.x.cafeina, mediana: true, contra: 'toma menos cafeína' },
      { nome: 'tem um dia de esforço alto (acima de 14)', f: (x) => { const e = esforco(dias, x.data, cfg); return e ? (e.valor > 14 ? 1 : 0) : NaN; }, bin: true, contra: 'tem um dia mais leve' },
    ];
    for (const ft of fatores) {
      const pares = [];
      for (const kk of ks) { const x = dias[kk]; if (!x) continue; const v = ft.f(x); if (!Number.isFinite(v)) continue; const prox = somaDias(kk, 1); if (!dias[prox]) continue; pares.push([v, A(prox)]); }
      if (pares.length < 16) continue;
      let corte = 0.5;
      if (ft.mediana) { const vs = pares.map((p) => p[0]).sort((a, b) => a - b); corte = vs[Math.floor(vs.length / 2)]; }
      const alto = pares.filter((p) => p[0] > corte || (ft.bin && p[0] === 1)), baixo = pares.filter((p) => (ft.bin ? p[0] === 0 : p[0] <= corte));
      if (alto.length < 6 || baixo.length < 6) continue;
      for (const [m, rot, un, minimo, rel] of [['rec', 'recuperação', ' pontos', 5, false], ['hrv', 'HRV', '%', 6, true], ['sono', 'sono', '', 20, false]]) {
        const a = alto.map((p) => p[1][m]).filter(Number.isFinite), b = baixo.map((p) => p[1][m]).filter(Number.isFinite);
        if (a.length < 6 || b.length < 6) continue;
        const ma = media(a), mb = media(b);
        const dif = rel ? ((ma - mb) / mb) * 100 : ma - mb;
        if (Math.abs(dif) < minimo) continue;
        const txt = m === 'sono' ? `${hm(Math.abs(dif))} ${dif > 0 ? 'a mais' : 'a menos'}` : `${Math.round(Math.abs(dif))}${un} ${dif > 0 ? 'a mais' : 'a menos'}`;
        res.push({ texto: `Quando você ${ft.nome}, no dia seguinte tem ${txt} de ${rot} do que quando ${ft.contra}.`, positivo: m === 'sono' || m === 'rec' || m === 'hrv' ? dif > 0 : dif < 0, forca: Math.abs(dif) / minimo, n: a.length + b.length });
      }
    }
    // horário de dormir
    const deitar = [];
    for (const kk of ks) { const x = dias[kk]; if (x && x.sono) deitar.push([minDesde18(x.sono.deitar), A(kk)]); }
    if (deitar.length >= 16) {
      const cedo = deitar.filter((p) => p[0] <= 5 * 60), tarde = deitar.filter((p) => p[0] > 5 * 60); // antes/depois das 23h
      for (const [m, rot, min] of [['sono', 'sono', 20], ['rec', 'recuperação', 5]]) {
        const a = cedo.map((p) => p[1][m]).filter(Number.isFinite), b = tarde.map((p) => p[1][m]).filter(Number.isFinite);
        if (a.length >= 6 && b.length >= 6) { const dif = media(a) - media(b); if (Math.abs(dif) >= min) res.push({ texto: `Deitando antes das 23h, você tem ${m === 'sono' ? hm(Math.abs(dif)) : Math.round(Math.abs(dif)) + ' pontos'} ${dif > 0 ? 'a mais' : 'a menos'} de ${rot} do que deitando mais tarde.`, positivo: dif > 0, forca: Math.abs(dif) / min, n: a.length + b.length }); }
      }
    }
    // hábitos do diário
    for (const e of efeitosDiario(dias, diario, cfg)) if (Number.isFinite(e.dif) && Math.abs(e.dif) >= 5) res.push({ texto: `Nos dias com “${e.nome.toLowerCase()}”, sua recuperação fica ${Math.abs(e.dif)} pontos ${e.dif > 0 ? 'maior' : 'menor'}.`, positivo: e.dif > 0, forca: Math.abs(e.dif) / 5, n: e.nSim + e.nNao });
    return res.sort((a, b) => b.forca - a.forca);
  }

  // ---------- Metas e sequências ----------
  function metas(dias, k, cfg = {}) {
    const metaSono = (cfg.metaSono || 8) * 60 * 0.95, metaPassos = cfg.metaPassos || 7500, metaEx = cfg.metaExercicio || 30;
    const [hD, mD] = (cfg.metaDeitar || '23:00').split(':').map(Number), limDeitar = ((hD * 60 + mD) - 18 * 60 + 1440) % 1440;
    const defs = [
      { k: 'sono', nome: `Dormir ${cfg.metaSono || 8}h`, f: (x) => (x.sono ? x.sono.minutos >= metaSono : null) },
      { k: 'deitar', nome: `Deitar até ${cfg.metaDeitar || '23:00'}`, f: (x) => (x.sono ? minDesde18(x.sono.deitar) <= limDeitar : null) },
      { k: 'passos', nome: `${metaPassos.toLocaleString('pt-BR')} passos`, f: (x) => (x.passos > 0 ? x.passos >= metaPassos : null), hoje: (x) => x.passos },
      { k: 'exercicio', nome: `${metaEx} min de exercício`, f: (x) => (x.exercicio > 0 || x.passos > 0 ? (x.exercicio || 0) >= metaEx : null), hoje: (x) => x.exercicio },
      { k: 'luz', nome: '30 min de luz do dia', f: (x) => (Number.isFinite(x.x.luz) ? x.x.luz >= 30 : null), opcional: true },
    ];
    return defs.map((g) => {
      const status = (kk) => { const x = dias[kk]; return x ? g.f(x) : null; };
      const sem = []; for (let i = 6; i >= 0; i--) sem.push(status(somaDias(k, -i)));
      let seq = 0, i = status(k) === null || (status(k) === false && k === chaveDia(Date.now())) ? 1 : 0;
      for (; i < 400; i++) { if (status(somaDias(k, -i)) === true) seq++; else break; }
      let melhor = 0, atual = 0;
      for (let j = 120; j >= 0; j--) { if (status(somaDias(k, -j)) === true) { atual++; melhor = Math.max(melhor, atual); } else atual = 0; }
      const temDados = sem.some((v) => v !== null);
      return { k: g.k, nome: g.nome, hoje: status(k), semana: sem, sequencia: seq, melhor, temDados, opcional: g.opcional };
    }).filter((g) => g.temDados || !g.opcional);
  }

  // ---------- Helyx: efeito de um medicamento ----------
  function efeitoPeriodo(dias, inicio, cfg = {}, n = 14) {
    const bloco = (de, ate) => {
      const hrv = [], fcr = [], sono = [], rec = [];
      for (let i = de; i <= ate; i++) {
        const kk = somaDias(inicio, i), x = dias[kk];
        if (!x) continue;
        if (Number.isFinite(x.hrv)) hrv.push(x.hrv);
        if (Number.isFinite(x.fcRepouso)) fcr.push(x.fcRepouso);
        if (x.sono) sono.push(x.sono.minutos);
        const r = avaliarDia(dias, kk, cfg); if (r.recuperacao) rec.push(r.recuperacao.nota);
      }
      return { hrv: hrv.length >= 4 ? media(hrv) : NaN, fcr: fcr.length >= 4 ? media(fcr) : NaN, sono: sono.length >= 4 ? media(sono) : NaN, rec: rec.length >= 4 ? media(rec) : NaN };
    };
    return { antes: bloco(-n, -1), depois: bloco(1, n) };
  }

  // ---------- Dados de exemplo: encontrar e remover (mesmo os já misturados) ----------
  // Os dados de exemplo são sempre os mesmos para a data em que foram gerados; testa as datas recentes.
  function separarExemplo(amostras, diasAtras = 120) {
    const chaves = new Set(amostras.map((a) => a.join('|')));
    const remover = new Set();
    const hoje0 = new Date(); hoje0.setHours(23, 59, 0, 0); // fim do dia: cobre todos os horários do dia gerado
    for (let i = 0; i <= diasAtras; i++) {
      const dt = new Date(hoje0.getTime() - i * DIA);
      const gerado = lerTexto(exemplo(45, dt)).amostras.map((a) => a.join('|'));
      let iguais = 0; for (const g of gerado) if (chaves.has(g)) iguais++;
      if (iguais >= 100) {
        for (const g of gerado) if (chaves.has(g)) remover.add(g);
        // o último dia do exemplo depende do horário em que foi gerado: testa os horários (de 10 em 10 min)
        const base = new Date(dt); base.setHours(0, 0, 0, 0);
        let melhor = null, mx = 0;
        const cap = {}; exemplo(45, dt, { capturar: cap }); // estado do sorteio no início do último dia
        for (let m = 0; m < 1440; m += 10) {
          const g2 = lerTexto(exemplo(45, new Date(base.getTime() + (m + 5) * 60000), { soHoje: true, semente: cap.semente })).amostras.map((a) => a.join('|'));
          let c = 0; for (const g of g2) if (chaves.has(g) && !remover.has(g)) c++;
          if (c > mx) { mx = c; melhor = g2; }
        }
        if (melhor) for (const g of melhor) if (chaves.has(g)) remover.add(g);
      }
    }
    return { amostras: amostras.filter((a) => !remover.has(a.join('|'))), removidas: remover.size };
  }

  const api = { separarExemplo, cargaTreino, resumoCampo, serieMensal, descobertas, metas, efeitoPeriodo, nomeTreino, EXTRAS, esforco, necessidadeSono, planoSono, monitorSaude, idadeFluydra, efeitosDiario, HABITOS, idadeDe, lerTexto, mesclar, resumirDias, linhaDeBase, avaliarDia, serie, exportarHelyx, exemplo, chaveDia, somaDias, diaParaMs, hm, horaTexto, minDesde18, estagioDe, lerData, lerNumero };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FluydraCore = api;
})(typeof window !== 'undefined' ? window : this);
