/**
 * Testes da descrição do anúncio: o que a tela (Formulario.html) lê do texto da loja, os preços
 * que acha nele e o texto que escreve quando ninguém cola um. Sem navegador e sem rede.
 *
 *   node appsscript/teste_descricao.js
 *
 * Os textos são de anúncios que a loja já publicou no Instagram e no site.
 */
var fs = require('fs'), path = require('path');
var html = fs.readFileSync(path.join(__dirname, 'Formulario.html'), 'utf8');
var certos = 0, erros = [];
function igual(nome, achou, quer) { if (JSON.stringify(achou) === JSON.stringify(quer)) certos++; else erros.push(nome + '\n    achou ' + JSON.stringify(achou) + '\n    quer  ' + JSON.stringify(quer)); }

/** Do começo do leitor até a parte de agendar. */
var codigo = html.slice(html.indexOf('/**\n * As descrições da loja'), html.indexOf('// ------------------------------------------------------------ agendar\n'));
function funcao(nome) { var i = html.indexOf('\nfunction ' + nome + '('), j = html.indexOf('{', i), n = 0; for (; j < html.length; j++) { if (html[j] === '{') n++; if (html[j] === '}' && !--n) break; } return html.slice(i, j + 1); }
var CAMPOS = ['nome', 'tamanho', 'ano', 'material', 'quadro', 'rodas', 'freios', 'grupo', 'garfo', 'amortecedor', 'extra'];
var ITENS = [
  { id: '1', idBike: '11', tipo: 'Bicicleta', item: 'Bicicleta Gravel Specialized Diverge Di2', valor: 17900, marca: 'Specialized', categoria: 'Gravel' },
  { id: '2', idBike: '12', tipo: 'Bicicleta', item: 'Bicicleta Cannondale Systemsix Hi-Mod', valor: 53900, marca: 'Cannondale', categoria: 'Speed' },
  { id: '3', idBike: '13', tipo: 'Bicicleta', item: 'Bicicleta Trek Speed Concept', valor: 26900, marca: 'Trek', categoria: 'Triathlon' },
  { id: '4', idBike: '14', tipo: 'Bicicleta', item: 'Bicicleta MTB Audax FS900', valor: 9900, marca: 'Audax', categoria: 'MTB', tamanho: '19' },
  { id: '5', idBike: '15', tipo: 'Bicicleta', item: 'Bicicleta Soul', valor: 5000, marca: 'Soul Cycles', categoria: 'Speed' },
  { id: '6', idBike: '', tipo: 'Componente', item: 'Par de rodas Roval', valor: 8500 },
  { id: '7', idBike: '17', tipo: 'Bicicleta', item: 'Bicicleta TT Triathlon Felt IA Advanced Ultegra Di2', valor: 30000, marca: 'Felt', categoria: 'Triathlon' },
  { id: '8', idBike: '18', tipo: 'Bicicleta', item: 'Bicicleta Specialized Tarmak SL6 12v', valor: 20000, marca: 'Specialized', categoria: 'Speed' }
];
/** Um formulário vazio. O dia do post decide a abertura da promoção. */
function abrir(dia) {
  var c = {}, el = function (k) { return c[k] || (c[k] = { value: '', textContent: '', filhos: [], children: [], classes: {}, appendChild: function (x) { this.children.push(x); }, setAttribute: function (a, v) { this[a] = v; },
    classList: { toggle: function (n, v) { c[k].classes[n] = v; } } }); };
  el('postDia').value = dia || '2026-12-10';
  var corpo = 'var VALOR_MIN = 1, OPCOES = { bikes: ITENS.map(function (r) { return { id: r.idBike, marca: r.marca || "", categoria: r.categoria || "", tamanho: r.tamanho || "", material: "", ano: "" }; }) };' +
    'var POST = { mexido: {}, escrita: false, precos: [], pecas: [], link: "", lido: false, vale: {}, leu: "" };' +
    'function registro(id) { return ITENS.filter(function (r) { return r.id === id; })[0]; } function campoPost(k) { return el("post_" + k); }' +
    'function criar() { return { setAttribute: function (a, v) { this[a] = v; } }; }' + ['lerValor', 'brl', 'brl2', 'sem', 'daPlanilha', 'faltaPost', 'listaDe'].map(funcao).join('\n') + codigo +
    '\nfunction faltam() { return []; } function comHora() { return POST.redes || []; } function semHora() { return POST.direto || []; } function kitDe() {} function lugarDe() { return POST.lugar; } function guardarMeio() {} function prontoPost() {} var DESFAZ; function aviso(t, f) { DESFAZ = f; }' +
    '\nreturn { desfaz: function () { DESFAZ(); }, comLink: comLink, falta1: faltaNoTexto, segura: faltaResolver, incluir: incluirNoTexto, POST: POST, el: el, campo: campoPost, falta: faltaPost, leuOutra: leuOutra, lerTexto: lerTexto, precosNoTexto: precosNoTexto, montar: montarDescricao, mudou: mudouDescricao, trocarPreco: trocarPreco, conferirPreco: conferirPreco, daPlanilha: daPlanilha, vale: valeDaObs, encurtar: encurtar, naOrdem: naOrdem, organizar: organizar, separar: separarDescricao, semLink: fraseSemLink };';
  return new Function('ITENS', 'el', corpo)(ITENS, el);
}
var RODAPE = html.slice(html.indexOf("var RODAPE_POST = '") + 19, html.indexOf("';", html.indexOf("var RODAPE_POST = '"))).replace(/\\n/g, '\n');

// ---------------------------------------------------------------- as duas legendas do Instagram
var DIVERGE = 'Bicicleta Gravel Specialized Diverge Di2\n\nTamanho 52 cm\nAno 2021\nMaterial carbono\nNota Brasil\nGrupo Shimano GRX eletrônico 1x11v\nSTIs Shimano GRX\nFreios Shimano GRX\nPedivela Shimano GRX 170 mm\nCoroa 44D (acompanha coroa original 40D)\n' +
  'Cassete Shimano GRX 11-44D\nRodas DT Swiss G540 de alumínio\nPneus Specialized Rhombus PRO 47 mm c/ selante\nCanote Specialized de carbono\nSelim Specialized Toupe Gel\n\nR$ 17900\n\nLink para parcelamento direto no site da loja:\nhttps://cairospecialbikes.com.br/products/bicicleta-gravel-specialized-diverge-di2\n\n' + RODAPE;
