import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { montarNome, corrigirCoord, chaveDup, ehDNA, mapaOrdens, aplicarOutline } from '../scripts/nucleo.mjs';
test('nome sem gênero repetido', () => {
  assert.equal(montarNome('Aspergillus', 'aspergillus niger').nome, 'Aspergillus niger');
  assert.equal(montarNome('Aspergillus', 'niger').nome, 'Aspergillus niger');
  assert.deepEqual(montarNome('Amauroderma', ''), { nome: 'Amauroderma', rank: 'genus' });
});
test('coordenadas: 0,0, ausente e sinal perdido', () => {
  const noBrasil = (a, b) => a < 0 && b < 0 ? 'ES' : null;
  assert.equal(corrigirCoord(0, 0, noBrasil).lat, null);
  assert.equal(corrigirCoord(null, 5, noBrasil).lat, null);
  const c = corrigirCoord(20.3, 40.3, noBrasil); assert.deepEqual([c.lat, c.lng, c.corrigida], [-20.3, -40.3, true]);
  assert.equal(corrigirCoord(-20, -40, noBrasil).alerta, '');
});
test('duplicado por instituição:catálogo e DNA ambiental', () => {
  assert.equal(chaveDup('vies', ' 123 '), 'VIES:123'); assert.equal(chaveDup('VIES', ''), null);
  assert.ok(ehDNA('SH1234.09FU')); assert.ok(ehDNA('Agaricus bisporus', 'MATERIAL_SAMPLE')); assert.ok(!ehDNA('Agaricus bisporus', 'PRESERVED_SPECIMEN'));
});
test('o Outline manda na ordem → classe → filo, e as correções manuais valem por cima', () => {
  const mapa = mapaOrdens(JSON.parse(fs.readFileSync(new URL('../data/outline-fungi.json', import.meta.url))));
  const t = aplicarOutline({ aceito: 'X y', familia: 'Mortierellaceae', ordem: 'Mortierellales', classe: 'Mucoromycetes', filo: 'Mucoromycota' }, mapa);
  assert.equal(t.filo, 'Mortierellomycota');
  assert.equal(aplicarOutline(t, mapa, { familias: { Mortierellaceae: { filo: 'Z' } } }).filo, 'Z');
});
test('contornos das UFs (data/ufs.json): 27 UFs e pontos conhecidos', async () => {
  const { poligonosDe, ufDeEm } = await import('../scripts/nucleo.mjs');
  const poli = poligonosDe(JSON.parse(fs.readFileSync(new URL('../data/ufs.json', import.meta.url))));
  assert.equal(poli.length, 27);
  assert.equal(ufDeEm(poli, -20.3, -40.3), 'ES'); assert.equal(ufDeEm(poli, -23.55, -46.63), 'SP');
  assert.equal(ufDeEm(poli, -3.1, -60.0), 'AM'); assert.equal(ufDeEm(poli, -12, -75), null);
});
test('speciesLink: epíteto com texto entre parênteses não quebra nem vira nome', async () => {
  const { slimSplink, semGenero } = await import('../scripts/registros.mjs');
  assert.equal(semGenero('Penicillium', 'Penicillium (Subgen. Aspergilloides, Sect. Citrina) citrinum'), '');
  assert.equal(semGenero('Aspergillus', 'aspergillus niger'), 'niger');
  assert.equal(slimSplink({ properties: { Genus: 'Penicillium', SpecificEpithet: 'Penicillium (Subgen. X) y' }, geometry: null }).sci, 'Penicillium');
});
test('listas grandes não estouram a pilha', () => { const a = [], b = Array.from({ length: 300000 }, (_, i) => i); for (const x of b) a.push(x); assert.equal(a.length, 300000); });
test('linhagem: o gênero define a família pelo Outline; correções manuais valem por cima', async () => {
  const { linhagem, mapaOrdens } = await import('../scripts/nucleo.mjs');
  const OT = JSON.parse(fs.readFileSync(new URL('../data/outline-taxa.json', import.meta.url))), mapa = mapaOrdens(JSON.parse(fs.readFileSync(new URL('../data/outline-fungi.json', import.meta.url))));
  const asp = linhagem({ a: 'Aspergillus niger', kg: 'Fungi', ph: 'Ascomycota', cl: 'Eurotiomycetes', od: 'Eurotiales', fm: 'Trichocomaceae' }, OT, mapa);
  assert.deepEqual(asp.slice(0, 2), ['Fungi', 'Ascomycota']); assert.equal(asp[4], OT.generos.Aspergillus[0]);
  assert.equal(linhagem({ a: 'Aspergillus niger', kg: 'Fungi' }, OT, mapa, { generos: { Aspergillus: { familia: 'Teste' } } })[4], 'Teste');
  assert.equal(linhagem({ a: 'Mortierella alpina', kg: 'Fungi', ph: 'Mucoromycota', od: 'Mortierellales' }, OT, mapa)[1], 'Mortierellomycota');
  assert.equal(linhagem({ a: 'Physarum x', kg: 'Protozoa', ph: 'Amoebozoa' }, OT, mapa)[0], 'Protozoa');
  assert.deepEqual(linhagem(null, OT, mapa), []);
});
test('ilhas oceânicas: entram na UF certa e a lista do painel é a mesma da coleta', async () => {
  const { poligonosDe, ufDeEm, ILHAS } = await import('../scripts/nucleo.mjs');
  const poli = poligonosDe(JSON.parse(fs.readFileSync(new URL('../data/ufs.json', import.meta.url))));
  assert.equal(ufDeEm(poli, -20.5, -29.3), 'ES');   // Trindade
  assert.equal(ufDeEm(poli, -3.85, -32.42), 'PE');  // Fernando de Noronha
  assert.equal(ufDeEm(poli, -3.86, -33.8), 'RN');   // Atol das Rocas
  assert.equal(ufDeEm(poli, -0.92, -29.34), 'PE');  // São Pedro e São Paulo
  assert.equal(ufDeEm(poli, -17.97, -38.7), 'BA');  // Abrolhos
  assert.equal(ufDeEm(poli, -10, -20), null);       // oceano aberto continua fora
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const lista = new Function('return ' + html.match(/const ISLANDS=(\[.*?\]);/s)[1])();
  assert.deepEqual(lista.map(i => [i.n, i.uf, ...i.b]), ILHAS.map(i => [i.n, i.uf, ...i.b]));
});
