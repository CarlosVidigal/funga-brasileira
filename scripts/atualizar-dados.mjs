#!/usr/bin/env node
/* Funga Brasil · coleta semanal. Grava data/uf/<UF>.json (um arquivo por UF, em colunas), data/resumo.json e data/taxa.json.
   Regras herdadas do Funga Capixaba: fonte que falha (ou volta com menos de metade) mantém os dados antigos; só sobe a versão se algo mudou. */
import fs from 'node:fs/promises'; import path from 'node:path';
import { num, dentro, ufDeEm, poligonosDe, corrigirCoord, chaveDup, mapaOrdens, linhagem } from './nucleo.mjs';
import { INAT_DS, RB_DS, JB, slimInat, slimGbif, slimSplink } from './registros.mjs';
import { atualizarFfb } from './ffb.mjs';
const DIR = path.resolve('data'), UFDIR = path.join(DIR, 'uf');
// sigla, nome, código IBGE. A ordem alfabética dos nomes dá o índice do GADM no GBIF (ES = BRA.8_1)
const UFL = [['AC','Acre',12],['AL','Alagoas',27],['AP','Amapá',16],['AM','Amazonas',13],['BA','Bahia',29],['CE','Ceará',23],['DF','Distrito Federal',53],['ES','Espírito Santo',32],['GO','Goiás',52],['MA','Maranhão',21],['MT','Mato Grosso',51],['MS','Mato Grosso do Sul',50],['MG','Minas Gerais',31],['PA','Pará',15],['PB','Paraíba',25],['PR','Paraná',41],['PE','Pernambuco',26],['PI','Piauí',22],['RJ','Rio de Janeiro',33],['RN','Rio Grande do Norte',24],['RS','Rio Grande do Sul',43],['RO','Rondônia',11],['RR','Roraima',14],['SC','Santa Catarina',42],['SP','São Paulo',35],['SE','Sergipe',28],['TO','Tocantins',17]];
const MIN_RATIO = 0.5, LIM_GBIF = 95000, LIM_MS = 30 * 60 * 1000, LIM_INAT = 150 * 60 * 1000, SRCS = ['inat', 'gbif', 'splink'];
const comTempo = (p, ms) => { let t; return Promise.race([p, new Promise((_, r) => { t = setTimeout(() => r(new Error('tempo esgotado')), ms); })]).finally(() => clearTimeout(t)); };
const pool = async (itens, n, fn) => { const fila = [...itens]; await Promise.all(Array.from({ length: n }, async () => { while (fila.length) await fn(fila.shift()); })); };
const gate = n => { let a = 0; const q = []; const prox = () => { if (a < n && q.length) { a++; q.shift()(); } }; return fn => new Promise((res, rej) => { q.push(() => fn().then(res, rej).finally(() => { a--; prox(); })); prox(); }); };
const addAll = (d, a) => { for (const x of a) d.push(x); }; // push(...lista) estoura a pilha com mais de ~100 mil itens
const GB = gate(4), gj = url => GB(() => getJSON(url)); // no máximo 4 pedidos simultâneos ao GBIF
const sleep = ms => process.env.FUNGA_TESTE ? Promise.resolve() : new Promise(r => setTimeout(r, ms)); // FUNGA_TESTE=1 só nos testes
async function getJSON(url, n = 5) {
  let e; for (let t = 0; t < n; t++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(90000), headers: { Accept: 'application/json', 'User-Agent': 'funga-brasil-atualizador' } });
      if (r.ok) return await r.json(); e = new Error('HTTP ' + r.status + ' em ' + new URL(url).hostname); if (r.status >= 400 && r.status < 500 && r.status !== 429) break;
    } catch (x) { e = x; } await sleep(2000 * (t + 1)); } throw e;
}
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
async function coletarInat(out) { // todo o Brasil de uma vez (taxon 47170 = Fungi, place 6878 = Brasil); a UF vem do ponto
  let depois = 0;
  for (;;) {
    const j = await getJSON(`https://api.inaturalist.org/v1/observations?taxon_id=47170&place_id=6878&per_page=200&order=asc&order_by=id&id_above=${depois}&locale=pt-BR`);
    if (!j.results?.length) break;
    for (const o of j.results) { const c = o.geojson?.coordinates, lat = c ? +c[1] : null, lng = c ? +c[0] : null;
      out.push({ uf: ufDe(lat, lng), r: slimInat(o) }); }
    depois = j.results.at(-1).id; await sleep(850);
  }
  return out;
}
async function gbifPag(q, uf, out) { for (let off = 0; off < 99900; off += 300) {
  const j = await gj(`https://api.gbif.org/v1/occurrence/search?${q}&limit=300&offset=${off}`);
  for (const o of j.results || []) if (o.datasetKey !== INAT_DS) out.push({ uf, r: slimGbif(o) }); // iNaturalist já vem direto da fonte
  if (j.endOfRecords || !j.results?.length) break; } }