var SYSTEMSIX = 'Promoção de Natal! 🎄 💥\n\nDe: R$55900\nPor: R$53900\n\nBicicleta Cannondale Systemsix Hi-Mod\nToda revisada, impecável, poucos km rodados, único dono, nota Brasil!!!\nAcompanha manuais e todos os acessórios originais do fabricante.\n\nAno 2021, adquirida em 2023\nTamanho 58 cm\n' +
  'Grupo shimano Dura Ace Di2 2x12v\nPedivela shimano Dura Ace 172,5 mm\nCoroas shimano Dura Ace 52/36D\nCassete shimano Dura Ace 11-30D\nRodas shimano Dura Ace C60\nPneus 700x28 Continental Grandprix 4season Duraskin 2xvectran\nCockpit Hollowgram knot (guidão, mesa e canote)\n\nPeso: 7,9 kg\n\nPreço: R$ 53900\n\n' + RODAPE;
function lido(t, preco) { var v = abrir().lerTexto(t, preco), r = {}; CAMPOS.forEach(function (k) { if (v[k]) r[k] = v[k]; }); return r; }
igual('legenda da Diverge', lido(DIVERGE), { nome: 'Bicicleta Gravel Specialized Diverge Di2', tamanho: '52 cm', ano: '2021', material: 'Carbono', quadro: 'Quadro em carbono', rodas: 'Rodas DT Swiss G540 de alumínio', freios: 'Freios Shimano GRX', grupo: 'Grupo Shimano GRX eletrônico 1x11v' });
igual('legenda da SystemSix', lido(SYSTEMSIX), { nome: 'Bicicleta Cannondale Systemsix Hi-Mod', tamanho: '58 cm', ano: '2021', rodas: 'Rodas Shimano Dura Ace C60', grupo: 'Grupo Shimano Dura Ace Di2 2x12v' });

// ---------------------------------------------------------------- um campo por vez, no jeito que cada anúncio escreveu
[
  ['tamanho', 'Tam: 54 cm', '54 cm'], ['tamanho', 'Tamanho do quadro: 17', '17"'], ['tamanho', 'Tamanho L 54 cm', 'L 54 cm'], ['tamanho', 'Bicicleta no tamanho 54, ideal para atletas de 1,70 m.', '54 cm'], ['tamanho', 'Tamanho e geometria pensados para longas distâncias.', ''],
  ['ano', 'Ano: 2023', '2023'], ['ano', '2025', '2025'], ['ano', 'Bicicleta para triathlon Cervelo P3 2014', '2014'], ['ano', 'Ano 2021, adquirida em 2023', '2021'], ['ano', 'Peso: 2020 g', ''], ['ano', 'Ano 2099', ''],
  ['material', 'Material do quadro: Aço', 'Aço'], ['material', 'Quadro: S-Works Tarmac SL8 FACT 12r Carbon', 'Carbono'], ['material', 'Seu quadro em fibra de carbono tem tubos aerodinâmicos.', 'Carbono'], ['material', 'Selim: Prologo, trilhos de titânio', ''],
  ['quadro', 'Quadro & Rodas\nTamanho M', ''], ['quadro', 'Quadro: alumínio 6069', 'Quadro em alumínio'],
  ['garfo', 'Suspensão Fox Step cast 32 boost', 'Suspensão Fox Step cast 32 boost'], ['garfo', 'Garfo: Scott Addict 40 em fibra de carbono HMF', 'N/A'], ['garfo', 'Suspensão Dupla: Combo RockShox', ''], ['garfo', 'Suspensão Lefty: a assinatura da marca', 'Suspensão Lefty'],
  ['amortecedor', 'Suspensão Fox 32\nShock Fox Float SL', 'Shock Fox Float SL'], ['amortecedor', 'Suspensão RockShox Judy', 'N/A'], ['amortecedor', 'Bicicleta MTB Full Suspension\nSuspensão RockShox Judy', ''],
  ['grupo', 'Câmbio dianteiro: Shimano 105 2v\nCâmbio traseiro: Shimano 105 12v', 'Câmbio Shimano 105 12v'], ['grupo', 'Grupo Shimano Dura Ace Di2 (eletrônico) 2x11v', 'Grupo Shimano Dura Ace Di2 2x11v'], ['grupo', 'Transmissão de alta performance — câmbios precisos', ''],
  ['grupo', 'Vem com transmissão SRAM GX Eagle de 12 velocidades.', 'Grupo SRAM GX Eagle 12v'], ['grupo', 'Quem gosta de pedalar em grupo vai adorar.', ''],
  ['freios', 'Pinças de freio: shimano ultegra', 'Freios Shimano Ultegra'], ['freios', 'Freios a disco: frenagem consistente e segura', 'Freios a disco'], ['freios', 'Bicicleta Cervelo P5 disc', 'Freios a disco'], ['freios', 'Freios: revisados', ''],
  ['rodas', 'Rodas: Shimano R500 (robustas e duráveis)', 'Rodas Shimano R500'], ['rodas', 'Rodas Premium: Crankbrothers Cobalt 2', 'Rodas Crankbrothers Cobalt 2'], ['rodas', 'Liberdade e independência sobre duas rodas.', ''],
  ['extra', 'Medidor de potência Quarq\nCoroa 52/36D', 'Medidor de potência Quarq'], ['extra', 'Pedivela Sram Red c/ medidor de potência Quarq', 'Medidor de potência Quarq'], ['extra', 'Canote retrátil', 'Canote retrátil'],
  ['nome', 'Bicicleta toda revisada, pronta para pedalar!\nBicicleta Scott Foil RC 30', 'Bicicleta Scott Foil RC 30'], ['nome', 'Bicicleta MTB Audax Auge Carbon 40 imperdível!!!', 'Bicicleta MTB Audax Auge Carbon 40'],
  ['nome', 'Mountain bike Audax Big Nine 29\nAno 2019', 'Mountain bike Audax Big Nine 29'], ['nome', 'TREK Madone SL6 2020 impecável!\nTamanho 56', 'TREK Madone SL6'], ['nome', 'Chegou!\nSoul 3R1 Aero', 'Soul 3R1 Aero'], ['nome', 'Trek usada em ótimo estado', ''], ['nome', 'Specialized Power, selim novo', ''], ['nome', 'Marca Qualquer X1', ''], ['nome', 'Trek Madone SL6\nBicicleta Trek Madone SL6 Disc', 'Bicicleta Trek Madone SL6 Disc'], ['nome', 'A Trek Émonda é uma bicicleta de estrada leve.', '']
].forEach(function (x) { igual(x[0] + ' em "' + x[1].replace(/\n/g, ' / ') + '"', abrir().lerTexto(x[1])[x[0]], x[2]); });
var DUAS = 'Bicicleta Swift Racevox Comp\nR$ 14900 c/ rodas de carbono Soul Air\nR$ 12900 c/ rodas de alumínio MAVIC 30 mm';
igual('roda do preço da planilha', [abrir().lerTexto(DUAS, 12900).rodas, abrir().lerTexto(DUAS, 14900).rodas, abrir().lerTexto(DUAS).rodas], ['Rodas de alumínio MAVIC 30 mm', 'Rodas de carbono Soul Air', 'Rodas de carbono Soul Air']);
[DIVERGE, SYSTEMSIX, 'Rodas ' + 'Shimano Dura Ace '.repeat(9), 'Grupo Shimano Ultegra Di2 R8150 completo com todos os componentes, revisado e regulado na loja'].forEach(function (t, n) { var v = abrir().lerTexto(t); igual('nada passa de 60 letras ' + n, CAMPOS.filter(function (k) { return (v[k] || '').length > 60; }), []); });
[null, undefined, '', '\n\n', '🔥', 'R$', '((((', 'Rodas', 'Ano', 'Tamanho:', 'Grupo :', 'a'.repeat(5000)].forEach(function (t, n) { var ok = true; try { abrir().lerTexto(t); } catch (e) { ok = e.message; } igual('texto estranho ' + n, ok, true); });

