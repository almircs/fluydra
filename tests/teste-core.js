// Testes simples dos cálculos do Fluydra: node tests/teste-core.js
const assert = require('assert');
const C = require('../core.js');
let ok = 0;
const t = (nome, fn) => { fn(); ok++; console.log('✓', nome); };

t('lê formatos de data e número do iPhone em português', () => {
  const { amostras, ignoradas } = C.lerTexto([
    'HRV|20 de dez. de 2026 03:12|20 de dez. de 2026 03:12|45,3 ms',
    'SONO|19/12/2026 23:10|20/12/2026 01:00|Núcleo',
    'FCR|2026-12-20T09:00:00-03:00|2026-12-20T09:00:00-03:00|58 bpm',
    'linha qualquer',
  ].join('\n'));
  assert.strictEqual(amostras.length, 3);
  assert.strictEqual(ignoradas, 1);
  assert.strictEqual(amostras[0][3], 45.3);
  assert.strictEqual(amostras[1][3], 'essencial');
});

t('estágios em português e inglês', () => {
  assert.strictEqual(C.estagioDe('Profundo'), 'profundo');
  assert.strictEqual(C.estagioDe('Deep'), 'profundo');
  assert.strictEqual(C.estagioDe('REM'), 'rem');
  assert.strictEqual(C.estagioDe('Essencial'), 'essencial');
  assert.strictEqual(C.estagioDe('Acordado'), 'acordado');
  assert.strictEqual(C.estagioDe('Na Cama'), 'nacama');
});

t('não duplica ao importar duas vezes', () => {
  const { amostras } = C.lerTexto(C.exemplo(10));
  const a = C.mesclar([], amostras);
  const b = C.mesclar(a, amostras);
  assert.strictEqual(a.length, b.length);
});

t('sono sobreposto (iPhone + Watch) não conta em dobro', () => {
  const txt = [
    'SONO|2026-12-19T23:00:00-03:00|2026-12-20T07:00:00-03:00|Dormindo',
    'SONO|2026-12-19T23:30:00-03:00|2026-12-20T06:30:00-03:00|Dormindo',
  ].join('\n');
  const d = C.resumirDias(C.lerTexto(txt).amostras);
  const k = Object.keys(d)[0];
  assert.strictEqual(d[k].sono.minutos, 480);
});

t('acordado no meio da noite é descontado', () => {
  const txt = [
    'SONO|2026-12-19T23:00:00-03:00|2026-12-20T03:00:00-03:00|Essencial',
    'SONO|2026-12-20T03:00:00-03:00|2026-12-20T03:30:00-03:00|Acordado',
    'SONO|2026-12-20T03:30:00-03:00|2026-12-20T07:00:00-03:00|REM',
  ].join('\n');
  const d = Object.values(C.resumirDias(C.lerTexto(txt).amostras))[0];
  assert.strictEqual(d.sono.minutos, 450);
  assert.strictEqual(d.sono.acordado, 30);
});

t('notas entre 0 e 100 e dias ruins com recuperação menor', () => {
  const dias = C.resumirDias(C.mesclar([], C.lerTexto(C.exemplo(45)).amostras));
  const ks = Object.keys(dias).sort();
  const notas = ks.slice(10).map((k) => C.avaliarDia(dias, k, { metaSono: 8 }));
  for (const r of notas) for (const x of [r.sono, r.recuperacao, r.estresse]) if (x) assert.ok(x.nota >= 0 && x.nota <= 100);
  // nos dados de exemplo, ontem e anteontem são dias de cansaço
  const ruim = C.avaliarDia(dias, ks[ks.length - 2], { metaSono: 8 });
  const media = notas.reduce((a, r) => a + (r.recuperacao?.nota || 0), 0) / notas.length;
  assert.ok(ruim.recuperacao.nota < media, 'dia cansado deve ter recuperação abaixo da média');
  assert.ok(ruim.estresse.nota > 50);
});

t('primeiros dias ficam em calibração', () => {
  const dias = C.resumirDias(C.lerTexto(C.exemplo(45)).amostras);
  const ks = Object.keys(dias).sort();
  assert.ok(C.avaliarDia(dias, ks[1], {}).calibrando);
});

