# Histórico de versões · Funga Brasil

Cada alteração entregue recebe um novo número (MAIOR.MENOR.CORREÇÃO). O número aparece na aba “Como citar”, na aba “Sincronização” e no rodapé do painel.

## 1.6.0 · 25/12/2026

- Busca: o padrão passa a comparar o início das palavras (“Sticta” acha Sticta fuliginosa, mas não Phyllosticta nem Punctelia microsticta); novo seletor com os modos “Início da palavra”, “Palavra inteira”, “Início do nome científico” e “Contém (qualquer parte)”, e uma explicação de como a busca funciona abaixo do campo; o modo vai no link e nas visões salvas.
- Aba Taxa: removidas a coluna Funga Capixaba (2023) e o selo de presença da UF na coluna Funga do Brasil (também no relatório).
- Unidades de conservação: nova camada “Unidades de conservação”, com liga/desliga e controle de opacidade no painel de camadas do mapa e entrada na legenda (proteção integral, classes IUCN I a III, e uso sustentável e outras). Os dados vêm do OpenStreetMap (Overpass), carregados pela área visível com zoom 7 ou mais; nem toda UC oficial está mapeada lá.
- Pontos: o seletor “Pontos” (com números, sem números, ocultos) passa para o painel de camadas do mapa; os marcadores avulsos de ilhas saem, e os registros das ilhas seguem o seletor como todos os demais pontos.
- Layout: abas com borda (a ativa em verde); os controles do mapa (zoom e camadas) deixam de passar por cima da barra fixa de filtros; filtros com mais de 3 marcas (por exemplo, 27 estados) viram uma única etiqueta.

## 1.5.1 · 24/12/2026

- Pontos do mapa: o controle “Números nos pontos” é substituído pelo seletor “Pontos”, com três opções: com números (locais agrupados, com a quantidade de registros), sem números (um ponto simples por local) e ocultos (mapa limpo, sem nenhum ponto). Ocultar os pontos não remove registros: indicadores, filtros, listas, mapa de calor, coroplético e lacunas seguem usando todos. O seletor e a caixa “Registros (locais)” do controle de camadas ficam sincronizados, e “Localizar” numa lista religa os pontos quando preciso. A escolha fica guardada no navegador.

## 1.5.0 · 24/12/2026

- Estados selecionados: os nomes e limites municipais, o contorno do estado, as lacunas, o mapa de calor, o coroplético, a lista “Municípios menos amostrados” e as opções do filtro de município passam a valer só para os estados marcados em “Estado (UF)” (sem marca, valem todos os estados carregados); ao mudar a seleção, o mapa enquadra os estados escolhidos e as lacunas e o calor são recalculados sobre eles.
- Mapa: novo controle “Números nos pontos”. Ligado, os locais ficam agrupados e mostram o número de registros; desligado, o mapa mostra um ponto simples por local, sem números e sem agrupamento (a escolha fica guardada no navegador).
- Legenda dos pontos alinhada ao que está desenhado: para cada fonte presente, o número de locais (pontos no mapa) e de registros; locais de fontes mistas; locais com mais de um registro; grupos de locais próximos (só com os números ligados); os símbolos têm o mesmo tamanho dos pontos do mapa.

## 1.4.0 · 24/12/2026

- Ilhas oceânicas e arquipélagos: Trindade e Martim Vaz (ES), Fernando de Noronha e São Pedro e São Paulo (PE), Atol das Rocas (RN), Abrolhos (BA), Alcatrazes e Queimada Grande (SP) passam a ser reconhecidos pela coleta (os registros entram na UF da ilha, em vez de serem descartados por ficarem fora do contorno), pelo filtro de município, pelo mapa dos estados (marcadores clicáveis) e pelo novo seletor “Ilhas…” do mapa, que substitui o botão só de Trindade. A lista é a mesma na coleta (scripts/nucleo.mjs) e no painel, e o teste confere.
- Lacunas do mapa com destaque: vermelho com 55% de opacidade e contorno branco por padrão (antes, verde a 30%, quase invisível); controles de cor (8), opacidade, tamanho da célula (automática, 5, 10, 25 ou 50 km) e contorno; a legenda mostra a cor, a opacidade e o tamanho.
- Mais opções de cor e opacidade: 11 gradientes para o mapa de calor (Bandeira do Brasil, Viridis, Magma, Arco-íris, Vermelhos, Verdes, Cinzas e Daltônico/cividis, além dos 3 anteriores) e 8 paletas com controle de opacidade para o coroplético; o bloco “Mapa de calor, coroplético e lacunas” abre já visível.

