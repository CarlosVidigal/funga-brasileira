/* Registros no formato do painel do Funga Capixaba (copiado e adaptado de scripts/atualizar-dados.mjs do Funga Capixaba). */
const INAT_DS = '50c9509d-22c7-4a22-a47d-8c48425ef4a7';
const RB_DS = '4300f8d5-1ae5-49e5-a101-63894b005868'; // herbário RB (JBRJ), coleção do JABOT
const JABOT_HERB = ['RB', 'VIES', 'CAP', 'CEUNES', 'MBML', 'CVRD', 'UFES', 'SRVD'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : null; };
const LOW = ['subspecies', 'variety', 'form'];
const keyOf = (n, rank) => norm(LOW.includes(rank) ? String(n || '').split(' ').slice(0, 2).join(' ') : n).replace(/\s+/g, ' ').trim();
const isoDate = d => {
  if (typeof d === 'number') { try { return new Date(d).toISOString().slice(0, 10); } catch { return ''; } }
  return String(d || '').slice(0, 10);
};
const rk = o => o.species ? 'species' : o.genus ? 'genus' : o.family ? 'family' : o.order ? 'order' : o.class ? 'class' : o.phylum ? 'phylum' : o.kingdom ? 'kingdom' : '';
const fixPt = v => String(v || '').replace(/([Ll])íquens/g, '$1iquens'); // plural de líquen não leva acento
const JB = { pub: '' }; // organização publicadora do JBRJ (descoberta ao carregar o GBIF)

function slimInat(o) {
  const t = o.taxon || {}, c = o.geojson?.coordinates;
  return {
    src: 'inat', id: 'i' + o.id, oid: o.id, k: keyOf(t.name, t.rank), sci: t.name || '', com: fixPt(t.preferred_common_name), rank: t.rank || '',
    tph: t.default_photo?.square_url || '', ph: (o.photos?.[0]?.url || '').replace('square', 'medium'),
    lat: c ? +c[1] : null, lng: c ? +c[0] : null, date: o.observed_on || '', grade: o.quality_grade, user: o.user?.login || '',
    place: o.place_guess || '', acc: o.positional_accuracy, obs: !!o.obscured, uri: o.uri, ds: 'iNaturalist'
  };
}
function slimGbif(o) {
  let ic = (o.institutionCode || '').toUpperCase();
  if (ic === 'SAMES') ic = 'CEUNES';
  if (ic === 'UFES') ic = 'VIES';
  if (ic === 'SRVD' || ic === 'VALE') ic = 'CVRD';
  const sci = o.species || o.genus || o.family || o.order || o.scientificName || '';
  const jb = o.datasetKey === RB_DS || JABOT_HERB.includes(ic) || (JB.pub && o.publishingOrgKey === JB.pub) ||
    /jabot|jbrj/i.test([o.references, o.occurrenceID, o.datasetName].filter(Boolean).join(' '));
  const tr = (o.taxonRank || '').toLowerCase();
  const img = (o.media || []).find(m => m.type === 'StillImage' && m.identifier);
  const m = String(o.occurrenceID || '').match(/inaturalist\.org\/observations\/(\d+)/);
  return {
    src: jb ? 'jabot' : 'gbif', via: 'gbif', id: 'g' + o.key, inatDs: o.datasetKey === INAT_DS, rec: o.recordedBy || '', uf: o.stateProvince || '',
    cty: o.county || o.municipality || '', cat: o.catalogNumber || '', inst: ic, alt: num(o.elevation ?? o.minimumElevationInMeters), jflag: !!jb, k: keyOf(sci), sci,
    com: fixPt(o.vernacularName), rank: LOW.includes(tr) ? tr : (rk(o) || tr), tph: '', ph: img ? img.identifier : '',
    lat: o.decimalLatitude ?? null, lng: o.decimalLongitude ?? null, date: isoDate(o.eventDate), grade: o.datasetKey === INAT_DS ? 'research' : '',
    user: o.recordedBy || ic || '', place: [o.locality, o.county, o.stateProvince].filter(Boolean).join(', '), acc: o.coordinateUncertaintyInMeters, obs: false,
    uri: 'https://www.gbif.org/occurrence/' + o.key,
    ds: (jb ? 'JABOT (herbário RB) · ' : '') + [ic, o.collectionCode, o.basisOfRecord].filter(Boolean).join(' · '),
    inatId: m ? +m[1] : 0
  };
}
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };
const pad2 = v => String(v).padStart(2, '0');
function normInst(v) {
  let ic = String(v || '').toUpperCase();
  if (ic === 'SAMES') ic = 'CEUNES';
  if (ic === 'UFES') ic = 'VIES';
  if (ic === 'SRVD' || ic === 'VALE') ic = 'CVRD';
  return ic;
}
/* Página do próprio registro no portal do speciesLink (mostra o registro na interface de busca):
   https://specieslink.net/search/records/collectioncode/<id da coleção>/catalognumber/<número de catálogo>
   (o endereço permanente /guid/<coleção>/<catálogo> devolve só os dados em JSON, por isso não é usado como link).
   A API fornece collectionID e catalogNumber; se vier um /guid/ pronto, ele é convertido para esse formato. */
