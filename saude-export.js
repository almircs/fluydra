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
  };
  const SOMA_DIA = { passos: 1, energia: 1, exercicio: 1 };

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
    const limite = agora - (opcoes.dias || 400) * DIA;
    const limiteFc = agora - (opcoes.diasFc || 14) * DIA;
    const amostras = [];
    const somas = {}; // tipo|dia|fonte -> soma
    const fcMinuto = new Set();
    let resto = '', registros = 0, usados = 0;

    function registro(tag) {
      registros++;
      const tipoHK = atr(tag, 'type');
      const tipo = TIPOS[tipoHK];
      if (!tipo) return;
      const ini = data(atr(tag, 'startDate'));
      if (!(ini >= limite)) return;
      const fim = data(atr(tag, 'endDate')) || ini;
      const bruto = atr(tag, 'value');
      if (tipo === 'sono') { amostras.push(['sono', ini, fim, (root.FluydraCore || require('./core.js')).estagioDe(String(bruto).replace('HKCategoryValueSleepAnalysis', ''))]); usados++; return; }
      let v = Number(bruto);
      if (!Number.isFinite(v)) return;
      if (tipo === 'fc') {
        if (ini < limiteFc) return;
        const min = Math.floor(ini / 60000); // no máximo 1 por minuto
        if (fcMinuto.has(min)) return;
        fcMinuto.add(min);
      }
      if (tipo === 'spo2' && v <= 1) v *= 100;
      if (SOMA_DIA[tipo]) {
        const k = `${tipo}|${chaveDia(ini)}|${atr(tag, 'sourceName') || ''}`;
        somas[k] = (somas[k] || 0) + v;
        usados++;
        return;
      }
      amostras.push([tipo, ini, fim, Math.round(v * 100) / 100]);
      usados++;
    }

    return {
      pedaco(texto) {
        const buf = resto + texto;
        let pos = 0;
        for (;;) {
          const i = buf.indexOf('<Record ', pos);
          if (i < 0) { resto = buf.length - pos > 200 ? buf.slice(buf.length - 200) : buf.slice(pos); return; }
          const f = buf.indexOf('>', i);
          if (f < 0) { resto = buf.slice(i); return; }
          registro(buf.slice(i, f));
          pos = f + 1;
        }
      },
      fim() {
        // passos, calorias e exercício: soma por fonte e usa a maior fonte do dia (iPhone e Watch contam o mesmo passo)
        const porDia = {};
        for (const [k, v] of Object.entries(somas)) {
          const [tipo, dia] = k.split('|');
          const kk = tipo + '|' + dia;
          porDia[kk] = Math.max(porDia[kk] || 0, v);
        }
        for (const [kk, v] of Object.entries(porDia)) {
          const [tipo, dia] = kk.split('|');
          const [a, m, d] = dia.split('-').map(Number);
          const ini = new Date(a, m, d).getTime();
          amostras.push([tipo, ini, ini + DIA - 1000, Math.round(v)]);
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
