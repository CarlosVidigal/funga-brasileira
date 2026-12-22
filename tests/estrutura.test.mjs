import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
const raiz = path.resolve(import.meta.dirname, '..'), ler = f => fs.readFileSync(path.join(raiz, f), 'utf-8');
test('versão igual no painel, no CHANGELOG e no service worker', () => {
  const v = ler('index.html').match(/const VERSOES=\[\{v:'(\d+\.\d+\.\d+)'/)?.[1];
  assert.equal(ler('CHANGELOG.md').match(/^## (\d+\.\d+\.\d+)/m)?.[1], v);
  assert.equal(ler('sw.js').match(/const VERSAO = '(\d+\.\d+\.\d+)'/)?.[1], v);
});
test('JavaScript do painel tem sintaxe válida', () => {
  const js = [...ler('index.html').matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');
  assert.doesNotThrow(() => new Function(js));
});
test('shards por UF: JSON válido, abaixo de 80 MB, colunas coerentes e ids únicos', () => {
  const dir = path.join(raiz, 'data/uf'); if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.json'))) {
    assert.ok(fs.statSync(path.join(dir, f)).size / 1048576 < 80, `${f} grande demais para o GitHub`);
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8')), ids = new Set();
    for (const r of j.rows) { assert.equal(r.length, j.cols.length); assert.ok(!ids.has(r[0]), 'id repetido ' + r[0]); ids.add(r[0]); }
  }
});