async function gbifFaixa(base, uf, a, b, out) { // conjunto com mais de 95 mil registros: divide por anos, em paralelo
  const q = `${base}&year=${a},${b}`, n = (await gj(`https://api.gbif.org/v1/occurrence/search?${q}&limit=0`)).count;
  if (n > LIM_GBIF && a < b) { const m = Math.floor((a + b) / 2); await Promise.all([gbifFaixa(base, uf, a, m, out), gbifFaixa(base, uf, m + 1, b, out)]); } else if (n) await gbifPag(q, uf, out);
}
async function coletarGbif(uf, i, out) {
  const base = `taxonKey=5&country=BR&gadmGid=BRA.${i + 1}_1`, n = (await gj(`https://api.gbif.org/v1/occurrence/search?${base}&limit=0`)).count;
  if (n <= 20000) { await gbifPag(base, uf, out); return out; }
  // UF grande: uma consulta por conjunto de dados (herbário/coleção), em paralelo; a paginação fica curta e rápida
  const f = await gj(`https://api.gbif.org/v1/occurrence/search?${base}&limit=0&facet=datasetKey&facetLimit=1500`), ds = (f.facets?.[0]?.counts || []).filter(d => d.name !== INAT_DS);
  const ruins = []; const um = async d => { try { await (d.count <= LIM_GBIF ? gbifPag(`${base}&datasetKey=${d.name}`, uf, out) : gbifFaixa(`${base}&datasetKey=${d.name}`, uf, 1700, 2100, out)); } catch { ruins.push(d); } };
  await pool(ds, 4, um); if (ruins.length) { await sleep(15000); const de_novo = ruins.splice(0); await pool(de_novo, 2, um); } // segunda chance para o que falhou
  if (ruins.length) throw new Error(`${ruins.length} conjunto(s) de dados não chegaram (o restante foi guardado)`);
  const cob = ds.reduce((x, d) => x + d.count, 0); if (cob < n * 0.97) console.log(`gbif ${uf}: ${n} informados, ${cob} nos ${ds.length} conjuntos listados`);
  return out;
}
async function coletarSplink(uf, nome) {
  const chave = process.env.SPLINK_API_KEY; if (!chave) return null;
  const est = encodeURIComponent(`${uf},${nome}`), out = new Map(); let total = null;
  for (let off = 0; ; off += 1000) {
    const j = await getJSON(`https://specieslink.net/ws/1.0/search?kingdom=Fungi&stateProvince=${est}&offset=${off}&limit=1000&apikey=${encodeURIComponent(chave)}`);
    if (j.error || j.detail) throw new Error('speciesLink: ' + (j.error || j.detail)); total ??= j.numberMatched ?? null;
    const fs_ = j.features || [];
    for (const f of fs_) { const r = slimSplink(f); if (!out.has(r.id)) out.set(r.id, { uf, r }); }
    if (fs_.length < 1000 || (total && off + 1000 >= total)) break; await sleep(500);
  }
  return [...out.values()];
}

