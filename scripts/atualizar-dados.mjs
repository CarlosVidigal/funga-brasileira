#!/usr/bin/env node
/* Funga Brasil · coleta semanal. Grava data/uf/<UF>.json (um arquivo por UF, em colunas), data/resumo.json e data/taxa.json.
   Regras herdadas do Funga Capixaba: fonte que falha (ou volta com menos de metade) mantém os dados antigos; só sobe a versão se algo mudou. */
import fs from 'node:fs/promises'; import path from 'node:path';
import { num, dentro, ufDeEm, poligonosDe, montarNome, corrigirCoord, chaveDup, ehDNA, mapaOrdens, aplicarOutline } from './nucleo.mjs';
const DIR = path.resolve('data'), UFDIR = path.join(DIR, 'uf');
// sigla, nome, código IBGE. A ordem alfabética dos nomes dá o índice do GADM no GBIF (ES = BRA.8_1)
const UFL = [['AC','Acre',12],['AL','Alagoas',27],['AP','Amapá',16],['AM','Amazonas',13],['BA','Bahia',29],['CE','Ceará',23],['DF','Distrito Federal',53],['ES','Espírito Santo',32],['GO','Goiás',52],['MA','Maranhão',21],['MT','Mato Grosso',51],['MS','Mato Grosso do Sul',50],['MG','Minas Gerais',31],['PA','Pará',15],['PB','Paraíba',25],['PR','Paraná',41],['PE','Pernambuco',26],['PI','Piauí',22],['RJ','Rio de Janeiro',33],['RN','Rio Grande do Norte',24],['RS','Rio Grande do Sul',43],['RO','Rondônia',11],['RR','Roraima',14],['SC','Santa Catarina',42],['SP','São Paulo',35],['SE','Sergipe',28],['TO','Tocantins',17]];
const COLS = ['id','src','sci','rank','lat','lng','date','mun','rec','inst','uri','cat','alerta','dna'];
const INAT_DS = '50c9509d-22c7-4a22-a47d-8c48425ef4a7', MIN_RATIO = 0.5, LIM_GBIF = 95000, LIM_MS = 22 * 60 * 1000, SRCS = ['inat', 'gbif', 'splink'];
const comTempo = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('tempo esgotado (22 min)')), ms))]);
const pool = async (itens, n, fn) => { const fila = [...itens]; await Promise.all(Array.from({ length: n }, async () => { while (fila.length) await fn(fila.shift()); })); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJSON(url, n = 4) {
  let e; for (let t = 0; t < n; t++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(60000), headers: { Accept: 'application/json', 'User-Agent': 'funga-brasil-atualizador' } });
      if (r.ok) return await r.json(); e = new Error('HTTP ' + r.status + ' em ' + new URL(url).hostname); if (r.status >= 400 && r.status < 500 && r.status !== 429) break;
    } catch (x) { e = x; } await sleep(2000 * (t + 1)); } throw e;
}
const row = (id, src, sci, rank, lat, lng, date, mun, rec, inst, uri, cat = '', base = '') => [id, src, sci || '', rank || '', lat, lng, String(date || '').slice(0, 10), mun || '', rec || '', inst || '', uri || '', cat || '', '', ehDNA(sci, base) ? 1 : 0];
const ufPerto = (lat, lng, tol) => { if (lat == null || lng == null) return null; let u = ufDe(lat, lng); if (u || !tol) return u; for (const [a, b] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) for (const k of [0.2, 0.5, 1]) if ((u = ufDe(lat + a * tol * k, lng + b * tol * k))) return u; return null; };

/* ---- limites das UFs (IBGE): atribui a UF por ponto-em-polígono quando a fonte não informa ---- */
let POLI = null;
// Contornos das UFs: arquivo local data/ufs.json (não depende de servidor externo); o IBGE fica de reserva.
async function limites() {
  try { POLI = poligonosDe(JSON.parse(await fs.readFile(path.join(DIR, 'ufs.json'), 'utf8'))); console.log('Contornos das UFs: data/ufs.json'); }
  catch (e) { console.log('::warning::data/ufs.json indisponível (' + e.message + '); tentando o IBGE'); await limitesIBGE(); }
}
async function limitesIBGE() {
  const j = await getJSON('https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo+json&intrarregiao=UF&qualidade=minima');
  POLI = j.features.map(f => { const uf = UFL.find(u => u[2] == f.properties.codarea)?.[0]; const ps = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const xs = ps.flat(2).filter((_, i) => i % 2 === 0), ys = ps.flat(2).filter((_, i) => i % 2 === 1); // bbox só para o centro
    const flat = ps.flatMap(p => p[0]); return { uf, ps, c: [(Math.min(...flat.map(p => p[1])) + Math.max(...flat.map(p => p[1]))) / 2, (Math.min(...flat.map(p => p[0])) + Math.max(...flat.map(p => p[0]))) / 2] }; });
}
const ufDe = (lat, lng) => ufDeEm(POLI, lat, lng);