// ---------------------------------------------------------------- preços: [texto, bike, preço, antigo, reclama?]
[
  [SYSTEMSIX, '2', '53.900', '55.900', 0], [DIVERGE, '1', '17.900', '', 0],
  ['Diverge Promoção!!🔥🔥De: R$ 35.900,00Por:R$ 28.900,00', '1', '28.900', '35.900', 0], ['Diverge De: R$ 24900,00\nPor: R$ 22900,00', '1', '22.900', '24.900', 0],
  ['Diverge de R$ 20.000 por R$ 17.900', '1', '17.900', '20.000', 0], ['Diverge a partir de R$ 17.900', '1', '17.900', '', 0], ['Diverge\nR$ 5,900,00', '1', '5.900', '', 0], ['Diverge\nR$ 17.900,50', '1', '17.900,50', '', 0],
  ['Diverge\nPor R$ 24900 c/ rodas de carbono\nPor R$ 20000 c/ rodas Syncros', '1', '24.900', '', 0], ['Diverge\nR$ 20000 s/ medidor\nR$ 17900 c/ medidor', '1', '17.900', '', 0],
  ['Diverge\nPreço:\nR$ 28900 com rodas DT Swiss\nR$ 33900 com rodas Reynolds\nR$ 37900 com rodas ARC', '1', '28.900', '', 0], ['Diverge\nPreço: R$ 69900 c/ rodas X\nR$ 64900 c/ rodas Y\nVendo sem as rodas por R$ 59900', '1', '69.900', '', 0],
  ['Diverge\nR$ 5800 à vista\nR$ 6200 em 12x', '1', '5.800', '', 0], ['Diverge\nPor: R$ 23.000,00 em 12x no cartão ou R$17.900,00 à vista', '1', '17.900', '', 0], ['Diverge\nDe: R$ 8500 em 12x s/ juros ou\nPor: R$ 6900 à vista', '1', '6.900', '8.500', 0],
  ['Diverge\nR$ 8500 (apenas a roda)\nR$ 10500 (c/ cassete Sram)', '1', '8.500', '', 0], ['Diverge\nValor de aquisição da bicicleta: R$ 70.000,00.\nR$ 17900', '1', '17.900', '', 0], ['Diverge custou R$ 70.000, vendo por R$ 17.900', '1', '17.900', '', 0],
  ['Diverge\nR$ 17.900 ou 12x de R$ 1.700', '1', '17.900', '', 0], ['Diverge\n12 x sem juros de R$ 1.700\nR$ 17.900', '1', '17.900', '', 0], ['Diverge\nEntrada de R$ 5.000\nR$ 17.900', '1', '17.900', '', 0], ['Diverge sem nenhum sinal de queda, R$ 17.900', '1', '17.900', '', 0],
  ['Diverge\nR$ 17.900\nR$ 16.900', '1', '17.900', '', 1], ['Diverge\nR$ 17900\nFrete: R$ 300', '1', '17.900', '', 0]
].forEach(function (x) {
  var a = abrir(); a.el('postBike').value = x[1]; a.el('postLegenda').value = x[0]; a.mudou();
  igual('preço em "' + x[0].slice(0, 70).replace(/\n/g, ' / ') + '"', [a.el('postPreco').value, a.el('postDe').value, a.el('dicaLegenda').textContent ? 1 : 0], x.slice(2));
});
(function () {
  var a = abrir(); a.el('postBike').value = '1'; a.el('postLegenda').value = 'Diverge\nDe: R$ 20.000\nPor: R$ 17.900\nPreço: R$ 17.900\n12x de R$ 1.700'; a.mudou(); a.el('postPreco').value = '16.500'; a.trocarPreco();
  igual('mexer no preço muda o texto', a.el('postLegenda').value, 'Diverge\nDe: R$ 20.000\nPor: R$ 16500\nPreço: R$ 16500\n12x de R$ 1.700');
  a = abrir('2026-12-27'); a.el('postBike').value = '1'; a.el('postLegenda').value = 'Diverge\nR$ 17900'; a.mudou(); a.el('postDe').value = '19.900'; a.trocarPreco();
  igual('preço antigo põe a promoção na frente', a.el('postLegenda').value, 'Promoção Imperdível!! 🔥🔥🔥🔥🚀\n\nDe: R$19900\nPor: R$17900\n\nDiverge\nR$ 17900');
  a = abrir(); a.el('postBike').value = '1'; a.el('postLegenda').value = 'Diverge sem preço'; a.mudou(); igual('texto sem preço avisa', a.el('dicaLegenda').textContent, 'A descrição não informa o preço.');
})();

