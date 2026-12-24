/* Funções puras da coleta (testadas em tests/nucleo.test.mjs). */
export const num = v => { const n = parseFloat(v); return isFinite(n) ? n : null; };
// O speciesLink às vezes traz o binômio inteiro no campo do epíteto: evita “Aspergillus aspergillus niger”.
export function montarNome(genero, epiteto) {
  const g = (genero || '').trim(), e = (epiteto || '').trim().replace(/\s+/g, ' ');
  if (!g && !e) return { nome: '', rank: '' };
  if (!e) return { nome: g, rank: 'genus' };
  const p = e.split(' ');
  if (p.length >= 2 && (!g || p[0].toLowerCase() === g.toLowerCase())) return { nome: p[0][0].toUpperCase() + p[0].slice(1).toLowerCase() + ' ' + p[1].toLowerCase(), rank: 'species' };
  return g ? { nome: `${g} ${p[0].toLowerCase()}`, rank: 'species' } : { nome: e, rank: '' };
}
// 0,0 vira “sem coordenadas”; latitude e longitude positivas (sinal perdido) são recuperadas se o ponto invertido cair no Brasil.
export function corrigirCoord(lat, lng, ufDe) {
  if (lat == null || lng == null || isNaN(lat) || isNaN(lng)) return { lat: null, lng: null, alerta: '' };
  if (lat === 0 && lng === 0) return { lat: null, lng: null, alerta: 'coordenada 0,0 tratada como sem coordenadas' };
  if (lat > 0 && lng > 0 && ufDe(-lat, -lng)) return { lat: -lat, lng: -lng, corrigida: true, alerta: `sinal negativo recuperado (original ${lat}, ${lng})` };
  return { lat, lng, alerta: '' };
}
export const chaveDup = (inst, cat) => inst && cat ? `${String(inst).toUpperCase()}:${String(cat).trim()}` : null;
export const ehDNA = (nome, base) => base === 'MATERIAL_SAMPLE' || /^SH\d|uncultured|environmental sample|metagenom/i.test(nome || '');
// ordem → classe e filo, a partir do Outline of Fungi
export function mapaOrdens(outline) {
  const m = {};
  for (const [filo, cls] of Object.entries(outline.fungi)) for (const [classe, ords] of Object.entries(cls)) for (const o of ords) m[o] = { classe: classe === 'Incertae sedis' ? null : classe, filo };
  return m;
}
// A ordem do Outline manda na classe e no filo; as correções manuais (familias, taxa) valem por cima de tudo.
export function aplicarOutline(t, mapa, corr = {}) {
  const o = { ...t }, m = mapa[o.ordem];
  if (m) { o.filo = m.filo; if (m.classe) o.classe = m.classe; }
  Object.assign(o, corr.familias?.[o.familia] || {}, corr.taxa?.[o.aceito] || {});
  return o;
}
// ponto-em-polígono (x = longitude, y = latitude; anel = lista de [lng, lat])
export const dentro = (x, y, an) => { let d = false; for (let i = 0, j = an.length - 1; i < an.length; j = i++) if ((an[i][1] > y) !== (an[j][1] > y) && x < (an[j][0] - an[i][0]) * (y - an[i][1]) / (an[j][1] - an[i][1]) + an[i][0]) d = !d; return d; };
// ilhas e arquipélagos fora do contorno simplificado das UFs: [lng mín, lat mín, lng máx, lat máx]. A mesma lista está no index.html (ISLANDS); o teste confere.
export const ILHAS = [
  { n: 'Trindade e Martim Vaz', uf: 'ES', b: [-29.5, -20.65, -28.7, -20.35] }, { n: 'Fernando de Noronha', uf: 'PE', b: [-32.6, -4.0, -32.3, -3.7] },
  { n: 'Atol das Rocas', uf: 'RN', b: [-33.95, -3.95, -33.7, -3.78] }, { n: 'Arquipélago de São Pedro e São Paulo', uf: 'PE', b: [-29.45, -1.0, -29.25, -0.85] },
  { n: 'Arquipélago de Abrolhos', uf: 'BA', b: [-39.1, -18.1, -38.6, -17.8] }, { n: 'Ilha de Alcatrazes', uf: 'SP', b: [-45.75, -24.15, -45.63, -24.05] },
  { n: 'Ilha da Queimada Grande', uf: 'SP', b: [-46.72, -24.53, -46.62, -24.44] }];
export const ilhaEm = (lat, lng) => ILHAS.find(i => lng >= i.b[0] && lng <= i.b[2] && lat >= i.b[1] && lat <= i.b[3]) || null;
export const ufDeEm = (poli, lat, lng) => { if (lat == null || lng == null) return null; for (const f of poli) for (const p of f.ps) if (dentro(lng, lat, p[0]) && !p.slice(1).some(h => dentro(lng, lat, h))) return f.uf; return ilhaEm(lat, lng)?.uf || null; };
// contornos das UFs de data/ufs.json → { uf, ps, c: [lat, lng] do centro do retângulo }
export const poligonosDe = j => j.features.map(f => { const pts = f.polygons.flatMap(p => p[0]), la = pts.map(p => p[1]), lo = pts.map(p => p[0]); return { uf: f.id, ps: f.polygons, c: [(Math.min(...la) + Math.max(...la)) / 2, (Math.min(...lo) + Math.max(...lo)) / 2] }; });
/* Linhagem [reino, filo, classe, ordem, família] de um nome, a partir do que o GBIF devolveu (b) e do Outline of Fungi.
   b = { a: nome aceito, kg, ph, cl, od, fm } (GBIF). O gênero do nome aceito define a família, a ordem, a classe e o filo no Outline;
   gêneros que o Outline não lista usam a família do GBIF (com os sinônimos do Outline); as correções manuais valem por cima de tudo.
   OT = data/outline-taxa.json; mapa = mapaOrdens(outline-fungi.json); corr = data/taxonomia-correcoes.json { nomes, generos, familias } */
export function linhagem(b, OT, mapa, corr = {}, chave = '') {
  if (!b || !b.kg) return [];
  if (b.kg !== 'Fungi' || !OT) return [b.kg, b.ph || '', b.cl || '', b.od || '', b.fm || ''];
  const gen = String(b.a || '').split(' ')[0], g = OT.sinonimos.generos[gen] || gen, ge = OT.generos[g];
  let fam, ord, cls, fil;
  if (ge) [fam, ord, cls, fil] = ge;
  else {
    fam = OT.sinonimos.familias[b.fm] || b.fm || ''; const fe = OT.familias[fam];
    if (fe) [ord, cls, fil] = fe;
    else { ord = OT.sinonimos.ordens[b.od] || b.od || ''; cls = OT.sinonimos.classes[b.cl] || b.cl || ''; fil = b.ph || ''; const om = mapa[ord]; if (om) { fil = om.filo; if (om.classe) cls = om.classe; } }
  }
  const c = { ...(corr.familias?.[fam] || {}), ...(corr.generos?.[gen] || {}), ...(corr.nomes?.[chave] || {}) };
  fam = c.familia ?? fam; ord = c.ordem ?? ord; cls = c.classe ?? cls; fil = c.filo ?? fil;
  return ['Fungi', fil || '', cls === 'Incertae sedis' ? '' : cls || '', ord || '', fam || ''];
}
