/* Flora e Funga do Brasil (checklist oficial do JBRJ, Darwin Core no IPT) → data/funga-ffb.json.
   Formato 2: cada nome traz as UFs de ocorrência (BR-XX da distribuição); o painel confere contra os estados carregados. */
import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import readline from 'node:readline';
import os from 'node:os';
import path from 'node:path';
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const keyOf = n => norm(n).replace(/\s+/g, ' ').trim();
const URLS = process.env.FFB_URL ? [process.env.FFB_URL] : ['https://ipt.jbrj.gov.br/jbrj/archive.do?r=lista_especies_flora_brasil', 'http://ipt.jbrj.gov.br/jbrj/archive.do?r=lista_especies_flora_brasil'];
const UFS = new Set(['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO']);
async function baixar(url, destino) {
  const r = await fetch(url, { signal: AbortSignal.timeout(15 * 60 * 1000), headers: { 'User-Agent': 'funga-brasil-atualizador (GitHub Actions)' } });
  if (!r.ok) throw new Error(`HTTP ${r.status} em ${new URL(url).hostname}`);
  await pipeline(Readable.fromWeb(r.body), createWriteStream(destino));
  return { lastModified: r.headers.get('last-modified') || null };
}
function lerTabela(zip, nome, aoLinha) { // uma tabela TSV de dentro do zip (unzip do sistema), linha a linha
  return new Promise((resolve, reject) => {
    const p = spawn('unzip', ['-p', zip, nome]), rl = readline.createInterface({ input: p.stdout, crlfDelay: Infinity }); let cab = null;
    rl.on('line', l => { if (!l) return; const c = l.split('\t'); if (!cab) { cab = c.map(h => h.replace(/^\ufeff/, '').replace(/^.*[\/#]/, '').trim()); return; } const o = {}; for (let i = 0; i < cab.length; i++) o[cab[i]] = c[i]; aoLinha(o); });
    const fim = new Promise(r => rl.on('close', r));
    const saida = new Promise((res, rej) => { p.on('error', rej); p.on('close', code => (code === 0 || code === null ? res() : rej(new Error(`unzip falhou (${code}) ao abrir ${nome}`)))); });
    p.stderr.on('data', () => {}); Promise.all([fim, saida]).then(() => resolve(cab), reject);
  });
}
const ACEITO = /^(NOME_ACEITO|ACCEPTED)$/i, SIN = /^(SINONIMO|SYNONYM)$/i;
export async function atualizarFfb(destino) {
  const zip = path.join(os.tmpdir(), 'ffb-dwca.zip'); let meta = null, erro = null, urlUsada = '';
  for (const u of URLS) { try { meta = await baixar(u, zip); urlUsada = u; break; } catch (e) { erro = e; } }
  if (!meta) throw new Error(`não foi possível baixar o arquivo do IPT: ${erro?.message}`);
  const taxa = new Map();
  const cab = await lerTabela(zip, 'taxon.txt', o => { if (!/fungi/i.test(o.kingdom || '')) return;
    taxa.set(o.id, { g: (o.genus || '').trim(), e: (o.specificEpithet || '').trim(), r: o.taxonRank || '', st: o.taxonomicStatus || '', aid: o.acceptedNameUsageID || '', an: o.acceptedNameUsage || '',
      hi: { genus: (o.genus || '').trim(), family: (o.family || '').trim(), order: (o.order || '').trim(), class: (o.class || '').trim(), phylum: (o.phylum || '').trim() } }); });
  if (!cab || !['id', 'kingdom', 'genus', 'specificEpithet', 'taxonomicStatus'].every(c => cab.includes(c))) throw new Error(`taxon.txt com estrutura inesperada (colunas: ${(cab || []).join(', ')})`);
  const minimo = process.env.FFB_URL ? 3 : 1000; if (taxa.size < minimo) throw new Error(`apenas ${taxa.size} registros de Fungi no taxon.txt; arquivo suspeito`);
  const dist = new Map(); // id → Set de UFs (vazio = há distribuição, mas sem UF)
  await lerTabela(zip, 'distribution.txt', o => { if (!taxa.has(o.id)) return; const s = dist.get(o.id) || new Set(); dist.set(o.id, s);
    const m = /^BR-([A-Z]{2})$/i.exec((o.locationID || '').trim()); if (m && UFS.has(m[1].toUpperCase())) s.add(m[1].toUpperCase()); });
  const ufsDe = id => dist.has(id) ? [...dist.get(id)].sort().join(',') : '';
  const bin = t => (t.g && t.e ? `${t.g} ${t.e}` : ''), ehEsp = t => /^(ESPECIE|SPECIES)$/i.test(t.r), names = {}; let nA = 0, nS = 0;
  for (const [id, t] of taxa) if (ehEsp(t) && ACEITO.test(t.st) && bin(t)) { const k = keyOf(bin(t)); if (!names[k]) { names[k] = ['A', '', ufsDe(id)]; nA++; } }
  for (const [, t] of taxa) { if (!ehEsp(t) || !SIN.test(t.st) || !bin(t)) continue; const k = keyOf(bin(t)); if (names[k]) continue;
    const ac = taxa.get(t.aid), nome = ac && bin(ac) ? bin(ac) : String(t.an).split(/\s+/).slice(0, 2).join(' '); if (!nome) continue; names[k] = ['S', nome, ac ? ufsDe(t.aid) : '']; nS++; }
  for (const [id, t] of taxa) { if (ehEsp(t) || !bin(t)) continue; const k = keyOf(bin(t)); if (!names[k] && ACEITO.test(t.st)) names[k] = ['A', '', ufsDe(id)]; }
  const hs = { genus: {}, family: {}, order: {}, class: {}, phylum: {} }; // nível acima de espécie: união das UFs das espécies aceitas do grupo
  for (const [id, t] of taxa) { if (!ehEsp(t) || !ACEITO.test(t.st)) continue; const us = dist.get(id) || new Set();
    for (const [nivel, nome] of Object.entries(t.hi)) { if (!nome) continue; const k = keyOf(nome); (hs[nivel][k] ??= new Set()); us.forEach(u => hs[nivel][k].add(u)); } }
  const higher = Object.fromEntries(Object.entries(hs).map(([n, o]) => [n, Object.fromEntries(Object.entries(o).map(([k, s]) => [k, [...s].sort().join(',')]))]));
  let antigos = null; try { antigos = JSON.parse(await fs.readFile(destino, 'utf-8')); } catch { /* primeira vez */ }
  const mudou = !antigos || antigos.format !== 2 || JSON.stringify(antigos.names) !== JSON.stringify(names) || JSON.stringify(antigos.higher) !== JSON.stringify(higher);
  if (mudou) { await fs.mkdir(path.dirname(destino), { recursive: true });
    await fs.writeFile(destino, JSON.stringify({ format: 2, source: 'Flora e Funga do Brasil (JBRJ, arquivo Darwin Core do IPT)', url: urlUsada.replace(/^http:/, 'https:'), lastModified: meta.lastModified, generated: new Date().toISOString(),
      counts: { accepted: nA, synonyms: nS, names: Object.keys(names).length, families: Object.keys(higher.family).length, genera: Object.keys(higher.genus).length },
      // chave normalizada → [A aceito | S sinônimo, nome aceito (só sinônimos), UFs de ocorrência "ES,SP" ("" = sem UF na distribuição)]
      names,
      // níveis acima de espécie: chave normalizada → UFs onde alguma espécie aceita do grupo ocorre
      higher }), 'utf-8'); }
  console.log(`Flora e Funga do Brasil: ${nA} nomes aceitos, ${nS} sinônimos${mudou ? ' (arquivo atualizado)' : ' (sem mudanças)'}.`);
  await fs.rm(zip, { force: true });
  return { ok: true, names: Object.keys(names).length, accepted: nA, synonyms: nS, changed: mudou, lastModified: meta.lastModified };
}
