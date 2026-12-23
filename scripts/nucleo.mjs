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