// ---------------------------------------------------------------- texto de outra bike. Já saiu um anúncio assim no site da loja.
function outra(id, t) { var a = abrir(); a.el('postBike').value = id; a.el('postLegenda').value = t; a.mudou(); return /A descrição não menciona/.test(a.el('dicaLegenda').textContent); }
[['3', 'Bicicleta Seminova Specialized Shiv S-Works\nR$ 26900', true], ['3', 'Bicicleta Trek Speed Concept\nR$ 26900', false], ['2', 'Cannondale System Six\nR$ 53900', false], ['2', SYSTEMSIX, false], ['2', DIVERGE.replace('17900', '53900'), true], ['1', 'Linda DIVERGE\nR$ 17900', false],
  ['7', 'Bicicleta Trek Madone Ultegra Di2, única dona, nota Brasília\nR$ 30000', true], ['7', 'Felt IA Disc\nR$ 30000', false], ['8', 'Bicicleta Specialized Tarmac SL 6\nR$ 20000', false], ['8', 'Specialized Tarmac\nR$ 20000', false], ['8', 'Specialized Allez 12v\nR$ 20000', true],
  ['5', 'Bicicleta Soul 1R1\nR$ 5000', false], ['5', 'Bicicleta Caloi\nR$ 5000', true], ['6', 'Qualquer texto\nR$ 8500', false], ['', 'Qualquer texto\nR$ 8500', false]].forEach(function (x) { igual('fala de outra: ' + x[0] + ' com "' + x[1].slice(0, 40).replace(/\n/g, ' / ') + '"', outra(x[0], x[1]), x[2]); });

// ---------------------------------------------------------------- o que a IA leu nas fotos: só desconfia com prova
[['2', 'Specialized Diverge', true], ['2', 'Bicicleta Gravel Specialized Diverge Di2', true], ['2', 'Cannondale SuperSix EVO', true], ['2', 'Cannondale', false], ['2', 'System Six', false], ['2', 'Hi-Mod', false], ['2', 'Carbon', false],
  ['2', 'Shimano Dura-Ace', false], ['1', 'S-Works', false], ['1', 'Diverge', false], ['5', 'Soul 1R1', false], ['5', 'Caloi', true], ['6', 'Specialized Diverge', false], ['', 'Specialized Diverge', false], ['2', '', false], ['2', undefined, false]].forEach(function (x) {
  var a = abrir(); a.el('postBike').value = x[0]; igual('nas fotos: ' + x[0] + ' com "' + x[1] + '"', !!a.leuOutra(x[1]), x[2]);
});

// ---------------------------------------------------------------- o tamanho da planilha e o do texto
var mesmo = new Function('sem', funcao('mesmoTamanho') + '; return mesmoTamanho;')(new Function(funcao('sem') + '; return sem;')());
[['L', 'L 54 cm', true], ['54', 'L 54 cm', true], ['54 cm', '54', true], ['54cm', '54 cm', true], ['17', '17"', true], ['L (54)', '54 cm', true], ['m', 'M', true], ['56', '56,5 cm', false], ['M', '61 cm', false], ['M', '54 cm', false], ['L', 'XL', false], ['58', '52 cm', false], ['5', '54 cm', false], ['', '54 cm', false], ['cm', '54 cm', false]].forEach(function (x) {
  igual('tamanho: "' + x[0] + '" e "' + x[1] + '"', mesmo(x[0], x[1]), x[2]);
});

// ---------------------------------------------------------------- o que não deixa agendar: preço que não é o da planilha
[
  ['preço certo nos dois lugares', '53.900', '', 'Bicicleta Cannondale\nR$ 53900', ''], ['promoção', '53.900', '55.900', 'De: R$ 55900\nPor: R$ 53900', ''], ['texto sem preço nenhum', '53.900', '', 'Bicicleta Cannondale', ''],
  ['sem as rodas, com o preço da bike junto', '53.900', '', 'R$ 53900\nSem as rodas por R$ 40000', ''],
  ['preço do post de outra bike', '17.900', '', 'R$ 17900', 'O preço do post é R$ 17.900 e o da planilha é R$ 53.900. Corrija antes de anunciar.'],
  ['texto de outra bike', '53.900', '', 'R$ 17900', 'A descrição informa R$ 17900, diferente do preço do post. Corrija um dos valores.'],
  ['preço antigo menor que o atual', '53.900', '50.000', 'De: R$ 50000\nPor: R$ 53900', 'O preço antigo deve ser maior que o atual.'], ['sem preço', '', '', 'Bicicleta', 'Informe o preço do post.'], ['sem descrição', '53.900', '', ' ', 'Informe a descrição.']
].forEach(function (x) {
  var a = abrir(); a.POST.foto = {}; a.POST.escrita = true; a.el('postBike').value = '2'; a.el('postPreco').value = x[1]; a.el('postDe').value = x[2]; a.el('postLegenda').value = x[3]; a.conferirPreco();
  var f = a.falta(); igual('agendar: ' + x[0], f ? f[0] : '', x[4]);
});