/* ---- fontes ---- */
async function coletarInat() { // todo o Brasil de uma vez (taxon 47170 = Fungi, place 6878 = Brasil); a UF vem do ponto
  const out = []; let depois = 0;
  for (;;) {
    const j = await getJSON(`https://api.inaturalist.org/v1/observations?taxon_id=47170&place_id=6878&per_page=200&order=asc&order_by=id&id_above=${depois}&locale=pt-BR`);
    if (!j.results?.length) break;
    for (const o of j.results) { const c = o.geojson?.coordinates, lat = c ? +c[1] : null, lng = c ? +c[0] : null;
      out.push({ uf: ufDe(lat, lng), r: row('i' + o.id, 'inat', o.taxon?.name, o.taxon?.rank, lat, lng, o.observed_on, o.place_guess, o.user?.login, '', o.uri) }); }
    depois = j.results.at(-1).id; await sleep(1000);
  }
  return out;
}
const slimGbif = (o, uf) => ({ uf, r: row('g' + o.key, 'gbif', o.species || o.genus || o.family || o.scientificName, (o.taxonRank || '').toLowerCase(), o.decimalLatitude ?? null, o.decimalLongitude ?? null, o.eventDate, o.municipality || o.county, o.recordedBy, (o.institutionCode || '').toUpperCase(), 'https://www.gbif.org/occurrence/' + o.key, o.catalogNumber, o.basisOfRecord) });
async function gbifPag(q, uf, out) { for (let off = 0; ; off += 300) {
  const j = await getJSON(`https://api.gbif.org/v1/occurrence/search?${q}&limit=300&offset=${off}`);
  for (const o of j.results || []) if (o.datasetKey !== INAT_DS) out.push(slimGbif(o, uf)); // iNaturalist já vem direto da fonte
  if (j.endOfRecords || !j.results?.length) break; await sleep(150); } }
async function gbifFaixa(base, uf, a, b, out) { // a API recusa offset > 100 mil: divide por anos
  const q = `${base}&year=${a},${b}`, n = (await getJSON(`https://api.gbif.org/v1/occurrence/search?${q}&limit=0`)).count;
  if (n > LIM_GBIF && a < b) { const m = Math.floor((a + b) / 2); await gbifFaixa(base, uf, a, m, out); await gbifFaixa(base, uf, m + 1, b, out); } else if (n) await gbifPag(q, uf, out);
}
async function coletarGbif(uf, i) {
  const base = `taxonKey=5&country=BR&gadmGid=BRA.${i + 1}_1`, out = [];
  const n = (await getJSON(`https://api.gbif.org/v1/occurrence/search?${base}&limit=0`)).count;
  if (n <= LIM_GBIF) await gbifPag(base, uf, out); else { await gbifFaixa(base, uf, 1700, 2100, out); console.log(`gbif ${uf}: ${n} informados; ${out.length} lidos por faixa de ano (sem data não entram)`); }
  return out;
}
async function coletarSplink(uf, nome) {
  const chave = process.env.SPLINK_API_KEY; if (!chave) return null;
  const est = encodeURIComponent(`${uf},${nome}`), out = new Map(); let total = null;
  for (let off = 0; ; off += 1000) {
    const j = await getJSON(`https://specieslink.net/ws/1.0/search?kingdom=Fungi&stateProvince=${est}&offset=${off}&limit=1000&apikey=${encodeURIComponent(chave)}`);
    if (j.error || j.detail) throw new Error('speciesLink: ' + (j.error || j.detail)); total ??= j.numberMatched ?? null;
    const fs_ = j.features || [];
    if (off === 0 && fs_[0]) console.log(`splink ${uf}: campos`, Object.keys(fs_[0].properties || {}).join(','));
    for (const f of fs_) { const p = {}; for (const [k, v] of Object.entries(f.properties || {})) p[k.toLowerCase()] = v; // a API usa minúsculas
      const c = f.geometry?.coordinates, cat = p.catalognumber, inst = String(p.institutioncode || '').toUpperCase(), { nome: nm, rank } = montarNome(p.genus, p.species || p.specificepithet);
      const id = 'sl' + (cat ? [p.institutioncode, p.collectioncode, cat].filter(Boolean).join(':') : p.barcode || off + out.size);
      const d = p.yearcollected ? [p.yearcollected, p.monthcollected, p.daycollected].filter(Boolean).map(x => String(x).padStart(2, '0')).join('-').replace(/^(\d{2})(\d{2})/, '$1$2') : '';
      out.set(id, { uf, r: row(id, 'splink', nm || p.family, rank || (p.genus ? 'genus' : 'family'), num(p.decimallatitude) ?? (c ? +c[1] : null), num(p.decimallongitude) ?? (c ? +c[0] : null), d, p.county, p.collector || p.recordedby, inst,
        p.collectionid && cat ? `https://specieslink.net/search/records/collectioncode/${String(p.collectionid).match(/(\d+)\/?$/)?.[1]}/catalognumber/${encodeURIComponent(cat)}` : 'https://specieslink.net/search/', cat) }); }
    if (fs_.length < 1000 || (total && off + 1000 >= total)) break; await sleep(500);
  }
  return [...out.values()];
}

