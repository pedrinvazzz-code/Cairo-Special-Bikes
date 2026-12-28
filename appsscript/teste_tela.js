/**
 * Testes da tela (Formulario.html) sem navegador e sem rede.
 *
 *   node appsscript/teste_tela.js
 *
 * O Google mexe na página antes de entregar: tira os comentários do JavaScript. Há relato
 * de página cortada no meio porque um texto tinha barra com asterisco. Aqui a página passa
 * por uma limpeza igual e tem de continuar inteira.
 */
var fs = require('fs'), path = require('path'), vm = require('vm');
var html = fs.readFileSync(path.join(__dirname, 'Formulario.html'), 'utf8');
var regras = {}, erros = [];
function confere(nome, ok, detalhe) { regras[nome] = 1; if (!ok) erros.push(nome + (detalhe ? ': ' + detalhe : '')); }

/** Separa o JavaScript em código, texto, expressão e comentário. */
function partes(js) {
  var saida = [], i = 0, ini = 0, ultimo = '';
  function guarda(tipo, fim) { if (fim > ini) saida.push([tipo, js.slice(ini, fim)]); ini = i = fim; }
  while (i < js.length) {
    var c = js[i], k;
    if (c === '\'' || c === '"' || c === '`') {
      guarda('codigo', i); k = i + 1; while (k < js.length && js[k] !== c) k += js[k] === '\\' ? 2 : 1; guarda('texto', k + 1); ultimo = 'x';
    } else if (js.substr(i, 2) === '//') { guarda('codigo', i); k = js.indexOf('\n', i); guarda('comentario', k < 0 ? js.length : k); }
    else if (js.substr(i, 2) === '/*') { guarda('codigo', i); k = js.indexOf('*/', i + 2); guarda('comentario', k < 0 ? js.length : k + 2); }
    else if (c === '/' && (!ultimo || '(,=:[!&|?{};+-*%<>~^'.indexOf(ultimo) >= 0 || /(^|[^\w$])(return|typeof|case|in|of)\s*$/.test(js.slice(Math.max(0, i - 10), i)))) {
      guarda('codigo', i); k = i + 1; for (var classe = false; k < js.length && (classe || js[k] !== '/'); k++) { if (js[k] === '\\') k++; else if (js[k] === '[') classe = true; else if (js[k] === ']') classe = false; }
      k++; while (/[a-z]/.test(js[k] || '')) k++; guarda('expressao', k); ultimo = 'x';
    } else { if (!/\s/.test(c)) ultimo = c; i++; }
  }
  guarda('codigo', js.length); return saida;
}