// ---------------------------------------------------------------- o que o app escreve sozinho
function escrever(dia, id, campos, pecas, vale, link, de) {
  var a = abrir(dia); a.el('postBike').value = id; CAMPOS.forEach(function (k) { a.campo(k).value = campos[k] || ''; });
  a.POST.pecas = pecas || []; a.POST.lido = true; a.POST.link = link || ''; (vale || []).forEach(function (i) { a.POST.vale[i] = true; });
  a.el('postPreco').value = ITENS[id - 1].valor.toLocaleString('pt-BR'); a.el('postDe').value = de || ''; a.conferirPreco(); a.montar(); return a;
}
var DA_DIVERGE = { nome: 'Bicicleta Gravel Specialized Diverge Di2', tamanho: '52 cm', ano: '2021', material: 'Carbono', quadro: 'Quadro em carbono', rodas: 'Rodas DT Swiss G540 de alumínio', freios: 'Freios Shimano GRX', grupo: 'Grupo Shimano GRX eletrônico 1x11v', garfo: 'N/A', amortecedor: 'N/A', extra: 'N/A' };
// fora de ordem, repetindo o que já está na arte e com o que tem linha própria
var PECAS = ['Selim Specialized Toupe Gel', 'Freio dianteiro Shimano GRX', 'Pneus Specialized Rhombus Pro 47 mm', 'Peso: 8,9 kg', 'Quadro em carbono', 'Cassete Shimano GRX 11-44D', 'Canote Specialized de carbono', 'STIs Shimano GRX', 'Coroa Shimano GRX 44D', 'Fita de guidão nova', 'Pedivela Shimano GRX 170 mm', 'Rodas DT Swiss'];
igual('descrição na ordem da loja', escrever('2026-12-27', 1, DA_DIVERGE, PECAS, [0, 1, 4, 5], 'https://cairospecialbikes.com.br/products/x').el('postLegenda').value,
  'Bicicleta Gravel Specialized Diverge Di2\nToda revisada, impecável, nota Brasil!!!\n\nAno 2021\nTamanho 52 cm\nMaterial carbono\nGrupo Shimano GRX eletrônico 1x11v\nSTIs Shimano GRX\nPedivela Shimano GRX 170 mm\nCoroa Shimano GRX 44D\nCassete Shimano GRX 11-44D\n' +
  'Freios Shimano GRX\nRodas DT Swiss G540 de alumínio\nPneus Specialized Rhombus Pro 47 mm\nCanote Specialized de carbono\nSelim Specialized Toupe Gel\nFita de guidão nova\nNão acompanha pedal!\n\nPeso: 8,9 kg\n\nR$ 17900\n\nLink para parcelamento direto no site da loja:\nhttps://cairospecialbikes.com.br/products/x\n\n' + RODAPE);
[['2026-12-01', 'Promoção de Natal! 🎄 💥'], ['2026-12-25', 'Promoção de Natal! 🎄 💥'], ['2026-12-26', 'Promoção Imperdível!! 🔥🔥🔥🔥🚀'], ['2027-03-02', 'Promoção Imperdível!! 🔥🔥🔥🔥🚀']].forEach(function (x) {
  igual('abertura em ' + x[0], escrever(x[0], 2, { nome: 'Bicicleta Cannondale Systemsix Hi-Mod' }, [], [], '', '55.900').el('postLegenda').value.split(RODAPE)[0], x[1] + '\n\nDe: R$55900\nPor: R$53900\n\nBicicleta Cannondale Systemsix Hi-Mod\n\nPreço: R$ 53900\n\n');
});
// o que o app escreve, ele mesmo lê de volta sem perder nada nem reclamar
(function () {
  var a = escrever('2026-12-10', 1, DA_DIVERGE, PECAS, [0, 2, 3], 'https://cairospecialbikes.com.br/products/x', '19.900'), t = a.el('postLegenda').value, v = a.lerTexto(t);
  igual('vai e volta', ['nome', 'tamanho', 'ano', 'material', 'quadro', 'rodas', 'freios', 'grupo'].map(function (k) { return v[k]; }), ['nome', 'tamanho', 'ano', 'material', 'quadro', 'rodas', 'freios', 'grupo'].map(function (k) { return DA_DIVERGE[k]; }));
  igual('sem reclamação', a.el('dicaLegenda').textContent, ''); a.mudou(); igual('nem depois de a pessoa mexer', a.el('dicaLegenda').textContent, '');
  igual('os botões somem quando a pessoa escreve', a.el('soVoce').classes.oculto, true);
})();
igual('sem travessão nem elogio inventado', /[\u2013\u2014]|convite|experiência|performance/i.test(escrever('2026-12-10', 1, DA_DIVERGE, PECAS).el('postLegenda').value), false);
// a planilha não diz se a bike de trilha tem suspensão: o app pergunta em vez de escrever N/A
(function () { var a = abrir(), g = function (id) { a.el('postBike').value = id; var v = a.daPlanilha(); return [v.garfo, v.amortecedor]; }; igual('suspensão pela planilha', [g('1'), g('2'), g('4')], [['N/A', 'N/A'], ['N/A', 'N/A'], ['', '']]); })();