function linkSplink(p) {
  let col = null, cat = '';
  const g = Object.values(p).map(v => (typeof v === 'string' ? v.match(/specieslink\.net\/guid\/(\d+)\/([^/?#]+)/i) : null)).find(Boolean);
  if (g) { col = g[1]; try { cat = decodeURIComponent(g[2]); } catch { cat = g[2]; } }
  else {
    const c = String(p.collectionid ?? p.collectionid ?? p.coll_id ?? '').match(/(\d+)\/?$/);
    col = c ? c[1] : null;
    cat = String(p.catalognumber ?? p.catalognumber ?? '').trim();
  }
  if (col && cat) return `https://specieslink.net/search/records/collectioncode/${col}/catalognumber/${encodeURIComponent(cat)}`;
  return 'https://specieslink.net/search/';   // sem coleção ou número de catálogo: abre apenas a busca
}
/* speciesLink API v1.0: GeoJSON; os campos ficam em feature.properties, em camelCase (DwC) */
function slimSplink(f) {
  const p = Object.fromEntries(Object.entries(f.properties || {}).map(([k, v]) => [k.toLowerCase(), v])), c = f.geometry?.coordinates;
  const lat = num(p.decimallatitude) ?? (c ? +c[1] : null);
  const lng = num(p.decimallongitude) ?? (c ? +c[0] : null);
  const gen = String(p.genus || '').trim(), ep = semGenero(gen, p.specificepithet || p.species);
  let sci = '', rank = '';
  if (gen && ep) { sci = `${gen} ${ep}`; rank = 'species'; }
  else if (gen) { sci = gen; rank = 'genus'; }
  else {
    const w = String(p.scientificname || '').trim().split(/\s+/);
    if (/^[A-Z][a-z-]+$/.test(w[0] || '') && /^[a-z-]+$/.test(w[1] || '')) { sci = `${w[0]} ${w[1]}`; rank = 'species'; }
    else if (/^[A-Z][a-z-]+$/.test(w[0] || '') && w.length === 1) { sci = w[0]; rank = /aceae$/.test(w[0]) ? 'family' : 'genus'; }
    else if (p.family) { sci = String(p.family); rank = 'family'; }
  }
  const y = p.yearcollected ? String(p.yearcollected) : '';
  const date = y && +p.monthcollected && +p.daycollected ? `${y}-${pad2(p.monthcollected)}-${pad2(p.daycollected)}` : y && +p.monthcollected ? `${y}-${pad2(p.monthcollected)}` : y;
  const inst = normInst(p.institutioncode);
  const chave = p.catalognumber ? [p.institutioncode, p.collectioncode, p.catalognumber].filter(Boolean).join(':')
    : p.barcode || hash([sci, lat, lng, date, p.locality].join('|'));
  return {
    src: 'splink', via: 'splink', id: 'sl' + chave, rec: p.recordedby || '', uf: p.stateprovince || '', cty: p.county || '', inst,
    alt: num(p.minimumelevationinmeters), jflag: false, k: keyOf(sci, rank), sci, com: '', rank, tph: '', ph: '',
    lat, lng, date, grade: '', user: p.recordedby || inst || '',
    place: [p.locality, p.county, p.stateprovince].filter(Boolean).join(', '), acc: num(p.coordinateprecision) ?? undefined, obs: false,
    cat: String(p.catalognumber || ''), uri: linkSplink(p), ds: ['speciesLink', inst, p.collectioncode].filter(Boolean).join(' · '), inatId: 0
  };
}
// epíteto sem o gênero repetido; textos como “Penicillium (Subgen. …)” não são epíteto
function semGenero(gen, e) { let t = String(e || '').trim(); if (gen && t.toLowerCase().startsWith(gen.toLowerCase() + ' ')) t = t.slice(gen.length + 1).trim(); const w = t.split(' ')[0]; return /^[a-z][a-z-]+$/.test(w) ? w : ''; }
export { semGenero, INAT_DS, RB_DS, JB, norm, keyOf, slimInat, slimGbif, slimSplink };