## 1.3.0 · 23/12/2026

- Nível Brasil de ponta a ponta no painel: mapa de calor e lacunas cobrem os estados carregados (a grade e as células se adaptam à área; antes eram fixas sobre o Espírito Santo); os municípios ficam sempre com a sigla da UF no nome e o município de cada registro é recalculado ao carregar estados (antes, ao carregar um segundo estado, os nomes mudavam e municípios apareciam com 0 registros); “Coletores principais” e os filtros de coletores valem para todos os estados carregados; “Municípios menos amostrados” informa quantos municípios estão sem registro; o botão de Trindade e Martim Vaz só aparece com o ES carregado; limpeza de local reconhece os nomes e siglas de todas as UFs; textos, selos (“UF ✓”) e arquivos exportados (funga-brasil-*.csv) sem referência fixa ao Espírito Santo.
- Flora e Funga do Brasil por estado: novo scripts/ffb.mjs, executado pela coleta semanal, baixa a lista oficial do IPT do JBRJ e grava data/funga-ffb.json (formato 2) com as UFs de ocorrência de cada nome e de cada gênero, família, ordem, classe e filo; o painel confere contra os estados carregados. Arquivos no formato antigo (só ES) continuam funcionando.

## 1.2.4 · 23/12/2026

- Verificação automática: o teste dos arquivos por UF (tests/estrutura.test.mjs) passa a aceitar o formato novo (raw, com iNaturalist, JABOT, GBIF e speciesLink) e o antigo (rows); antes ele falhava com “j.rows is not iterable” ao encontrar os arquivos novos, e agora também confere que cada registro tem id e que não há ids repetidos.

## 1.2.3 · 23/12/2026

- Painel: “Estado (UF)” passa a ser um filtro igual a Ano, Mês e Município, na linha de filtros (a caixa separada saiu). Marcar outro estado baixa só o arquivo que falta e atualiza indicadores, mapa, municípios e listas sem recarregar a página; clicar num estado do mapa do Brasil também o marca. Corrigido um trecho antigo que impedia a lista de UFs de aparecer.
- Painel: arquivos de dados no formato antigo passam a ser convertidos no navegador (antes o painel mostrava 0 registros até a próxima coleta), e há avisos claros quando a base não foi gerada ou um estado não carrega.

## 1.2.2 · 23/12/2026

- Classificação pelo Outline of Fungi completo: novo script scripts/importar-outline.mjs (importa filos, classes, ordens, famílias, gêneros e sinônimos da página do Outline) e arquivos data/outline-fungi.json (19 filos, 83 classes, 320 ordens) e data/outline-taxa.json (1.220 famílias, 10.691 gêneros). A rotina usa o gênero do nome aceito pelo GBIF para definir a família, a ordem, a classe e o filo; gêneros fora do Outline usam a família do GBIF com os sinônimos do Outline; correções manuais (data/taxonomia-correcoes.json, por nome, gênero ou família) valem por cima; a auditoria (data/auditoria-taxonomia.json) lista famílias diferentes do GBIF, gêneros com mais de uma família e ordens fora do Outline. A resposta do GBIF fica guardada em data/taxonomia.json (campo base), e uma mudança no Outline ou nas correções reclassifica tudo sem consultar o GBIF de novo.

## 1.2.1 · 22/12/2026

- Coleta: corrigido o erro “Maximum call stack size exceeded” que derrubava a execução depois de baixar tudo (listas com mais de 100 mil itens eram passadas de uma vez só); corrigido o erro do speciesLink quando o campo da espécie traz texto como “Penicillium (Subgen. …)”; o GBIF passa a usar 4 pedidos simultâneos e 4 UFs ao mesmo tempo, tenta de novo os conjuntos de dados que falham e repete a UF uma vez antes de dar a fonte por incompleta.
- Painel: o mapa abre no Brasil inteiro, com os estados coloridos pelo número de registros (clique marca ou desmarca o estado); a escolha de UF fica dentro da caixa Filtros; avisa quando os arquivos de dados estão no formato antigo; layout próprio (cabeçalho verde e azul, abas em sublinhado, sem o logo do Funga Capixaba); removida a caixa de seleção vazia de Tratamento dos dados; a aba “O projeto” fica sem conteúdo até o novo texto.

