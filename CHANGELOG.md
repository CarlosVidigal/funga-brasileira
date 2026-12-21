# Histórico de versões · Funga Brasil

Cada alteração entregue recebe um novo número (MAIOR.MENOR.CORREÇÃO). O número aparece na aba “Como citar”, na aba “Sincronização” e no rodapé do painel.

## 1.1.0 · 14/12/2026

- Melhorias trazidas do Funga Capixaba (1.2 a 1.5.4): speciesLink lido com os campos em minúsculas e nomes sem gênero repetido; coordenada 0,0 tratada como ausente, sinal negativo recuperado e correções manuais (data/coordenadas-correcoes.json); registros fora do contorno do Brasil descartados e listados em data/registros-descartados.csv; alerta quando a UF da coordenada difere da declarada; duplicados por instituição:número de catálogo; amostras de DNA ambiental marcadas e excluídas por padrão; classificação (família, ordem, classe, filo) com o Outline de ordem → classe → filo, correções manuais e auditoria (data/taxonomia.json, taxonomia-correcoes.json, auditoria-taxonomia.json); coleta com 4 UFs em paralelo e limite de 22 minutos por fonte; alerta (issue) no GitHub quando uma fonte falha; cartão “De onde vem o total”, aba Metodologia e coluna Família nos *taxa*. Ainda não portados: sinonímia pelo Index Fungorum e conferência com a Flora e Funga do Brasil.

## 1.0.1 · 13/12/2026

- Novo fluxo “Verificar” no GitHub, que roda tests/estrutura.test.mjs (versão igual no painel, no CHANGELOG e no sw.js; sintaxe do painel; consistência dos arquivos por UF).

## 1.0.0 · 12/12/2026

- Versão inicial, em nível de Brasil, com a arquitetura do Funga Capixaba: coleta semanal (iNaturalist, GBIF e speciesLink), base dividida por UF (data/uf/XX.json, formato em colunas), resumo nacional (data/resumo.json) e lista nacional de *taxa* (data/taxa.json), carregados sob demanda pelo painel.