// ---------------------------------------------------------------- a arte: marca em cima, modelo embaixo, tamanho no bloco
var arte = new Function(['sem', 'partirNome', 'partirTamanho', 'suave'].map(funcao).join('\n') + '\nreturn { nome: partirNome, tamanho: partirTamanho };')();
var MARCAS = ['Audax', 'Canyon', 'Cannondale', 'Enve', 'Felt', 'Giant', 'Scott', 'Shimano', 'Specialized', 'Trek', 'BH', 'Cervélo'];
[['Bicicleta Gravel Specialized Diverge Di2', 'Specialized', 'Specialized', 'Diverge Di2'], ['Bicicleta Cannondale Systemsix Hi-Mod', '', 'Cannondale', 'Systemsix Hi-Mod'], ['Bicicleta TT Triathlon Felt IA Advanced Ultegra Di2', 'Felt', 'Felt', 'IA Advanced Ultegra Di2'],
 ['Bicicleta MTB Full Scott Spark RC', 'Scott', 'Scott', 'Spark RC'], ['Bicicleta Elétrica Specialized Turbo Levo', 'Specialized', 'Specialized', 'Elétrica Turbo Levo'], ['bicicleta cervelo S5', 'Cervélo', 'cervelo', 'S5'], ['Rodas Enve SES 4.5', '', 'Enve', 'Rodas SES 4.5'],
 ['Bicicleta S-Works Tarmac SL8', 'Specialized', 'Specialized', 'S-Works Tarmac SL8'], ['Bicicleta Soul', 'Soul Cycles', '', 'Soul'], ['Bicicleta Soul Volcano', 'Soul Cycles', 'Soul', 'Volcano'], ['Bicicleta Oggi Big Wheel', '', '', 'Oggi Big Wheel'], ['Bicicleta Trek', 'Trek', '', 'Trek'],
 // marca curta dentro de outra palavra não é marca; com duas no nome, vale a da bike e, sem ela, a que vem primeiro
 ['Bicicleta Oggi Subhero', '', '', 'Oggi Subhero'], ['Bicicleta Giant Propel Shimano Ultegra', '', 'Giant', 'Propel Shimano Ultegra'], ['', 'Trek', '', ''], ['Bicicleta', '', '', 'Bicicleta']
].forEach(function (x) { var r = arte.nome(x[0], x[1], MARCAS); igual('nome na arte: ' + x[0] + ' (' + x[1] + ')', [r.marca, r.modelo], [x[2], x[3]]); });
[['58 cm', ['58', 'cm']], ['52,5cm', ['52,5', 'cm']], ['17"', ['17\u201D', '']], ['L 54 cm', ['L', '54 cm']], ['M/54', ['M', '54 cm']], ['m (52 cm)', ['M', '52 cm']], ['2XS', ['2XS', '']], ['L/XL', ['L/XL', '']], ['54', ['54', '']], ['', ['', '']]].forEach(function (x) { igual('tamanho na arte: ' + x[0], arte.tamanho(x[0]), x[1]); });
// só o que a arte mostra é cobrado, e as rodas estão entre eles
(function () {
  var i = html.indexOf('var CAMPOS_POST = ['), lista = html.slice(i, html.indexOf('];', i) + 2), v = {}, POST = { crua: false };
  var F = new Function('campoPost', 'POST', lista + funcao('naArte') + funcao('faltam') + 'return faltam;')(function (k) { return { value: v[k] || '' }; }, POST);
  igual('o que a arte cobra', F(), ['nome', 'tamanho', 'ano', 'material', 'grupo', 'rodas']); v = { nome: 'X', tamanho: 'M', ano: '2021', material: 'Carbono', grupo: 'N/A', rodas: 'N/A' }; igual('N/A vale como resposta', F(), []);
  v = {}; POST.crua = true; igual('foto crua só precisa do nome', F(), ['nome']);
})();

// ---------------------------------------------------------------- o que se escreve nas observações do registro
(function () {
  var obs = function (texto, id) { var a = abrir(), r = ITENS.filter(function (x) { return x.id === (id || '2'); })[0], v, o = {}; r.obs = texto; a.el('postBike').value = r.id; v = a.daPlanilha(); r.obs = ''; Object.keys(v.obs).forEach(function (k) { o[k] = v[k]; }); return o; };
  [
    ['Grupo Shimano Dura Ace Di2 2x12v, rodas Shimano Dura Ace C60, freios a disco. Toda revisada', { grupo: 'Grupo Shimano Dura Ace Di2 2x12v', rodas: 'Rodas Shimano Dura Ace C60', freios: 'Freios a disco' }],
    ['grupo ultegra di2, rodas roval cl50 e freios shimano grx', { grupo: 'Grupo Ultegra Di2', rodas: 'Rodas Roval CL50', freios: 'Freios Shimano GRX' }],
    ['Veio com rodas DT Swiss G540\nTamanho 56', { rodas: 'Rodas DT Swiss G540', tamanho: '56 cm' }],
    ['com medidor de potência', { extra: 'Medidor de potência' }],
    // recado da loja não vai
    ['Dono aceita 48 mil', {}], ['Rodas Roval CL50 ficam com o dono', {}], ['Grupo Shimano 105 com defeito', {}], ['Rodas Zipp 303 não acompanham', {}], ['Precisa trocar as rodas Mavic', {}], ['Falta o grupo Sram Force', {}],
    ['Mínimo R$ 48.000, ligar 34999990000', {}], ['Rodas com pouco uso', {}], ['Rodas novas', {}], ['Freios revisados', {}], ['Quadro Specialized trincado', {}], ['Rodas Zipp 303?', {}], ['', {}],
    ['Rodas Roval CL50, dono aceita 48 mil', { rodas: 'Rodas Roval CL50' }],
    // o que uma lista de palavras proibidas deixava passar
    ['rodas originais roval guardadas no estoque', {}], ['grupo shimano 105 é do cunhado', {}], ['rodas emprestadas mavic', {}], ['quer 48.000 nas rodas Roval', {}], ['rodas Zipp 303 valem 12 mil', {}], ['vender sem as rodas Roval', {}], ['rodas vendidas à parte Zipp 303', {}], ['freio a disco pegando', {}], ['freios a disco ruim', {}], ['Rodas Mavic a buscar', {}], ['grupo Shimano 105 comprado do Marcos', {}], ['Rodas Roval 5000 reais', {}], ['grupo Sram Force pago 8 mil', {}], ['tamanho errado 56', {}], ['tamanho 56 pode ser 54', {}], ['Quadro Trek remendado', {}], ['suspensão fox sem revisão', {}], ['medidor com bateria ruim', {}], ['medidor vendido', {}], ['rodas Mavic 34999990000', {}], ['rodas Roval 48k', {}],
    ['Grupo: Sram Rival AXS / rodas Zipp 303', { grupo: 'Grupo Sram Rival AXS', rodas: 'Rodas Zipp 303' }], ['acompanha medidor de potencia Quarq', { extra: 'Medidor de potência Quarq' }], ['freios shimano hidraulicos + rodas dt swiss 1600', { freios: 'Freios Shimano hidráulicos', rodas: 'Rodas DT Swiss 1600' }], ['Grupo Shimano GRX 2x11v, freio pegando', { grupo: 'Grupo Shimano GRX 2x11v' }]
  ].forEach(function (x) { var emOrdem = function (o) { return Object.keys(o).sort().map(function (k) { return k + ': ' + o[k]; }); }; igual('observação: ' + x[0], emOrdem(obs(x[0])), emOrdem(x[1])); });
  igual('o tamanho do cadastro vale mais que o das observações', obs('Tamanho 21', '4'), {});
  igual('suspensão da bike de trilha pelas observações', obs('Suspensão Fox 32 SC, tamanho 21', '4').garfo, 'Suspensão Fox 32 SC');
  var vale = function (t) { return Object.keys(abrir().vale({ obs: t })).join(); };
  [['Toda revisada, impecável e único dono.', '0,1,3'], ['nota Brasil; sem pedal; poucos km', '2,4,5'], ['não foi revisada', ''], ['Precisa ser toda revisada', ''], ['Único dono quer 48 mil', ''], ['quase impecável', ''], ['', '']].forEach(function (x) { igual('botões pelas observações: ' + x[0], vale(x[0]), x[1]); });
})();