## 1.2.0 · 22/12/2026

- Painel completo do Funga Capixaba adaptado ao Brasil (filtros, *taxa*, georreferência, painel, análises, qualidade dos dados, relatório em PDF, visões salvas, mapa de calor e coroplético), com as cores da bandeira do Brasil. A base é dividida por UF: o painel carrega só as UFs marcadas em “Estados (UF)”, e os limites municipais e o contorno vêm do IBGE para essas UFs.
- Coleta: os registros passam a ser gravados no mesmo formato do Funga Capixaba (data/uf/XX.json, com iNaturalist, JABOT, GBIF e speciesLink); a classificação (data/taxonomia.json) e a conferência com a Flora e Funga do Brasil (data/funga-ffb.json) seguem o formato do painel.
- Coleta mais rápida: iNaturalist em paralelo com as demais fontes; GBIF por conjunto de dados (sem paginação funda e sem perder registros sem data); 6 UFs ao mesmo tempo; limite de 30 minutos por fonte, com aproveitamento do que já chegou; o processo termina ao acabar, sem esperar os temporizadores.

## 1.1.4 · 22/12/2026

- Visual: as cores passam a ser as da bandeira do Brasil (verde, amarelo e azul), no lugar do azul e rosa do Funga Capixaba. Aba “Sincronização”: instruções para cadastrar a chave do speciesLink (segredo SPLINK_API_KEY no GitHub).

## 1.1.3 · 22/12/2026

- Visual: o painel passa a usar as cores e o desenho do Funga Capixaba (cabeçalho branco com a faixa azul, branco e rosa, fundo azul-claro, abas com sublinhado rosa, tipografia Inter e Bricolage Grotesque), no lugar do cabeçalho azul sólido.

## 1.1.2 · 21/12/2026

- Coleta: a primeira execução parou com HTTP 403 ao baixar os contornos das UFs do IBGE. Os contornos agora vêm do arquivo data/ufs.json (27 UFs, simplificado, cerca de 0,5 MB), e o IBGE só é consultado se o arquivo faltar; os erros de rede passam a informar o servidor que recusou.

## 1.1.1 · 21/12/2026

- Painel: o mapa abre enquadrado no Brasil; o aviso de base ainda não gerada passa a trazer o link para rodar o fluxo no GitHub; a caixa “Excluir amostras ambientais (DNA)” fica alinhada à esquerda.

## 1.1.0 · 14/12/2026

- Melhorias trazidas do Funga Capixaba (1.2 a 1.5.4): speciesLink lido com os campos em minúsculas e nomes sem gênero repetido; coordenada 0,0 tratada como ausente, sinal negativo recuperado e correções manuais (data/coordenadas-correcoes.json); registros fora do contorno do Brasil descartados e listados em data/registros-descartados.csv; alerta quando a UF da coordenada difere da declarada; duplicados por instituição:número de catálogo; amostras de DNA ambiental marcadas e excluídas por padrão; classificação (família, ordem, classe, filo) com o Outline de ordem → classe → filo, correções manuais e auditoria (data/taxonomia.json, taxonomia-correcoes.json, auditoria-taxonomia.json); coleta com 4 UFs em paralelo e limite de 22 minutos por fonte; alerta (issue) no GitHub quando uma fonte falha; cartão “De onde vem o total”, aba Metodologia e coluna Família nos *taxa*. Ainda não portados: sinonímia pelo Index Fungorum e conferência com a Flora e Funga do Brasil.

## 1.0.1 · 13/12/2026

- Novo fluxo “Verificar” no GitHub, que roda tests/estrutura.test.mjs (versão igual no painel, no CHANGELOG e no sw.js; sintaxe do painel; consistência dos arquivos por UF).

## 1.0.0 · 12/12/2026

- Versão inicial, em nível de Brasil, com a arquitetura do Funga Capixaba: coleta semanal (iNaturalist, GBIF e speciesLink), base dividida por UF (data/uf/XX.json, formato em colunas), resumo nacional (data/resumo.json) e lista nacional de *taxa* (data/taxa.json), carregados sob demanda pelo painel.
