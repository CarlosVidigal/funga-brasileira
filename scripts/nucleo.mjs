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