// ---------------------------------------------------------------- promete link e não tem link
(function () {
  var f = abrir(), acha = function (t) { return f.semLink('Trek Madone\n' + t + '\nR$ 31500'); };
  ['Link para parcelamento', 'Link para parcelamento direto no site da loja:', 'link pagamento no cartão', 'Peça agora pelo link do site:'].slice(0, 3).forEach(function (t) { igual('promete e não tem: ' + t, acha(t), t); });
  ['Link para parcelamento na bio', 'Link de pagamento no direct', 'Chama no whats que mandamos o link de parcelamento', 'Peça o link de parcelamento', 'Comente que mandamos o link para parcelar', 'Grupo Shimano Link Glide', 'Parcelamos em 12x no cartão', ''].forEach(function (t) { igual('não promete: ' + t, acha(t), ''); });
  ['https://cairospecialbikes.com.br/x', 'www.loja.com/x', 'cairospecialbikes.com.br'].forEach(function (u) { igual('tem o endereço: ' + u, acha('Link para parcelamento:\n' + u), ''); });
})();

// ---------------------------------------------------------------- texto colado tudo junto volta ao formato da loja
(function () {
  var f = abrir(), org = f.organizar, so = function (t) { return t.replace(/[\s\-\u2013\u2014|\u2022\u00b7*,;\/]/g, ''); };
  [['Diverge', DIVERGE], ['SystemSix', SYSTEMSIX]].forEach(function (x) {
    [['já separado', x[1]], ['numa linha só', x[1].replace(/\n+/g, ' ')], ['grudado, sem espaço nenhum', x[1].replace(/\n+/g, '')], ['sem as linhas em branco', x[1].replace(/\n+/g, '\n')], ['com traço entre as partes', x[1].replace(/\n+/g, ' - ')], ['com barra entre as partes', x[1].replace(/\n+/g, ' | ')], ['com espaço a mais', x[1].replace(/\n+/g, '  \u00a0 ')]]
      .forEach(function (v) { var o = org(v[1]); igual(x[0] + ' ' + v[0], o === x[1] ? 'igual' : o, 'igual'); igual(x[0] + ' ' + v[0] + ', de novo', org(o) === o, true); });
  });
  [['minúsculas', 'bicicleta trek madone sl6 tamanho 56 ano 2020 quadro de carbono grupo shimano ultegra freios a disco rodas bontrager de carbono pneus novos selim bontrager r$ 25000', 'bicicleta trek madone sl6\n\ntamanho 56\nano 2020\nquadro de carbono\ngrupo shimano ultegra\nfreios a disco\nrodas bontrager de carbono\npneus novos\nselim bontrager\n\nr$ 25000'],
    ['emoji em cada linha', '🚲 Bicicleta Scott Addict ✅ Tamanho 54 ✅ Ano 2021 ✅ Grupo Shimano 105 ✅ Freios a disco 💰 R$ 17.900', '🚲 Bicicleta Scott Addict\n\n✅ Tamanho 54\n✅ Ano 2021\n✅ Grupo Shimano 105\n✅ Freios a disco\n\n💰 R$ 17.900'],
    ['vírgulas e parcela', 'Bicicleta Audax Tamanho 19, Ano 2020, Grupo Shimano SLX, Freios Shimano, Rodas Audax, R$ 9.900 ou 12x de R$ 990 sem juros.', 'Bicicleta Audax\n\nTamanho 19\nAno 2020\nGrupo Shimano SLX\nFreios Shimano\nRodas Audax\n\nR$ 9.900 ou 12x de R$ 990 sem juros.'],
    ['dois-pontos e hashtags', 'Bicicleta Oggi 7.4 Tamanho: 17 Grupo: Shimano Deore CASSETE: 11-51D Canote: retrátil R$ 8.900 #oggi #mtb', 'Bicicleta Oggi 7.4\n\nTamanho: 17\nGrupo: Shimano Deore\nCASSETE: 11-51D\nCanote: retrátil\n\nR$ 8.900\n\n#oggi #mtb'],
    ['peça que é marca', 'Bicicleta Cervélo P5 Tamanho 54 Pedivela Rotor 170 mm Guidão, mesa e canote Cervélo Selim ISM R$ 50000', 'Bicicleta Cervélo P5\n\nTamanho 54\nPedivela Rotor 170 mm\nGuidão, mesa e canote Cervélo\nSelim ISM\n\nR$ 50000']
  ].forEach(function (x) { igual('separa: ' + x[0], org(x[1]), x[2]); igual('sem perder nada: ' + x[0], so(org(x[1])), so(x[1])); });
  // texto corrido, curiosidade, texto curto e coisa estranha não mudam
  ['Dica: na chuva, encoste de leve no freio um pouco antes. Isso enxuga o aro. Rodas de carbono pedem pastilha própria, e o grupo não muda nada disso.', 'O melhor custo-benefício em carbono. Unidade ano 2022, totalmente revisada (Pastilhas de freio novas, discos novos). Equipada com grupo Shimano SLX de 12 velocidades e aros prontos para Tubeless.',
    'Bicicleta Trek Madone\nR$ 20000', 'Bicicleta Trek Madone Tamanho 54', '', '\n\n', '🔥🔥🔥', 'R$', '((((((', 'Tamanho Tamanho Tamanho Tamanho', 'a '.repeat(1000), 'Rodas'].forEach(function (t, i) { igual('fica como está ' + i, org(t), t); });
  var a = abrir(), junto = DIVERGE.replace(/\n+/g, ' '); a.el('postBike').value = '1'; a.el('postLegenda').value = junto; a.mudou(); a.POST.leu = junto;
  igual('o botão aparece quando há o que separar', a.el('postSeparar').classes.oculto, false);
  igual('separou', [a.separar(), a.el('postLegenda').value === DIVERGE, a.el('postPreco').value, a.POST.leu === DIVERGE, a.el('postSeparar').classes.oculto], [true, true, '17.900', true, true]);
  a.desfaz(); igual('desfazer põe de volta o que foi colado', [a.el('postLegenda').value === junto, a.POST.leu === junto], [true, true]);
  a.separar(); a.el('postLegenda').value += ' x'; a.desfaz(); igual('desfazer não apaga o que foi escrito depois', a.el('postLegenda').value, DIVERGE + ' x');
})();

