/* Fluydra — importa a exportação do app Saúde do iPhone ("Exportar Todos os Dados de Saúde").
 * Aceita o .zip inteiro (lido em partes, sem carregar tudo na memória) ou o .xml já descompactado.
 * Só lê os tipos que o Fluydra usa e descarta o resto. Nada sai do aparelho.
 */
(function (root) {
  'use strict';

  const DIA = 86400000;
  // tipo do HealthKit -> tipo do Fluydra
  const TIPOS = {
    HKQuantityTypeIdentifierHeartRateVariabilitySDNN: 'hrv',
    HKQuantityTypeIdentifierRestingHeartRate: 'fcr',
    HKQuantityTypeIdentifierHeartRate: 'fc',
    HKCategoryTypeIdentifierSleepAnalysis: 'sono',
    HKQuantityTypeIdentifierRespiratoryRate: 'resp',
    HKQuantityTypeIdentifierOxygenSaturation: 'spo2',
    HKQuantityTypeIdentifierAppleSleepingWristTemperature: 'temp',
    HKQuantityTypeIdentifierVO2Max: 'vo2',
    HKQuantityTypeIdentifierStepCount: 'passos',
    HKQuantityTypeIdentifierActiveEnergyBurned: 'energia',
    HKQuantityTypeIdentifierAppleExerciseTime: 'exercicio',
    HKQuantityTypeIdentifierWalkingHeartRateAverage: 'fccam',
    HKQuantityTypeIdentifierHeartRateRecoveryOneMinute: 'fcrec',
    HKQuantityTypeIdentifierAppleWalkingSteadiness: 'estab',
    HKQuantityTypeIdentifierWalkingSpeed: 'velcam',
    HKQuantityTypeIdentifierWalkingStepLength: 'passo',
    HKQuantityTypeIdentifierWalkingAsymmetryPercentage: 'assim',
    HKQuantityTypeIdentifierWalkingDoubleSupportPercentage: 'apoio',
    HKQuantityTypeIdentifierStairAscentSpeed: 'escada',
    HKQuantityTypeIdentifierSixMinuteWalkTestDistance: 'c6min',
    HKQuantityTypeIdentifierTimeInDaylight: 'luz',
    HKQuantityTypeIdentifierAppleStandTime: 'empe',
    HKQuantityTypeIdentifierEnvironmentalAudioExposure: 'ruido',
    HKQuantityTypeIdentifierHeadphoneAudioExposure: 'fone',
    HKQuantityTypeIdentifierAppleSleepingBreathingDisturbances: 'disturb',
    HKQuantityTypeIdentifierBodyMass: 'peso',
    HKQuantityTypeIdentifierBodyMassIndex: 'imc',
    HKQuantityTypeIdentifierHeight: 'altura',
    HKQuantityTypeIdentifierBodyFatPercentage: 'gordura',
    HKQuantityTypeIdentifierBloodPressureSystolic: 'pas',
    HKQuantityTypeIdentifierBloodPressureDiastolic: 'pad',
    HKQuantityTypeIdentifierBloodGlucose: 'glicose',
    HKQuantityTypeIdentifierDietaryWater: 'agua',
    HKQuantityTypeIdentifierDietaryCaffeine: 'cafeina',
    HKCategoryTypeIdentifierMindfulSession: 'mente',
  };
  const ALERTAS = { HKCategoryTypeIdentifierHighHeartRateEvent: 'alta', HKCategoryTypeIdentifierLowHeartRateEvent: 'baixa', HKCategoryTypeIdentifierIrregularHeartRhythmEvent: 'irregular', HKCategoryTypeIdentifierSleepApneaEvent: 'apneia' };
  const SOMA_DIA = { passos: 1, energia: 1, exercicio: 1, luz: 1, empe: 1, agua: 1, cafeina: 1, mente: 1 };
  const MEDIA_DIA = { fccam: 1, fcrec: 1, estab: 1, velcam: 1, passo: 1, assim: 1, apoio: 1, escada: 1, c6min: 1, ruido: 1, fone: 1, disturb: 1, pas: 1, pad: 1, glicose: 1 };
  const ULTIMO_DIA = { peso: 1, imc: 1, gordura: 1, altura: 1 };
  const DIA_SONO = { disturb: 1 };
  // conversões de unidade para as do Fluydra
  function converter(tipo, v, un) {
    un = String(un || '');
    if ((tipo === 'estab' || tipo === 'assim' || tipo === 'apoio' || tipo === 'gordura' || tipo === 'spo2') && v <= 1) return v * 100;
    if (tipo === 'velcam') return un === 'm/s' ? v * 3.6 : un === 'mi/hr' ? v * 1.609 : v; // km/h
    if (tipo === 'passo') return un === 'm' ? v * 100 : un === 'in' ? v * 2.54 : v; // cm
    if (tipo === 'escada') return un === 'ft/s' ? v * 0.3048 : v; // m/s
    if (tipo === 'c6min') return un === 'km' ? v * 1000 : un === 'ft' ? v * 0.3048 : v; // m
    if (tipo === 'altura') return un === 'm' ? v * 100 : un === 'in' ? v * 2.54 : un === 'ft' ? v * 30.48 : v; // cm
    if (tipo === 'peso') return un === 'lb' ? v * 0.4536 : un === 'g' ? v / 1000 : v; // kg
    if (tipo === 'glicose') return /mmol/i.test(un) ? v * 18.016 : v; // mg/dL
    if (tipo === 'agua') return un === 'L' ? v * 1000 : /fl_oz/.test(un) ? v * 29.57 : v; // mL
    if (tipo === 'cafeina') return un === 'g' ? v * 1000 : v; // mg
    return v;
  }

  // "2026-12-19 03:12:00 -0300" -> ms
  function data(s) {
    const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d) ([+-])(\d\d)(\d\d)$/.exec(s);
    if (!m) return Date.parse(s);
    const utc = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    const off = (m[7] === '-' ? -1 : 1) * (Number(m[8]) * 60 + Number(m[9])) * 60000;
    return utc - off;
  }
  const atr = (tag, nome) => { const i = tag.indexOf(' ' + nome + '="'); if (i < 0) return null; const a = i + nome.length + 3; return tag.slice(a, tag.indexOf('"', a)); };
  const chaveDia = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

  /** Cria um leitor que recebe o XML em pedaços. */
  function criarLeitor(opcoes = {}) {
    const agora = Date.now();
    const limite = agora - (opcoes.dias || 800) * DIA;
    const limiteFc = agora - (opcoes.diasFc || 14) * DIA;
    const amostras = [];
    const somas = {}; // tipo|dia|fonte -> soma
    const mediasDia = {}; // tipo|dia -> soma, contagem, último
    const fcMinuto = new Set();
    let resto = '', registros = 0, usados = 0;

    function registro(tag) {
      registros++;
      const tipoHK = atr(tag, 'type');
      if (ALERTAS[tipoHK] || (tipoHK && /Hypertension/i.test(tipoHK) && /Event|Notification/i.test(tipoHK))) {
        const ini = data(atr(tag, 'startDate'));
        if (ini >= limite) { amostras.push(['alerta', ini, data(atr(tag, 'endDate')) || ini, ALERTAS[tipoHK] || 'hipertensao']); usados++; }
        return;
      }
      const tipo = TIPOS[tipoHK];
      if (!tipo) return;
      const ini = data(atr(tag, 'startDate'));
      if (!(ini >= limite)) return;
      const fim = data(atr(tag, 'endDate')) || ini;
      let bruto = atr(tag, 'value');
      if (tipo === 'mente') bruto = (fim - ini) / 60000;
      if (tipo === 'sono') { amostras.push(['sono', ini, fim, (root.FluydraCore || require('./core.js')).estagioDe(String(bruto).replace('HKCategoryValueSleepAnalysis', ''))]); usados++; return; }
      let v = Number(bruto);
      if (!Number.isFinite(v)) return;
      if (tipo === 'fc') {
        if (ini < limiteFc) return;
        const min = Math.floor(ini / 60000); // no máximo 1 por minuto
        if (fcMinuto.has(min)) return;
        fcMinuto.add(min);
      }
      v = converter(tipo, v, atr(tag, 'unit'));
      if (MEDIA_DIA[tipo] || ULTIMO_DIA[tipo]) {
        const k = `${tipo}|${chaveDia(ini + (DIA_SONO[tipo] ? 6 * 3600000 : 0))}`;
        const e = (mediasDia[k] = mediasDia[k] || { s: 0, n: 0, t: 0, u: 0 });
        e.s += v; e.n++;
        if (ini >= e.t) { e.t = ini; e.u = v; }
        usados++;
        return;
      }
      if (SOMA_DIA[tipo]) {
        const k = `${tipo}|${chaveDia(ini)}|${atr(tag, 'sourceName') || ''}`;
        somas[k] = (somas[k] || 0) + v;
        usados++;
        return;
      }
      amostras.push([tipo, ini, fim, Math.round(v * 100) / 100]);
      usados++;
    }

    function treino(bloco) {
      const ab = bloco.slice(0, bloco.indexOf('>'));
      const ini = data(atr(ab, 'startDate'));
      if (!(ini >= limite)) return;
      const fim = data(atr(ab, 'endDate')) || ini;
      let min = Number(atr(ab, 'duration'));
      const du = atr(ab, 'durationUnit');
      if (du === 's') min /= 60; else if (du === 'hr' || du === 'h') min *= 60;
      if (!Number.isFinite(min)) min = (fim - ini) / 60000;
      let kcal = Number(atr(ab, 'totalEnergyBurned')) || null, dist = Number(atr(ab, 'totalDistance')) || null, fcMed = null, fcMax = null;
      if (dist && atr(ab, 'totalDistanceUnit') === 'm') dist /= 1000;
      let p = 0;
      for (;;) {
        const i = bloco.indexOf('<WorkoutStatistics ', p);
        if (i < 0) break;
        const f = bloco.indexOf('>', i), t = bloco.slice(i, f);
        p = f;
        const ty = atr(t, 'type') || '';
        if (/ActiveEnergyBurned/.test(ty)) kcal = Number(atr(t, 'sum')) || kcal;
        else if (/HeartRate$/.test(ty)) { fcMed = Number(atr(t, 'average')) || null; fcMax = Number(atr(t, 'maximum')) || null; }
        else if (/Distance/.test(ty)) { const d = Number(atr(t, 'sum')); if (d) dist = atr(t, 'unit') === 'm' ? d / 1000 : atr(t, 'unit') === 'mi' ? d * 1.609 : d; }
      }
      const C = root.FluydraCore || require('./core.js');
      amostras.push(['treino', ini, fim, { tipo: C.nomeTreino(atr(ab, 'workoutActivityType')), min: Math.round(min), kcal: kcal ? Math.round(kcal) : null, fcMed: fcMed ? Math.round(fcMed) : null, fcMax: fcMax ? Math.round(fcMax) : null, dist: dist ? Math.round(dist * 100) / 100 : null }]);
      usados++;
    }
    function resumoAtividade(tag) {
      const dc = atr(tag, 'dateComponents');
      if (!dc) return;
      const [a, m, d] = dc.split('-').map(Number);
      const ini = new Date(a, m - 1, d).getTime();
      if (!(ini >= limite)) return;
      const n = (x) => { const v = Number(atr(tag, x)); return Number.isFinite(v) ? Math.round(v) : null; };
      amostras.push(['aneis', ini, ini + DIA - 1000, { mov: n('activeEnergyBurned'), movMeta: n('activeEnergyBurnedGoal'), ex: n('appleExerciseTime'), exMeta: n('appleExerciseTimeGoal'), pe: n('appleStandHours'), peMeta: n('appleStandHoursGoal') }]);
      usados++;
    }

    return {
      pedaco(texto) {
        const buf = resto + texto;
        let pos = 0;
        for (;;) {
          const iR = buf.indexOf('<Record ', pos), iW = buf.indexOf('<Workout ', pos), iA = buf.indexOf('<ActivitySummary ', pos);
          const cands = [iR, iW, iA].filter((x) => x >= 0);
          if (!cands.length) { resto = buf.length - pos > 200 ? buf.slice(buf.length - 200) : buf.slice(pos); return; }
          const i = Math.min(...cands);
          if (i === iW) {
            const f = buf.indexOf('</Workout>', i);
            if (f < 0) { resto = buf.slice(i); return; }
            treino(buf.slice(i, f)); registros++;
            pos = f + 10;
            continue;
          }
          const f = buf.indexOf('>', i);
          if (f < 0) { resto = buf.slice(i); return; }
          if (i === iA) { resumoAtividade(buf.slice(i, f)); registros++; } else registro(buf.slice(i, f));
          pos = f + 1;
        }
      },
      ecg(texto, nome) {
        // CSV do ECG: cabeçalho "chave,valor" (data e classificação), depois as amostras
        let ini = NaN, classe = null, fc = null;
        for (const linha of texto.split(/\r?\n/).slice(0, 20)) {
          const [ch, ...resto2] = linha.split(','); const val = resto2.join(',').replace(/^"|"$/g, '').trim();
          if (!Number.isFinite(ini) && /\d{4}-\d\d-\d\d \d\d:\d\d:\d\d [+-]\d{4}/.test(val)) ini = data(val.match(/\d{4}-\d\d-\d\d \d\d:\d\d:\d\d [+-]\d{4}/)[0]);
          if (/classif/i.test(ch)) classe = val;
          if (/(average|m[eé]dia).*(heart|card)|heart rate|frequ[eê]ncia/i.test(ch) && !fc) fc = parseFloat(val) || null;
        }
        if (!Number.isFinite(ini)) { const m = /(\d{4})-(\d\d)-(\d\d)/.exec(nome || ''); if (m) ini = new Date(+m[1], m[2] - 1, +m[3], 12).getTime(); }
        if (Number.isFinite(ini) && ini >= limite) { amostras.push(['ecg', ini, ini, { classe: classe || 'ECG', fc }]); usados++; }
      },
      fim() {
        // passos, calorias e exercício: soma por fonte e usa a maior fonte do dia (iPhone e Watch contam o mesmo passo)
        const porDia = {};
        for (const [k, v] of Object.entries(somas)) {
          const [tipo, dia] = k.split('|');
          const kk = tipo + '|' + dia;
          porDia[kk] = Math.max(porDia[kk] || 0, v);
        }
        const inicioDia = (dia) => { const [a, m, d] = dia.split('-').map(Number); return new Date(a, m, d).getTime(); };
        for (const [kk, v] of Object.entries(porDia)) {
          const [tipo, dia] = kk.split('|');
          const ini = inicioDia(dia);
          amostras.push([tipo, ini, ini + DIA - 1000, Math.round(v * 10) / 10]);
        }
        for (const [kk, e] of Object.entries(mediasDia)) {
          const [tipo, dia] = kk.split('|');
          const ini = inicioDia(dia) + (DIA_SONO[tipo] ? 0 : 12 * 3600000); // meio-dia (sono: meia-noite, que já é o dia certo)
          const v = ULTIMO_DIA[tipo] ? e.u : e.s / e.n;
          amostras.push([tipo, ini, ini, Math.round(v * 100) / 100]);
        }
        return { amostras, registros, usados };
      },
    };
  }

  // ---------- leitura de .zip em partes ----------
  const u16 = (v, o) => v.getUint16(o, true), u32 = (v, o) => v.getUint32(o, true);
  const u64 = (v, o) => u32(v, o) + u32(v, o + 4) * 4294967296;
  async function fatia(arquivo, a, b) { return new DataView(await arquivo.slice(a, b).arrayBuffer()); }

  async function entradasZip(arquivo) {
    const tam = arquivo.size;
    const ini = Math.max(0, tam - 65557);
    const fim = await fatia(arquivo, ini, tam);
    let eocd = -1;
    for (let i = fim.byteLength - 22; i >= 0; i--) if (u32(fim, i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('não parece ser um arquivo .zip');
    let total = u16(fim, eocd + 10), cdTam = u32(fim, eocd + 12), cdIni = u32(fim, eocd + 16);
    if (cdIni === 0xffffffff || total === 0xffff) { // zip64
      const loc = eocd - 20;
      if (loc >= 0 && u32(fim, loc) === 0x07064b50) {
        const rec = await fatia(arquivo, u64(fim, loc + 8), u64(fim, loc + 8) + 56);
        total = u64(rec, 32); cdTam = u64(rec, 40); cdIni = u64(rec, 48);
      }
    }
    const cd = await fatia(arquivo, cdIni, cdIni + cdTam);
    const lista = [];
    const dec = new TextDecoder();
    for (let p = 0, n = 0; n < total && p < cd.byteLength; n++) {
      if (u32(cd, p) !== 0x02014b50) break;
      const metodo = u16(cd, p + 10);
      let comp = u32(cd, p + 20), descomp = u32(cd, p + 24);
      const nLen = u16(cd, p + 28), xLen = u16(cd, p + 30), cLen = u16(cd, p + 32);
      let local = u32(cd, p + 42);
      const nome = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nLen));
      // campo extra zip64
      let x = p + 46 + nLen; const xFim = x + xLen;
      while (x + 4 <= xFim) {
        const id = u16(cd, x), len = u16(cd, x + 2);
        if (id === 1) { let q = x + 4; if (descomp === 0xffffffff) { descomp = u64(cd, q); q += 8; } if (comp === 0xffffffff) { comp = u64(cd, q); q += 8; } if (local === 0xffffffff) { local = u64(cd, q); } }
        x += 4 + len;
      }
      lista.push({ nome, metodo, comp, descomp, local });
      p = xFim + cLen;
    }
    return lista;
  }

  async function lerFluxo(fluxo, total, leitor, progresso) {
    const r = fluxo.pipeThrough(new TextDecoderStream()).getReader();
    let lidos = 0, ultimo = 0;
    for (;;) {
      const { value, done } = await r.read();
      if (done) break;
      leitor.pedaco(value);
      lidos += value.length;
      if (progresso && Date.now() - ultimo > 250) { ultimo = Date.now(); progresso(Math.min(0.99, lidos / total)); await new Promise((ok) => setTimeout(ok, 0)); }
    }
  }

  /** Importa um arquivo (zip ou xml). Retorna { amostras, registros, usados }. */
  async function importarArquivo(arquivo, progresso, opcoes) {
    const leitor = criarLeitor(opcoes);
    const nome = (arquivo.name || '').toLowerCase();
    if (nome.endsWith('.xml')) {
      await lerFluxo(arquivo.stream(), arquivo.size, leitor, progresso);
      return leitor.fim();
    }
    if (typeof DecompressionStream === 'undefined') throw new Error('este navegador não descompacta arquivos .zip. Atualize o navegador ou descompacte o arquivo e escolha o .xml');
    const ents = await entradasZip(arquivo);
    const xmls = ents.filter((e) => /\.xml$/i.test(e.nome) && !/cda/i.test(e.nome) && !/\/workout-routes\//i.test(e.nome) && !/__MACOSX/.test(e.nome));
    if (!xmls.length) throw new Error('não encontrei o arquivo de dados dentro do .zip. É a exportação do app Saúde?');
    const e = xmls.sort((a, b) => b.descomp - a.descomp)[0];
    const ecgs = ents.filter((x) => /\.csv$/i.test(x.nome) && /(electro|eletro|ecg)/i.test(x.nome) && x.metodo === 8 && x.comp < 5e6);
    for (const x of ecgs.slice(-200)) {
      try {
        const lh2 = await fatia(arquivo, x.local, x.local + 30);
        const ini2 = x.local + 30 + u16(lh2, 26) + u16(lh2, 28);
        const r = arquivo.slice(ini2, ini2 + Math.min(x.comp, 65536)).stream().pipeThrough(new DecompressionStream('deflate-raw')).pipeThrough(new TextDecoderStream()).getReader();
        let txt = '';
        try { while (txt.length < 4000) { const { value, done } = await r.read(); if (done) break; txt += value; } } catch (_) { /* pedaço cortado: o cabeçalho já veio */ }
        r.cancel().catch(() => {});
        leitor.ecg(txt, x.nome);
      } catch (_) { /* ignora um ECG ilegível */ }
    }
    const lh = await fatia(arquivo, e.local, e.local + 30);
    if (u32(lh, 0) !== 0x04034b50) throw new Error('arquivo .zip danificado');
    const dados = e.local + 30 + u16(lh, 26) + u16(lh, 28);
    let fluxo = arquivo.slice(dados, dados + e.comp).stream();
    if (e.metodo === 8) fluxo = fluxo.pipeThrough(new DecompressionStream('deflate-raw'));
    else if (e.metodo !== 0) throw new Error('compactação do .zip não suportada');
    await lerFluxo(fluxo, e.descomp || e.comp * 10, leitor, progresso);
    return leitor.fim();
  }

  const api = { criarLeitor, importarArquivo, data };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FluydraSaude = api;
})(typeof window !== 'undefined' ? window : globalThis);