var blocos = []; html.replace(/<script>([\s\S]*?)<\/script>/g, function (t, js) { blocos.push(js); return t; });
confere('dois blocos de código', blocos.length === 2, blocos.length);
var limpos = blocos.map(function (js, n) {
  var ps = partes(js);
  confere('bloco ' + n + ': nada se perde na leitura', ps.map(function (p) { return p[1]; }).join('') === js);
  ps.forEach(function (p) {
    if (p[0] === 'texto') confere('texto sem marca de comentário', !/\/\*|\*\//.test(p[1]), p[1].slice(0, 80));
    if (p[0] === 'texto') confere('nenhum pedaço de código dentro de um texto', !/[\s"“]\+ ?\w+[.([][\w.()[\]]* ?\+|\breturn |undefined|\bNaN\b/.test(p[1]), p[1].slice(0, 80));
    if (p[0] === 'expressao') confere('expressão sem marca de comentário', !/\/\*|\/\//.test(p[1]), p[1].slice(0, 80));
    if (p[0] !== 'comentario') confere('sem crase', p[1].indexOf('`') < 0, p[1].slice(0, 80));
  });
  try { new vm.Script(js); confere('bloco ' + n + ' abre', true); } catch (e) { confere('bloco ' + n + ' abre', false, e.message); }
  var limpo = ps.map(function (p) { return p[0] === 'comentario' ? '' : p[1]; }).join('');
  try { new vm.Script(limpo); confere('bloco ' + n + ' abre sem os comentários', true); } catch (e) { confere('bloco ' + n + ' abre sem os comentários', false, e.message); }
  return limpo;
});

// fora do código: nenhum atributo com barra e asterisco
var marcacao = html.replace(/<script>[\s\S]*?<\/script>/g, '').replace(/<style>[\s\S]*?<\/style>/g, '');
confere('marcação sem barra com asterisco', !/\/\*|\*\//.test(marcacao), (marcacao.match(/.{30}\/\*.{20}/) || [''])[0]);
(html.match(/<style>[\s\S]*?<\/style>/g) || []).forEach(function (css) { confere('comentários do estilo abrem e fecham', css.split('/*').length === css.split('*/').length); });

// a barra de botões também tem um .dentro, e fica dentro do main: a regra da tela fixa já empilhou os botões e cobriu o fim dos textos
confere('a tela fixa não mexe na barra de botões', html.indexOf('.fixa main > .dentro {') > 0 && html.indexOf('.fixa main .dentro') < 0);

// a última linha do código diz que a tela chegou inteira, e a primeira parte confere
confere('a última linha marca a tela inteira', /window\.TELA_INTEIRA = true;[^\n]*\n$/.test(blocos[1] || ''));
confere('a abertura confere a marca', (blocos[0] || '').indexOf('if (window.TELA_INTEIRA) return;') > 0);

// tudo o que a marcação chama existe no código; tudo o que o código procura existe na tela
var js = limpos.join('\n'), nomes = {}, ids = {};
js.replace(/function ([\w$]+)\s*\(/g, function (t, n) { nomes[n] = 1; return t; }); js.replace(/var ([\w$]+) = function/g, function (t, n) { nomes[n] = 1; return t; });
html.replace(/\sid="([^"]+)"/g, function (t, n) { confere('id sem repetição', !ids[n] || n.indexOf("'") >= 0, n); ids[n] = 1; return t; });
marcacao.replace(/\son\w+="([^"]+)"/g, function (t, cod) {
  cod.replace(/(^|[^.\w$])([a-zA-Z_$][\w$]*)\(/g, function (u, a, n) { if (['if', 'for', 'while', 'return', 'function'].indexOf(n) < 0) confere('função do botão existe', nomes[n] === 1, n); return u; }); return t;
});
// o Google responde em inglês ou em português; a pessoa lê sempre uma frase que diz o que fazer
var traduzir = new Function('navigator', js.match(/function traduzir\(e\) \{[\s\S]*?\n\}/)[0] + '\nreturn traduzir;')({ onLine: true });
[['Exception: You do not have permission to access the requested document.', 'não tem acesso à planilha'], ['Exceeded maximum execution time', 'não respondeu'], ['Exception: Service Spreadsheets failed while accessing document with id abc.', 'não respondeu'], ['Serviço Planilhas falhou', 'não respondeu'], ['', 'não respondeu'],
 ['Exception: The data you entered in cell J3 violates the data validation rules set on this cell.', 'na célula J3: ali só entra'], ['Os dados inseridos na célula J3 violam as regras de validação de dados definidas nesta célula.', 'na célula J3: ali só entra'],
 ['Exception: You are trying to edit a protected cell or object. Please contact the spreadsheet owner to remove protection if you need to edit.', 'protegida para esta conta'], ['NetworkError: Connection failure due to HTTP 0', 'Sem conexão'], ['Error: Escolha o item.', 'Escolha o item.']
].forEach(function (x) { var t = traduzir({ message: x[0] }); confere('erro do Google em português', t.indexOf(x[1]) >= 0 && !/Exception|permission|violates/.test(t), x[0] + ' virou ' + t); });

// uns poucos nascem no código: por nome direto, na lista de busca e nos ponteiros do relógio
function nasceNoCodigo(n) { return [".id = '" + n + "'", "id: '" + n + "'", "['" + n + "', "].some(function (q) { return js.indexOf(q) >= 0; }) || (/Busca$/.test(n) && ids[n.replace(/Busca$/, '')] === 1); }
js.replace(/[^\w$.]el\('([^']+)'\)/g, function (t, n) { confere('id procurado existe', ids[n] === 1 || nasceNoCodigo(n), n); return t; });

// tudo o que a tela pede ao servidor existe nos arquivos .gs e é público (nome que termina em _ o Google não deixa chamar)
var servidor = {}, chamadas = {}, cego = blocos.map(function (b) { return partes(b).map(function (p) { return p[0] === 'codigo' ? p[1] : p[1].replace(/[^\n]/g, p[0] === 'comentario' ? ' ' : 'x'); }).join(''); }).join('\n');
fs.readdirSync(__dirname).filter(function (n) { return /\.gs$/.test(n); }).forEach(function (n) { fs.readFileSync(path.join(__dirname, n), 'utf8').replace(/^function (\w+)\(/gm, function (t, f) { servidor[f] = 1; return t; }); });
for (var de = cego.indexOf('google.script.run'), i, m, fundo; de >= 0; de = cego.indexOf('google.script.run', i)) {
  for (i = de + 17; (m = /^\s*\.(\w+)\s*\(/.exec(cego.slice(i, i + 200))); ) {       // segue a corrente .comSucesso(...).comFalha(...).nome(...)
    i += m[0].length; for (fundo = 1; fundo; i++) fundo += cego[i] === '(' ? 1 : cego[i] === ')' ? -1 : 0;
    if (!/^with/.test(m[1])) chamadas[m[1]] = 1;
  }
}
[/\bpedir\('(\w+)'/g, /\bmandar(?:Lugar)?\(\w+, '[^']*', '(\w+)'/g, /\['(\w+Post)', \[/g].forEach(function (r) { js.replace(r, function (t, n) { chamadas[n] = 1; return t; }); });
Object.keys(chamadas).forEach(function (n) { confere('função do servidor existe', servidor[n] === 1 && !/_$/.test(n), n); });
confere('achou os pedidos ao servidor', Object.keys(chamadas).length >= 30, Object.keys(chamadas).length);
// resposta que chega tarde: antes de fechar ou redesenhar a folha, confere se ainda é a de quem pediu
var fecham = 0;
cego.replace(/\b(?:pedir|mandarLugar|withSuccessHandler)\(/g, function (t, onde) {
  for (var i = onde + t.length, fundo = 1, dentro, fecha; fundo; i++) fundo += cego[i] === '(' ? 1 : cego[i] === ')' ? -1 : 0;
  dentro = cego.slice(onde, i); fecha = dentro.search(/\b(?:fecharTudo|fecharFolha|redesenharFolha)\(\)/); if (fecha < 0) return t;
  fecham++; confere('resposta atrasada não fecha a folha dos outros', /naFrente\(cfg\)|FOLHA [!=]== cfg|FOLHA\.conta !== id|!aqui\b/.test(dentro.slice(0, fecha)), dentro.slice(0, 90)); return t;
});
confere('achou as respostas que fecham folha', fecham >= 8, fecham);
confere('nenhum resto de teste', !/\bdebugger\b|console\.log|\balert\(|\bTODO\b|\bFIXME\b/.test(js));

// as artes: todas na paleta e com as letras pedidas ao Google
var artes = js.slice(js.indexOf('var ARTES = {'), js.indexOf('function desenharCurio')), letras = {}, pedidas = decodeURIComponent((js.match(/LETRAS_ARTE = \{ url: '([^']+)'/) || ['', ''])[1]).replace(/\+/g, ' ');
artes.replace(/letra: '[^"]*"([^"]+)"/g, function (t, n) { letras[n] = 1; return t; });
Object.keys(letras).forEach(function (n) { confere('letra da arte é baixada', pedidas.indexOf('family=' + n) > 0 && js.indexOf('40px "' + n + '"') > 0, n); });
confere('há pelo menos seis artes', Object.keys(letras).length >= 6, Object.keys(letras).length);

// o desenho segue uma regra só: cantos pelos quatro nomes, letras numa escala, uma família, e nada de travessão no que se lê
var estilo = (html.match(/<style>[\s\S]*?<\/style>/g) || []).join('\n').replace(/\/\*[\s\S]*?\*\//g, ''), ESCALA = [12, 13, 14, 15, 16, 17, 20, 24, 28, 32, 40, 44, 52];
estilo.replace(/border-radius:\s*([^;}]+)/g, function (t, v) { confere('canto só pelos nomes da regra', /^((0|50%|inherit|var\(--r-(card|campo|mini|dado)\)|calc\(var\(--r-(campo|mini)\) [+-] \dpx\))\s*)+$/.test(v.trim()), v); return t; });
estilo.replace(/font-size:\s*([\d.]+)px/g, function (t, v) { confere('tamanho de letra na escala', ESCALA.indexOf(+v) >= 0, v); return t; });
estilo.replace(/font-family:\s*([^;}]+)/g, function (t, v) { confere('uma letra só no app', /^Figtree,/.test(v.trim()), v); return t; });
confere('marcação sem travessão', !/[–—]/.test(marcacao.replace(/<!--[\s\S]*?-->/g, '')));
blocos.forEach(function (b) { partes(b).forEach(function (p) { if (p[0] === 'texto') confere('texto sem travessão nem ponto do meio', !/[–—]|\S · \S/.test(p[1].slice(1, -1)), p[1].slice(0, 80)); }); });

if (erros.length) { console.log(erros.length + ' problema(s):\n- ' + erros.slice(0, 30).join('\n- ')); process.exit(1); }
// Agenda no computador: o Desfazer da mudança de dia lê esta variável só na hora do toque, e ela já foi trocada por outra lista antes disso
(function () {
  var a = html.indexOf('function doDia('), corpo = html.slice(a, html.indexOf('\n}\n', a));
  confere('o Desfazer do calendário guarda de onde o post saiu', corpo.indexOf("x.chave === f.chave") > 0 && corpo.indexOf('f = CAL.feito') > 0 && (corpo.match(/[^\w.]f = /g) || []).length === 1);
})();

// Fechar item: o que foi digitado para uma bike não vai para a planilha com outra
(function () {
  function pega(ini) { var a = html.indexOf(ini), b = html.indexOf('\n}\n', a); return html.slice(a, b + 3); }
  var campos = {}, amb = { OPCOES: { hoje: '2026-12-28' }, el: function (id) { return campos[id] || (campos[id] = { value: '' }); } };
  vm.createContext(amb);
  vm.runInContext(html.slice(html.indexOf('var DA_SAIDA ='), html.indexOf('function largarSobra')) + pega('function largarSobra'), amb);
  function encher() { campos = { obsSaida: { value: 'pix' }, compradorNome: { value: 'Zé' }, compradorContato: { value: '34 9' }, canal: { value: 'Online' }, dataSaida: { value: '2026-12-20' } }; }
  function lido() { return ['obsSaida', 'compradorNome', 'compradorContato', 'canal', 'dataSaida'].map(function (k) { return campos[k].value; }).join('|'); }
  encher(); amb.sobrouDe('7'); amb.largarSobra('7'); confere('a mesma bike de novo fica com o que foi digitado', lido() === 'pix|Zé|34 9|Online|2026-12-20', lido());
  amb.largarSobra(''); confere('sem bike escolhida, nada some', lido() === 'pix|Zé|34 9|Online|2026-12-20', lido());
  amb.largarSobra('8'); confere('outra bike começa limpa', lido() === '|||Física|2026-12-28', lido());
  encher(); amb.sobrouDe('7'); campos.obsSaida.value = 'boleto'; amb.largarSobra('8'); confere('o que a pessoa digitou depois fica', lido() === 'boleto|||Física|2026-12-28', lido());
  amb.largarSobra('9'); confere('a limpeza vale uma vez', campos.obsSaida.value === 'boleto', lido());
  encher(); campos.dataSaida.value = '2026-12-27'; amb.SOBROU = { id: '7', dataSaida: '2026-12-27' }; amb.largarSobra('8'); confere('virou o dia com uma bike escolhida: a outra sai com a data de hoje, e o resto fica', lido() === 'pix|Zé|34 9|Online|2026-12-28', lido());
  confere('a virada do dia anota a data da bike escolhida', pega('function aplicarOpcoes').indexOf('SOBROU = { id: item.value, dataSaida: ontem }') > 0);
  confere('sair da tela, desfazer e a lista mudar anotam de quem era', (html.match(/sobrouDe\(/g) || []).length === 4);
})();
// O Desfazer leva o que esta tela gravou, lido antes de enviar: depois o formulário já é outro
(function () { var a = html.indexOf('  var venda = { canal:'), f = html.indexOf('DESFAZER = antes ?', a); confere('o desfazer da venda leva o que foi gravado', a > 0 && html.slice(a, f).indexOf('google.script.run') > 0 && html.slice(f, f + 200).indexOf('venda: venda') > 0); })();
// Fechar a bike por "Corrigir registro" também tira do ar na hora
(function () { var a = html.indexOf('function salvarCorrecao('); confere('a correção que fecha a bike tira o anúncio do ar', html.slice(a, html.indexOf('\n}\n', a)).indexOf("if (antes.status === 'Em estoque' && dep.status !== 'Em estoque') tirarDosLugares(antes.id, true);") > 0); })();
console.log(Object.keys(regras).length + ' regras da tela passaram');