t('exportação para o Helyx', () => {
  const dias = C.resumirDias(C.lerTexto(C.exemplo(20)).amostras);
  const ex = C.exportarHelyx(dias, { metaSono: 8 });
  assert.strictEqual(ex.formato, 'fluydra-helyx-v1');
  assert.strictEqual(ex.dias.length, Object.keys(dias).length);
});

t('esforço 0–21, plano de sono, monitor e idade', () => {
  const dias = C.resumirDias(C.mesclar([], C.lerTexto(C.exemplo(45)).amostras));
  const ks = Object.keys(dias).sort();
  const cfg = { metaSono: 8, nascimento: '1970-06-15' };
  const e = C.esforco(dias, ks[ks.length - 3], cfg);
  assert.ok(e && e.valor >= 0 && e.valor <= 21, 'esforço');
  const p = C.planoSono(dias, ks[ks.length - 1], cfg);
  assert.strictEqual(p.opcoes.length, 3);
  const m = C.monitorSaude(dias, ks[ks.length - 2]);
  assert.ok(m.length >= 5);
  assert.ok(m.some((v) => v.status === 'fora'), 'temperatura alterada no exemplo deve aparecer fora da faixa');
  const iv = C.idadeFluydra(dias, ks[ks.length - 1], cfg);
  assert.ok(iv.idadeFluydra > 30 && iv.idadeFluydra < 80, 'idade fluydra');
  assert.ok(iv.fatores.length >= 5);
});

t('diário mostra efeito do hábito', () => {
  const dias = C.resumirDias(C.lerTexto(C.exemplo(45)).amostras);
  const ks = Object.keys(dias).sort().slice(8);
  const diario = {}; ks.forEach((k, i) => (diario[k] = { alcool: i % 3 === 0 }));
  const ef = C.efeitosDiario(dias, diario, {}).find((x) => x.k === 'alcool');
  assert.ok(Number.isFinite(ef.dif));
});

t('lê a exportação do app Saúde (XML) sem contar passos em dobro', () => {
  globalThis.FluydraCore = C;
  const S = require('../saude-export.js');
  const ontem = new Date(Date.now() - 86400000);
  const p = (n) => String(n).padStart(2, '0');
  const d = (h, m = 0) => `${ontem.getFullYear()}-${p(ontem.getMonth() + 1)}-${p(ontem.getDate())} ${p(h)}:${p(m)}:00 -0300`;
  const L = S.criarLeitor();
  const rec = (t, a, b, v, src = 'Watch') => `<Record type="${t}" sourceName="${src}" unit="x" startDate="${a}" endDate="${b}" value="${v}">\n</Record>\n`;
  const xml = rec('HKQuantityTypeIdentifierStepCount', d(10), d(11), 500, 'Watch') + rec('HKQuantityTypeIdentifierStepCount', d(10), d(11), 480, 'iPhone') +
    rec('HKQuantityTypeIdentifierHeartRateVariabilitySDNN', d(3), d(3), 41.5) + rec('HKCategoryTypeIdentifierSleepAnalysis', d(1), d(5), 'HKCategoryValueSleepAnalysisAsleepDeep') +
    rec('HKQuantityTypeIdentifierBodyMass', d(8), d(8), 80);
  L.pedaco(xml.slice(0, 137)); L.pedaco(xml.slice(137)); // chega em pedaços
  const r = L.fim();
  const tipos = r.amostras.map((a) => a[0]).sort();
  assert.deepStrictEqual(tipos, ['hrv', 'passos', 'peso', 'sono']);
  assert.strictEqual(r.amostras.find((a) => a[0] === 'passos')[3], 500);
  assert.strictEqual(r.amostras.find((a) => a[0] === 'sono')[3], 'profundo');
});