// ---------------------------------------------------------------- o que a descrição não diz, e o link do site
(function () {
  function com(id, t, o) { var a = abrir(), k; a.el('postBike').value = id; for (k in o || {}) a.POST[k] = o[k]; a.el('postPreco').value = String(ITENS.filter(function (r) { return r.id === id; })[0].valor); a.el('postLegenda').value = t; a.mudou(); return a; }
  function falta(id, t, campos, o) { var a = com(id, t, o), k; for (k in campos || {}) a.campo(k).value = campos[k]; return a.falta1().map(function (x) { return x[0]; }).join(); }
  var L = '\nhttps://cairospecialbikes.com.br/products/x';
  igual('texto vazio não cobra nada', falta('2', ''), '');
  igual('só o nome: falta tudo', falta('2', 'Bicicleta Cannondale Systemsix'), 'preco,tamanho,ano,nota,link');
  igual('completo não cobra nada', falta('2', 'Systemsix\nAno 2021\nTamanho 58\nNota Brasil\nR$ 53900' + L), '');
  igual('bike sem página no site não segura o post', com('2', 'Systemsix\nAno 2021\nTamanho 58\nNota Brasil\nR$ 53900').segura().length, 0);
  igual('sem preço segura o post', com('2', 'Systemsix\nAno 2021\nTamanho 58\nNota Brasil').segura().map(function (x) { return x[0]; }).join(), 'preco');
  igual('o rodapé da loja não conta como link', falta('2', 'Systemsix\nAno 2021\nTamanho 58\nNota Brasil\nR$ 53900\n\n' + RODAPE), 'link');
  igual('peça avulsa não tem tamanho nem ano', falta('6', 'Rodas Roval\nR$ 8500'), 'nota,link');
  igual('N/A no campo não é cobrado', falta('2', 'Systemsix\nR$ 53900\nnota' + L, { tamanho: 'N/A', ano: 'N/A' }), '');
  igual('tamanho dito sem a palavra', falta('2', 'Systemsix 58 cm\n2021\nR$ 53900\nNF' + L, { tamanho: '58 cm' }), '');
  igual('preço não vira ano', falta('2', 'Systemsix\nTam 58\nR$ 2021\nNF' + L).indexOf('ano') >= 0, true);
  ['nota Brasil', 'Nota fiscal', 'com NF', 'NF-e', 'Sem nota'].forEach(function (n) { igual('fala da nota: ' + n, falta('6', 'Rodas\nR$ 8500\n' + n + L), ''); });
  ['estado nota 10', 'conforto', 'notavel'].forEach(function (n) { igual('não fala da nota: ' + n, falta('6', 'Rodas\nR$ 8500\n' + n + L), 'nota'); });
  igual('o site vai antes: o link não falta', falta('6', 'Rodas\nR$ 8500\nNF', {}, { redes: ['instagram'], direto: ['site'] }), '');
  igual('só o site, sem rede: falta', falta('6', 'Rodas\nR$ 8500\nNF', {}, { redes: [], direto: ['site'] }), 'link');
  var a = com('2', 'Bicicleta Systemsix\n\nGrupo Dura-Ace\nRodas de carbono\n\n' + RODAPE), i;
  a.POST.link = 'https://cairospecialbikes.com.br/products/s'; a.campo('tamanho').value = '58 cm'; a.campo('ano').value = '2021';
  for (i = 0; i < 9 && a.falta1().length; i++) a.incluir(a.falta1()[0]);
  igual('tocando em tudo, o texto fica como a loja escreve', a.el('postLegenda').value, 'Bicicleta Systemsix\n\nAno 2021\nTamanho 58 cm\nNota Brasil\nGrupo Dura-Ace\nRodas de carbono\n\nR$ 53900\n\nLink para parcelamento direto no site da loja:\nhttps://cairospecialbikes.com.br/products/s\n\n' + RODAPE);
  var c = a.comLink, F = 'Link para parcelamento direto no site da loja:\n', N = 'https://cairospecialbikes.com.br/products/nova';
  [['sem nada: bloco no fim', 'Bike\nR$ 1', 'Bike\nR$ 1\n\n' + F + N],
   ['antes do rodapé', 'Bike\n\n' + RODAPE, 'Bike\n\n' + F + N + '\n\n' + RODAPE],
   ['antes das hashtags', 'Bike\n\n#bike #speed', 'Bike\n\n' + F + N + '\n\n#bike #speed'],
   ['embaixo da frase que prometia', 'Bike\n\nLink para parcelamento:\n\n' + RODAPE, 'Bike\n\nLink para parcelamento:\n' + N + '\n\n' + RODAPE],
   ['troca o antigo', 'Bike\nhttps://www.cairospecialbikes.com.br/collections/a/products/velha?variant=12&x=1.\nfim', 'Bike\n' + N + '.\nfim'],
   ['troca o início do site', 'Link:\nwww.cairospecialbikes.com.br\nfim', 'Link:\n' + N + '\nfim'],
   ['link de outro lugar fica', 'Bike\nhttps://mpago.la/abc', 'Bike\nhttps://mpago.la/abc']].forEach(function (x) { igual('link: ' + x[0], c(x[1], N), x[2]); igual('link de novo: ' + x[0], c(c(x[1], N), N), x[2]); });
  igual('link com cifrão não estraga o texto', c('Bike', 'a$&b').indexOf('a$&b') > 0, true);
  a = com('6', 'x'.repeat(2150) + '\nR$ 8500', { redes: ['instagram'], direto: ['site'], foto: {} });
  igual('com o link passa do limite: avisa antes', /passa do limite/.test((a.falta() || [''])[0]), true);
})();

if (erros.length) { console.error(erros.join('\n')); console.error(erros.length + ' falharam, ' + certos + ' passaram'); process.exit(1); }
console.log(certos + ' conferências da descrição passaram');