/* ---- base atual, mescla e saída ---- */
async function lerUF(uf) { try { return JSON.parse(await fs.readFile(path.join(UFDIR, uf + '.json'), 'utf8')); } catch { return null; } }
const lerJ = async (f, pad) => JSON.parse(await fs.readFile(path.join(DIR, f), 'utf8').catch(() => 'null')) ?? pad;
async function classificar(nomes, tax, mapa, corr) { // GBIF dá família/ordem; o Outline manda em ordem → classe → filo
  const novos = nomes.filter(n => !tax[n]).slice(0, 20000);
  await pool(novos, 8, async n => { try { const j = await getJSON(`https://api.gbif.org/v1/species/match?name=${encodeURIComponent(n)}&kingdom=Fungi`, 2);
    tax[n] = aplicarOutline({ aceito: j.synonym ? (j.species || n) : n, familia: j.family || '', ordem: j.order || '', classe: j.class || '', filo: j.phylum || '' }, mapa, corr); } catch {} });
}
async function main() {
  await fs.mkdir(UFDIR, { recursive: true }); await limites();
  const correcoes = await lerJ('coordenadas-correcoes.json', {}), corrTax = await lerJ('taxonomia-correcoes.json', {}), outline = await lerJ('outline-fungi.json', null), mapa = mapaOrdens(outline);
  const falhas = {}, ok = { inat: false, gbif: {}, splink: {} }, novos = [], t0 = {};
  const tent = async (nome, fn) => { const t = Date.now(); try { return await fn(); } catch (e) { falhas[nome] = String(e.message || e); console.log(`::warning::${nome}: ${falhas[nome]}`); } finally { t0[nome.split(' ')[0]] = (t0[nome.split(' ')[0]] || 0) + Math.round((Date.now() - t) / 1000); } };
  const inat = await tent('inat', () => comTempo(coletarInat(), LIM_MS)); if (inat) { ok.inat = true; novos.push(...inat); }
  await pool(UFL.map(([uf, nome, , ]) => [uf, nome]).map(([uf, nome], i) => [uf, nome, i]), 4, async ([uf, nome, i]) => { // 4 UFs ao mesmo tempo, cada fonte com limite de 22 min
    const g = await tent('gbif ' + uf, () => comTempo(coletarGbif(uf, i), LIM_MS)); if (g) { ok.gbif[uf] = true; novos.push(...g); }
    const s = await tent('splink ' + uf, () => comTempo(coletarSplink(uf, nome), LIM_MS)); if (s) { ok.splink[uf] = true; novos.push(...s); }
    console.log(`${uf}: ok`); });
  const funil = {}, F = s => funil[s] ??= { lidos: 0, fora: 0, dup: 0, dna: 0, corrigidas: 0, final: 0 }, desc = ['id,fonte,lat,lng,motivo'], trat = [];
  for (const { uf, r } of novos) { const f = F(r[1]); f.lidos++; const c = correcoes[r[0]]; let lat = r[4], lng = r[5], al = '';
    if (c) { lat = c.lat ?? null; lng = c.lng ?? null; al = `correção manual: ${c.motivo || ''} (original ${r[4]}, ${r[5]})`; f.corrigidas++; }
    else { const k = corrigirCoord(lat, lng, (a, b) => ufDe(a, b)); ({ lat, lng } = k); al = k.alerta; if (k.corrigida) f.corrigidas++; }
    const u = ufPerto(lat, lng, r[1] === 'inat' ? 0.25 : 0.05); // tolerância na costa e para coordenadas obscurecidas do iNaturalist
    if (lat != null && !u) { f.fora++; desc.push([r[0], r[1], lat, lng, 'fora do contorno do Brasil'].join(',')); continue; }
    if (u && uf && u !== uf) al += (al ? '; ' : '') + 'UF declarada: ' + uf;
    r[4] = lat; r[5] = lng; r[12] = al; trat.push({ uf: u || uf || 'BR', r }); }
  const ant = {}; for (const u of [...UFL.map(x => x[0]), 'BR']) { const a = await lerUF(u); if (a) ant[u] = a.rows; }
  const quedas = new Set(), manter = [];
  for (const src of SRCS) { const okU = u => src === 'inat' ? ok.inat : ok[src][u];
    const antes = Object.entries(ant).flatMap(([u, rs]) => okU(u) ? rs.filter(r => r[1] === src) : []).length, agora = trat.filter(t => t.r[1] === src).length;
    if (antes >= 20 && agora < antes * MIN_RATIO) { quedas.add(src); falhas[src] = `voltou com ${agora} contra ${antes}; mantidos os anteriores`; }
    for (const [u, rs] of Object.entries(ant)) if (quedas.has(src) || !okU(u)) manter.push(...rs.filter(r => r[1] === src).map(r => ({ uf: u, r }))); }
  const vistos = new Set(), chaves = new Set(), porUF = {};
  const base = [...trat.filter(t => !quedas.has(t.r[1])), ...manter].sort((a, b) => SRCS.indexOf(a.r[1]) - SRCS.indexOf(b.r[1]) || (a.r[0] < b.r[0] ? -1 : 1));
  for (const { uf, r } of base) { const f = F(r[1]), k = chaveDup(r[9], r[11]); // duplicados: id repetido ou mesmo instituição:catálogo
    if (vistos.has(r[0]) || (k && chaves.has(k))) { f.dup++; continue; } vistos.add(r[0]); if (k) chaves.add(k); f.final++; if (r[13]) f.dna++; (porUF[uf] ??= []).push(r); }
  const tax = await lerJ('taxonomia.json', {}), especies = [...new Set(base.filter(t => t.r[3] === 'species').map(t => t.r[2]))];
  await tent('taxonomia', () => classificar(especies, tax, mapa, corrTax));
  const resumo = { funga: 2, ufs: {}, funil, tempos: t0 }, taxa = new Map(); let mudou = false, total = 0;
  const velho = await lerJ('resumo.json', {}), nomeUF = Object.fromEntries(UFL.map(u => [u[0], u[0]]));
  for (const uf of Object.keys(porUF)) { const rows = porUF[uf].sort((a, b) => a[0] < b[0] ? -1 : 1), cont = {}, esp = new Set();
    for (const r of rows) { cont[r[1]] = (cont[r[1]] || 0) + 1; if (r[3] === 'species' && r[2]) { esp.add(r[2]); const t = taxa.get(r[2]) || [r[2], 0, new Set(), 0]; t[1]++; if (r[13]) t[3]++; t[2].add(uf); taxa.set(r[2], t); } }
    if (JSON.stringify(ant[uf] || []) !== JSON.stringify(rows)) { mudou = true; await fs.writeFile(path.join(UFDIR, uf + '.json'), JSON.stringify({ funga: 2, uf, cols: COLS, rows })); }
    total += rows.length; resumo.ufs[uf] = { n: rows.length, sp: esp.size, src: cont, c: POLI.find(f => f.uf === uf)?.c }; }
  if (!Object.keys(resumo.ufs).length) throw new Error('Nenhuma fonte retornou dados.');
  const fam = {}; for (const t of Object.values(tax)) if (t.familia && t.ordem) (fam[t.familia] ??= new Set()).add(t.ordem);
  await fs.writeFile(path.join(DIR, 'taxonomia.json'), JSON.stringify(tax));
  await fs.writeFile(path.join(DIR, 'auditoria-taxonomia.json'), JSON.stringify({ familiasEmMaisDeUmaOrdem: Object.fromEntries(Object.entries(fam).filter(([, o]) => o.size > 1).map(([f, o]) => [f, [...o]])), semClassificacao: especies.filter(n => !tax[n]?.familia).length }, null, 1));
  await fs.writeFile(path.join(DIR, 'registros-descartados.csv'), desc.join('\n'));
  const agora = new Date().toISOString(), version = (velho.version || 0) + (mudou || !velho.version ? 1 : 0);
  Object.assign(resumo, { version, lastUpdated: mudou ? agora : velho.lastUpdated || agora, lastChecked: agora, total, failures: falhas });
  await fs.writeFile(path.join(DIR, 'resumo.json'), JSON.stringify(resumo));
  await fs.writeFile(path.join(DIR, 'taxa.json'), JSON.stringify({ funga: 2, cols: ['sci', 'n', 'ufs', 'aceito', 'familia', 'ordem', 'classe', 'filo', 'nDna'], rows: [...taxa.values()].map(t => { const c = tax[t[0]] || {}; return [t[0], t[1], [...t[2]].sort(), c.aceito || t[0], c.familia || '', c.ordem || '', c.classe || '', c.filo || '', t[3]]; }).sort((a, b) => b[1] - a[1]) }));
  console.log(`Base v${version}: ${total} registros, ${Object.keys(falhas).length} avisos.`);
}
main().catch(e => { console.error(e); process.exit(1); });