t('exportação: treinos, anéis, alertas, mobilidade e pressão', () => {
  const S = require('../saude-export.js');
  const ontem = new Date(Date.now() - 86400000);
  const p = (n) => String(n).padStart(2, '0');
  const dd = `${ontem.getFullYear()}-${p(ontem.getMonth() + 1)}-${p(ontem.getDate())}`;
  const d = (h, m = 0) => `${dd} ${p(h)}:${p(m)}:00 -0300`;
  const L = S.criarLeitor();
  const xml = `<Workout workoutActivityType="HKWorkoutActivityTypeWalking" duration="42.5" durationUnit="min" sourceName="Watch" startDate="${d(18)}" endDate="${d(18, 43)}">
  <MetadataEntry key="HKIndoorWorkout" value="0"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="${d(18)}" endDate="${d(18, 43)}" sum="210.4" unit="kcal"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" startDate="${d(18)}" endDate="${d(18, 43)}" average="118.2" minimum="90" maximum="141" unit="count/min"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" startDate="${d(18)}" endDate="${d(18, 43)}" sum="3.52" unit="km"/>
 </Workout>
 <ActivitySummary dateComponents="${dd}" activeEnergyBurned="512.3" activeEnergyBurnedGoal="600" activeEnergyBurnedUnit="kcal" appleMoveTime="0" appleMoveTimeGoal="0" appleExerciseTime="44" appleExerciseTimeGoal="30" appleStandHours="11" appleStandHoursGoal="12"/>
 <Record type="HKCategoryTypeIdentifierHighHeartRateEvent" sourceName="Watch" startDate="${d(15)}" endDate="${d(15, 10)}" value="HKCategoryValueNotApplicable"/>
 <Record type="HKQuantityTypeIdentifierWalkingSpeed" sourceName="iPhone" unit="km/hr" startDate="${d(10)}" endDate="${d(10, 1)}" value="4.2"/>
 <Record type="HKQuantityTypeIdentifierWalkingSpeed" sourceName="iPhone" unit="km/hr" startDate="${d(11)}" endDate="${d(11, 1)}" value="4.8"/>
 <Record type="HKQuantityTypeIdentifierAppleWalkingSteadiness" sourceName="iPhone" unit="%" startDate="${d(9)}" endDate="${d(9)}" value="0.87"/>
 <Correlation type="HKCorrelationTypeIdentifierBloodPressure" startDate="${d(8)}" endDate="${d(8)}">
  <Record type="HKQuantityTypeIdentifierBloodPressureSystolic" unit="mmHg" startDate="${d(8)}" endDate="${d(8)}" value="128"/>
  <Record type="HKQuantityTypeIdentifierBloodPressureDiastolic" unit="mmHg" startDate="${d(8)}" endDate="${d(8)}" value="82"/>
 </Correlation>`;
  // em pedaços pequenos, cortando no meio do treino
  for (let i = 0; i < xml.length; i += 97) L.pedaco(xml.slice(i, i + 97));
  const r = L.fim();
  const dias = C.resumirDias(C.mesclar([], r.amostras));
  const x = Object.values(dias).find((z) => z.treinos.length);
  assert.ok(x, 'treino lido');
  assert.deepStrictEqual([x.treinos[0].tipo, x.treinos[0].min, x.treinos[0].kcal, x.treinos[0].fcMed, x.treinos[0].dist], ['Caminhada', 43, 210, 118, 3.52]);
  assert.strictEqual(x.aneis.ex, 44);
  assert.strictEqual(x.alertas[0].tipo, 'alta');
  assert.strictEqual(Math.round(x.x.velcam * 10) / 10, 4.5);
  assert.strictEqual(x.x.estab, 87);
  assert.deepStrictEqual([x.x.pas, x.x.pad], [128, 82]);
});

t('metas, carga de treino e tendência mensal', () => {
  const dias = C.resumirDias(C.mesclar([], C.lerTexto(C.exemplo(45)).amostras));
  const k = Object.keys(dias).sort().pop();
  const c = C.cargaTreino(dias, k, { metaSono: 8 });
  assert.ok(c.treinos.length > 5 && Number.isFinite(c.razao));
  const m = C.metas(dias, k, { metaSono: 8 });
  assert.ok(m.length >= 4 && m.every((g) => g.semana.length === 7));
  const s = C.serieMensal(dias, k, (x) => x.hrv, 2);
  assert.strictEqual(s.length, 2);
});

t('remove dados de exemplo misturados com dados reais', () => {
  const reais = C.lerTexto('FCR|2026-12-01T09:07:41-03:00|2026-12-01T09:07:41-03:00|61\nHRV|2026-12-01T03:12:09-03:00|2026-12-01T03:12:09-03:00|38.4').amostras;
  const ex = C.lerTexto(C.exemplo(45, new Date(Date.now() - 3 * 86400000))).amostras;
  const tudo = C.mesclar(reais, ex, 3000);
  const r = C.separarExemplo(tudo);
  assert.strictEqual(r.amostras.length, 2);
  assert.ok(r.removidas > 100);
});

console.log(`\n${ok} testes passaram`);