async function lerUF(uf) { try { return JSON.parse(await fs.readFile(path.join(UFDIR, uf + '.json'), 'utf8')); } catch { return null; } }
const lerJ = async (f, pad) => JSON.parse(await fs.readFile(path.join(DIR, f), 'utf8').catch(() => 'null')) ?? pad;
const TIPOS = ['inat', 'jabot', 'gbif', 'splink', 'sibbr'], fonteDe = r => r.via || r.src, achatar = raw => TIPOS.flatMap(t => raw?.[t] || []);
const matchOk = j => j && j.matchType && j.matchType !== 'NONE' && (j.confidence == null || j.confidence >= 90);
const dadosGbif = (j, nome) => ({ a: j.synonym ? (j.species || j.canonicalName || nome) : nome, kg: j.kingdom || '', ph: j.phylum || '', cl: j.class || '', od: j.order || '', fm: j.family || '' });
async function consultarGbif(nome) { // GBIF Backbone: primeiro com a dica kingdom=Fungi; sem ela revela o que não é Fungi (Myxomycetes, Oomycota)
  const b = 'https://api.gbif.org/v1/species/match?strict=false&name=' + encodeURIComponent(nome);
  let j = await gj(b + '&kingdom=Fungi'); if (matchOk(j) && j.kingdom === 'Fungi') return dadosGbif(j, nome);
  j = await gj(b); return matchOk(j) ? dadosGbif(j, nome) : null;
}
async function atualizarTaxonomia(nomes) { // data/taxonomia.json: { taxa: { chave: [reino, filo, classe, ordem, família] } } + base (resposta do GBIF, para reclassificar sem consultar de novo)
  const [OT, outline, corr, ant] = await Promise.all([lerJ('outline-taxa.json', null), lerJ('outline-fungi.json', null), lerJ('taxonomia-correcoes.json', {}), lerJ('taxonomia.json', {})]);
  if (!OT) console.log('::warning::data/outline-taxa.json ausente: família só pelo GBIF (rode scripts/importar-outline.mjs)');
  const mapa = outline ? mapaOrdens(outline) : {}, base = {};
  for (const [k, v] of Object.entries(ant.base || {})) if (nomes.has(k)) base[k] = v;
  const faltam = [...nomes].filter(([k]) => !(k in base)).slice(0, 25000); let i = 0, falhas = 0, novos = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (i < faltam.length && falhas < 60) { const [k, nome] = faltam[i++]; try { const d = await consultarGbif(nome); base[k] = d ? [d.a, d.kg, d.ph, d.cl, d.od, d.fm] : null; novos++; falhas = 0; } catch { falhas++; } } }));
  const taxa = {}, aud = { gbifOutline: [], generos: {}, ordens: {}, fora: new Set() };
  for (const k of Object.keys(base).sort()) { const v = base[k], b = v && { a: v[0], kg: v[1], ph: v[2], cl: v[3], od: v[4], fm: v[5] }, L = linhagem(b, OT, mapa, corr, k); taxa[k] = L;
    if (b && L[0] === 'Fungi') { const gen = k.split(' ')[0]; (aud.generos[gen] ??= new Set()).add(L[4]); (aud.ordens[L[4]] ??= new Set()).add(L[3]); if (L[3] && !mapa[L[3]]) aud.fora.add(L[3]);
      if (b.fm && L[4] && b.fm !== L[4] && aud.gbifOutline.length < 500) aud.gbifOutline.push({ nome: k, gbif: { ordem: b.od, familia: b.fm }, final: { ordem: L[3], familia: L[4] } }); } }
  const mais = o => Object.fromEntries(Object.entries(o).filter(([, s]) => s.size > 1).map(([n, s]) => [n, [...s]]));
  await fs.writeFile(path.join(DIR, 'taxonomia.json'), JSON.stringify({ source: 'GBIF Backbone (species/match) + Outline of Fungi', generated: new Date().toISOString(), outline: outline?.consultadoEm || '', fields: ['kingdom', 'phylum', 'class', 'order', 'family'], taxa, base }));
  await fs.writeFile(path.join(DIR, 'auditoria-taxonomia.json'), JSON.stringify({ note: 'Gerado pela rotina semanal. Para corrigir, use data/taxonomia-correcoes.json: { "nomes": { "nome em minúsculas": {"familia","ordem","classe","filo"} }, "generos": { "Gênero": {...} }, "familias": { "Família": {...} } }.', familiaDiferenteDoGbif: aud.gbifOutline, generosComMaisDeUmaFamilia: mais(aud.generos), familiasComMaisDeUmaOrdem: mais(aud.ordens), ordensForaDoOutline: [...aud.fora].sort() }, null, 1));
  console.log(`Taxonomia: ${Object.keys(taxa).length} nomes (${novos} consultados agora; faltam ${nomes.size - Object.keys(base).length}).`);
  return { ok: falhas < 60, total: Object.keys(taxa).length, novos };
}
async function main() {
  await fs.mkdir(UFDIR, { recursive: true }); await limites();
  try { const j = await gj(`https://api.gbif.org/v1/occurrence/search?datasetKey=${RB_DS}&limit=1`); JB.pub = j.results?.[0]?.publishingOrgKey || ''; } catch { /* o JABOT também é reconhecido por outros critérios */ }
  const correcoes = await lerJ('coordenadas-correcoes.json', {});
  const falhas = {}, ok = { inat: false, gbif: {}, splink: {} }, novos = [], t0 = {};
  const tent = async (nome, fn) => { const t = Date.now(), k = nome.split(' ')[0]; try { return await fn(); } catch (e) { falhas[nome] = String(e.message || e); console.log(`::warning::${nome}: ${falhas[nome]}`); } finally { t0[k] = (t0[k] || 0) + Math.round((Date.now() - t) / 1000); } };
  const accI = [], pInat = tent('inat', () => comTempo(coletarInat(accI), LIM_INAT)); // iNaturalist roda ao mesmo tempo que o resto
  await pool(UFL.map(([uf, nome], i) => [uf, nome, i]), 4, async ([uf, nome, i]) => { // 4 UFs ao mesmo tempo, cada fonte com limite de 30 min
    const acc = []; let g = await tent('gbif ' + uf, () => comTempo(coletarGbif(uf, i, acc), LIM_MS));
    if (!g) { await sleep(20000); g = await tent('gbif ' + uf + ' (2ª tentativa)', () => comTempo(coletarGbif(uf, i, acc), LIM_MS)); if (g) { delete falhas['gbif ' + uf]; delete falhas['gbif ' + uf + ' (2ª tentativa)']; } } // segunda tentativa; o repetido sai na deduplicação
    if (g) ok.gbif[uf] = true; addAll(novos, acc); // se o tempo acabar, o que já chegou é aproveitado (os antigos continuam guardados)
    const s = await tent('splink ' + uf, () => comTempo(coletarSplink(uf, nome), LIM_MS)); if (s) { ok.splink[uf] = true; addAll(novos, s); }
    console.log(`${uf}: gbif ${acc.length}${g ? '' : ' (incompleto)'}, splink ${s ? s.length : 'falhou/sem chave'}`); });
  if (await pInat) ok.inat = true; addAll(novos, accI); console.log(`iNaturalist: ${accI.length}${ok.inat ? '' : ' (incompleto)'}`);

  const funil = {}, F = s => funil[s] ??= { lidos: 0, fora: 0, dup: 0, dna: 0, corrigidas: 0, final: 0 }, desc = ['id,fonte,lat,lng,motivo'], trat = [];
  for (const { uf, r } of novos) { const f = F(fonteDe(r)); f.lidos++; const c = correcoes[r.id]; let lat = r.lat, lng = r.lng, al = '';
    if (c) { lat = c.lat ?? null; lng = c.lng ?? null; al = `correção manual: ${c.motivo || ''} (original ${r.lat}, ${r.lng})`; f.corrigidas++; }
    else { const k = corrigirCoord(lat, lng, (a, b) => ufDe(a, b)); ({ lat, lng } = k); al = k.alerta; if (k.corrigida) f.corrigidas++; }
    const u = ufPerto(lat, lng, r.src === 'inat' ? 0.25 : 0.05); // tolerância na costa e para coordenadas obscurecidas do iNaturalist
    if (lat != null && !u) { f.fora++; desc.push([r.id, r.src, lat, lng, 'fora do contorno do Brasil'].join(',')); continue; }
    if (u && uf && u !== uf && r.src !== 'inat') al += (al ? '; ' : '') + 'UF declarada na origem: ' + uf;
    r.lat = lat ?? null; r.lng = lng ?? null; if (al) r.alerta = al; trat.push({ uf: u || uf || 'BR', r }); }

  const ant = {}, ufs = [...UFL.map(x => x[0]), 'BR']; for (const u of ufs) { const a = await lerUF(u); if (a) ant[u] = achatar(a.raw); }
  const quedas = new Set(), manter = [];
  for (const src of SRCS) { const okU = u => src === 'inat' ? ok.inat : ok[src][u];
    const antes = Object.entries(ant).flatMap(([u, rs]) => okU(u) ? rs.filter(r => fonteDe(r) === src) : []).length, agora = trat.filter(t => fonteDe(t.r) === src).length;
    if (antes >= 20 && agora < antes * MIN_RATIO) { quedas.add(src); falhas[src] = `voltou com ${agora} contra ${antes}; mantidos os anteriores`; }
    for (const [u, rs] of Object.entries(ant)) if (quedas.has(src) || !okU(u)) addAll(manter, rs.filter(r => fonteDe(r) === src).map(r => ({ uf: u, r }))); }
  const base = [...trat.filter(t => !quedas.has(fonteDe(t.r))), ...manter].sort((a, b) => SRCS.indexOf(fonteDe(a.r)) - SRCS.indexOf(fonteDe(b.r)) || (a.r.id < b.r.id ? -1 : 1));
  const vistos = new Set(), chaves = new Set(), porUF = {};
  for (const { uf, r } of base) { const f = F(fonteDe(r)), k = chaveDup(r.inst, r.cat); // duplicados: id repetido ou mesma instituição:catálogo
    if (vistos.has(r.id) || (k && chaves.has(k))) { f.dup++; continue; } vistos.add(r.id); if (k) chaves.add(k); f.final++; if (/MATERIAL_SAMPLE/.test(r.ds || '')) f.dna++; (porUF[uf] ??= []).push(r); }

  const nomes = new Map(); for (const rs of Object.values(porUF)) for (const r of rs) if (r.k && r.sci && !nomes.has(r.k)) nomes.set(r.k, r.sci);
  await tent('taxonomia', () => atualizarTaxonomia(nomes));
  const ffb = await tent('ffb', () => comTempo(atualizarFfb(path.join(DIR, 'funga-ffb.json')), 20 * 60 * 1000)); // lista oficial, com as UFs de cada nome
  const velho = await lerJ('resumo.json', {}), resumo = { funga: 2, ufs: {}, funil, tempos: t0 }; let mudou = false, total = 0;
  const antIds = new Set(Object.values(ant).flat().map(r => r.id)), novosIds = new Set(base.filter(t => vistos.has(t.r.id)).map(t => t.r.id));
  for (const uf of Object.keys(porUF)) { const rs = porUF[uf].sort((a, b) => a.id < b.id ? -1 : 1), raw = { inat: [], jabot: [], gbif: [], sibbr: [], splink: [] }, cont = { inat: 0, jabot: 0, gbif: 0, splink: 0 }, esp = new Set();
    for (const r of rs) { (raw[r.src] ??= []).push(r); cont[r.src] = (cont[r.src] || 0) + 1; if (r.rank === 'species' && r.sci) esp.add(r.k); }
    const sai = JSON.stringify({ funga: 1, uf, raw }); if (JSON.stringify({ funga: 1, uf, raw: await lerUF(uf).then(a => a?.raw) }) !== sai) { mudou = true; await fs.writeFile(path.join(UFDIR, uf + '.json'), sai); }
    total += rs.length; resumo.ufs[uf] = { n: rs.length, sp: esp.size, src: cont, c: POLI.find(f => f.uf === uf)?.c }; }
  if (!Object.keys(resumo.ufs).length) throw new Error('Nenhuma fonte retornou dados.');
  const agora = new Date(), adicionados = [...novosIds].filter(i => !antIds.has(i)).length, removidos = [...antIds].filter(i => !novosIds.has(i)).length;
  const hist = velho.syncHistory || []; if (mudou || !velho.version) hist.push({ label: agora.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), t: agora.toISOString(), added: adicionados, changed: 0, removed: removidos });
  await fs.writeFile(path.join(DIR, 'registros-descartados.csv'), desc.join('\n'));
  const version = (velho.version || 0) + (mudou || !velho.version ? 1 : 0);
  Object.assign(resumo, { ffb: ffb || null, version, lastUpdated: mudou ? agora.toISOString() : velho.lastUpdated || agora.toISOString(), lastChecked: agora.toISOString(), total, failures: falhas, syncHistory: hist.slice(-104) });
  await fs.writeFile(path.join(DIR, 'resumo.json'), JSON.stringify(resumo));
  console.log(`Base v${version}: ${total} registros, ${Object.keys(falhas).length} avisos.`);
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); }); // sai ao terminar, sem esperar temporizadores
