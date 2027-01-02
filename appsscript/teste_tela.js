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
var traduzir = new Function('navigator', js.match(/function semEndereco\(t\) \{.*\}/)[0] + js.match(/function traduzir\(e\) \{[\s\S]*?\n\}/)[0] + '\nreturn traduzir;')({ onLine: true });
[['Exception: You do not have permission to access the requested document.', 'não tem acesso à planilha'], ['Exceeded maximum execution time', 'não respondeu'], ['Exception: Service Spreadsheets failed while accessing document with id abc.', 'não respondeu'], ['Serviço Planilhas falhou', 'não respondeu'], ['', 'não respondeu'],
 ['Exception: The data you entered in cell J3 violates the data validation rules set on this cell.', 'na célula J3. Escolha uma opção'], ['Os dados inseridos na célula J3 violam as regras de validação de dados definidas nesta célula.', 'na célula J3. Escolha uma opção'],
 ['Exception: You are trying to edit a protected cell or object. Please contact the spreadsheet owner to remove protection if you need to edit.', 'Área protegida da planilha. Solicite acesso ao proprietário da planilha'], ['NetworkError: Connection failure due to HTTP 0', 'Sem conexão'], ['Error: Selecione o item.', 'Selecione o item.'],
 ['Exception: Address unavailable: https://abc.supabase.co/storage/v1/object/posts/x/1.jpg', 'O serviço não respondeu'], ['Exception: Address unavailable', 'O serviço não respondeu'], ['As fotos novas foram adicionadas, mas as antigas não foram removidas. Tente novamente em um minuto. Timeout: https://loja.myshopify.com/admin/api', 'não foram removidas. Tente novamente em um minuto. O serviço não respondeu'], ['DNS error: https://api.mercadolibre.com/items/1', 'O serviço não respondeu']
].forEach(function (x) { var t = traduzir({ message: x[0] }); confere('erro do Google em português', t.indexOf(x[1]) >= 0 && !/Exception|permission|violates|https?:|unavailable|Timeout|DNS/.test(t), x[0] + ' virou ' + t); });

// Google lento, caído ou com a resposta perdida: a tela diz, deixa tentar de novo e não repete o que já foi gravado
(function () {
  // toda leitura que falha oferece o botão; sem ele a pessoa só sai da tela fechando o app
  ['lerAgenda', 'lerAnuncios'].forEach(function (f) { confere(f + ': resposta atrasada não passa por cima da nova', new RegExp('function ' + f + '\\([\\s\\S]{0,1500}?leitura').test(js)); });
  confere('a leitura que falha oferece tentar de novo em cada tela', (js.match(/naoVeio\(/g) || []).length >= 7, (js.match(/naoVeio\(/g) || []).length);
  confere('nenhuma foto é enviada sem conferir se a anterior chegou', (js.match(/pedir\('salvarFotosDaBike'/g) || []).length === 1);
  // o envio de fotos com a resposta perdida, passo a passo
  var corpo = js.match(/var ENVIOS = \{\};[\s\S]*?\n\}/)[0];
  function ensaio(rede, vezes, foto) {
    var foi = [], guardadas = {}, deu = [];
    function pedir(nome, d, ok, falha) {
      var r = rede.shift() || 'ok';
      if (nome === 'fichaDaBike') return r === 'ok' ? ok({ fotos: Object.keys(guardadas) }) : falha(new Error('NetworkError: HTTP 0'));
      foi.push(d[0].chave); if (r === 'recusa') return falha(new Error('Cabem 12 fotos por bike.'));
      if (r !== 'cai') guardadas['posts/item-1-' + d[0].chave + '/1.jpg'] = 1;
      if (r === 'ok') ok({ fotos: Object.keys(guardadas) }); else falha(new Error('NetworkError: HTTP 0'));
    }
    var subir = new Function('pedir', 'semCabecalho', corpo + '\nreturn subirFotos;')(pedir, String);
    for (var i = 0; i < vezes; i++) subir('1', 'chave-' + i, [foto && i ? foto : 'A'], function () { deu.push('salva'); }, function () { deu.push('falhou'); });
    return [deu.join(), Object.keys(guardadas).length].join(' ');
  }
  [['resposta perdida e a ficha responde: conta como salva', ['perde', 'ok'], 1, '', 'salva 1'], ['resposta perdida e a ficha também cai: escolher a mesma foto não duplica', ['perde', 'cai', 'ok'], 2, '', 'falhou,salva 1'],
   ['não gravou: diz que falhou, e a segunda vez salva', ['cai', 'ok', 'ok'], 2, '', 'falhou,salva 1'], ['recusa do servidor não é tratada como queda', ['recusa'], 1, '', 'falhou 0'],
   ['outra foto depois da queda é outra foto', ['perde', 'cai', 'ok'], 2, 'B', 'falhou,salva 2'], ['a mesma foto de propósito, com a rede boa, entra duas vezes', ['ok', 'ok'], 2, '', 'salva,salva 2']
  ].forEach(function (x) { var r = ensaio(x[1], x[2], x[3]); confere(x[0], r === x[4], r); });
})();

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
// o registro de erros só aparece em Configurações, e todo pedido ao servidor diz o nome do que está fazendo
(function () {
  var menu = html.slice(html.indexOf('id="menu"'), html.indexOf('id="veu"')), config = html.indexOf('id="cfgGeral"'), linha = html.indexOf('id="cfgErros"');
  confere('registro de erros só em Configurações', html.split('abrirErros()"').length === 2 && linha > config && linha < html.indexOf('class="versao"') && !/desenharInicio[\s\S]{0,4000}ERROS/.test(html));
  confere('todo pedido tem nome para o registro', !/servidor\((0|PRAZO\.\w+)?\)/.test(blocos[1].replace(/function servidor\([^)]*\)/, '')));
})();
// a foto do número de série não pode ir para capa nem anúncio
confere('número de série fora da capa e do anúncio', /function capaDe\(r\) \{[^\n]*ehSerie/.test(html) && /function fotosDeAnuncio\(x\) \{[^\n]*!ehSerie/.test(html));
(function () {
  var c = {}, a = blocos[1].match(/function ehSerie\(u\) \{.*\}/)[0]; vm.runInNewContext(a + ';r = [ehSerie("https://x/posts/item-7-abc-serie3/3.jpg"), ehSerie("https://x/posts/item-7-abc-serie3/2.jpg"), ehSerie("https://x/posts/item-7-abc/3.jpg"), ehSerie("")]', c);
  confere('marca do número de série', String(c.r) === 'true,false,false,false', String(c.r));
})();
(function () { var a = html.indexOf('  var venda = { canal:'), f = html.indexOf('DESFAZER = antes ?', a); confere('o desfazer da venda leva o que foi gravado', a > 0 && html.slice(a, f).indexOf("  servidor(0, 'registrarSaida')") > 0 && html.slice(f, f + 200).indexOf('venda: venda') > 0); })();
// Fechar a bike por "Corrigir registro" também tira do ar na hora
(function () { var a = html.indexOf('function salvarCorrecao('); confere('a correção que fecha a bike tira o anúncio do ar', html.slice(a, html.indexOf('\n}\n', a)).indexOf("if (antes.status === 'Em estoque' && dep.status !== 'Em estoque') tirarDosLugares(antes.id, true, antes.valor);") > 0); })();
// Clientes: junta quem deixou bike com quem comprou só quando dá para ter certeza
(function () {
  function pega(cab) { var a = html.indexOf(cab); return html.slice(a, html.indexOf('\n}\n', a) + 3); }
  function linha(cab) { var a = html.indexOf(cab); return html.slice(a, html.indexOf('\n', a)); }
  function b(id, donoId, dono, status, item) { return { id: id, donoId: donoId, dono: dono, status: status, item: item || 'Bike ' + id, valor: 1000, dias: 3, entrada: '2026-10-01', saida: status === 'Em estoque' ? '' : '2026-11-0' + id }; }
  var amb = { OPCOES: { donos: [{ id: '1', nome: 'Beatriz Almeida' }, { id: '2', nome: 'Caio Barbosa' }, { id: '3', nome: 'Zé' }, { id: '4', nome: 'José Lima' }, { id: '5', nome: 'jose  lima' }] },
    REGISTROS: [b('1', '1', 'Beatriz Almeida', 'Vendido', 'Trek Domane'), b('2', '2', 'Caio Barbosa', 'Vendido'), b('3', '', 'BEATRIZ ALMEIDA ', 'Em estoque'), b('4', '2', 'Caio Barbosa', 'Vendido'), b('5', '9', 'Fora Daqui', 'Em estoque'), b('6', '', '', 'Vendido'), b('7', '2', 'Caio Barbosa', 'Vendido'), b('8', '3', 'Zé', 'Vendido')] };
  amb.registro = function (id) { return amb.REGISTROS.filter(function (r) { return r.id === String(id); })[0]; };
  vm.createContext(amb);
  vm.runInContext(['var CLI = {', 'function nomeLimpo('].map(linha).concat(['function sem(', 'function telefoneLimpo('].map(function (c) { var l = linha(c); return /\}\s*$/.test(l) ? l : pega(c); }), ['function telefoneBR(', 'function juntarClientes(', 'function achadoPor('].map(pega)).join('\n'), amb);
  function ver(compradores, donos) { amb.CLI.dados = { donos: donos || [{ id: '1', contato: '34999990000', cidade: 'Uberlândia' }], compradores: compradores }; return amb.juntarClientes(); }
  function quem(xs, nome) { return xs.filter(function (c) { return c.nome === nome; }); }
  function n(xs) { return xs.map(function (c) { return c.nome + ':' + c.itens.length + '/' + c.compras.length; }).sort().join(' '); }
  var x = ver([]);
  confere('cada dono é uma pessoa, e a linha sem número vai pelo nome', n(x) === 'Beatriz Almeida:2/0 Caio Barbosa:3/0 Fora Daqui:1/0 José Lima:0/0 Zé:1/0 jose  lima:0/0', n(x));
  confere('dono fora da aba Proprietários também aparece', quem(x, 'Fora Daqui')[0].naPlanilha === false);
  x = ver([{ bike: '2', nome: 'Beatriz', contato: '(34) 99999-0000' }]); confere('mesmo telefone e mesmo primeiro nome: é a mesma pessoa', quem(x, 'Beatriz Almeida')[0].compras.length === 1, n(x));
  x = ver([{ bike: '2', nome: 'Marcos', contato: '34999990000' }]); confere('mesmo telefone com outro nome fica separado', quem(x, 'Marcos').length === 1 && !quem(x, 'Beatriz Almeida')[0].compras.length, n(x));
  x = ver([{ bike: '2', nome: 'beatriz  almeida', contato: '' }]); confere('nome completo igual, sem telefone: junta', quem(x, 'Beatriz Almeida')[0].compras.length === 1, n(x));
  x = ver([{ bike: '2', nome: 'Beatriz Almeida', contato: '34911112222' }]); confere('nome igual com outro telefone fica separado', quem(x, 'Beatriz Almeida').length === 2, n(x));
  x = ver([{ bike: '2', nome: 'Zé', contato: '' }]); confere('só o primeiro nome não basta', quem(x, 'Zé').length === 2, n(x));
  x = ver([{ bike: '2', nome: 'José Lima', contato: '' }]); confere('dois donos com o mesmo nome: não escolhe por conta própria', quem(x, 'José Lima').length === 2 && quem(x, 'José Lima').filter(function (c) { return c.compras.length; })[0].id === '', n(x));
  x = ver([{ bike: '2', nome: 'Davi Prado', contato: '' }, { bike: '4', nome: 'davi prado', contato: '34 97777-6666' }, { bike: '7', nome: 'Davi', contato: '34977776666' }]); confere('quem comprou três vezes é uma pessoa, com o telefone', quem(x, 'Davi Prado').length === 1 && quem(x, 'Davi Prado')[0].compras.length === 3 && quem(x, 'Davi Prado')[0].fone === '34977776666', n(x));
  x = ver([{ bike: '3', nome: 'Davi', contato: '' }, { bike: '99', nome: 'Eva', contato: '' }]); confere('comprador de bike que voltou ao estoque, ou que não existe, não aparece', !quem(x, 'Davi').length && !quem(x, 'Eva').length, n(x));
  x = ver([{ bike: '2', nome: '', contato: '34955554444' }]); confere('comprador só com telefone aparece', quem(x, 'Comprador sem nome')[0].fone === '34955554444', n(x));
  x = ver([]); var bia = quem(x, 'Beatriz Almeida')[0];
  confere('a busca acha por nome, telefone, cidade e bike, e diz por quê', [amb.achadoPor(bia, 'almeida bea'), amb.achadoPor(bia, '99999-0000'), amb.achadoPor(bia, '+55 34 99999'), amb.achadoPor(bia, 'uberlandia'), amb.achadoPor(bia, 'domane trek'), amb.achadoPor(bia, 'beatriz trek')].join('|') === '|(34) 99999-0000||Uberlândia|Trek Domane|Trek Domane' || amb.achadoPor(bia, '99999-0000'), [amb.achadoPor(bia, 'almeida bea'), amb.achadoPor(bia, '99999-0000'), amb.achadoPor(bia, '+55 34 99999'), amb.achadoPor(bia, 'uberlandia'), amb.achadoPor(bia, 'domane trek')].join('|'));
  confere('a busca não inventa', amb.achadoPor(bia, 'scott') === null && amb.achadoPor(bia, '11 98888') === null);
})();

// O embaçado e o escuro são só da capa: nenhuma outra função que monta foto passa por parede()
(function () {
  var a = html.indexOf('function montarFotos('), corpo = html.slice(a, html.indexOf('\n}\n', a));
  confere('as fotos que não são a capa saem limpas', a > 0 && !/parede\(|tampa\(|createLinearGradient|globalAlpha/.test(corpo) && html.split('parede(').length === 3, html.split('parede(').length);
})();

// Colar a descrição no instante em que a leitura das fotos volta: o que a pessoa colou fica
(function () {
  var a = html.indexOf('function colarDescricao('), fila = [], caixa = { value: 'TEXTO DO APP', selectionStart: 0, selectionEnd: 0 }, leu = [], t = 'Bicicleta Cannondale SystemSix Hi-Mod, tamanho 58, toda revisada, único dono.';
  var amb = { POST: { escrita: false, pedido: 3 }, el: function () { return caixa; }, setTimeout: function (f) { fila.push(f); }, separarDescricao: function () { return false; }, mudouDescricao: function () {}, lerFoto: function () { leu.push(caixa.value); }, aviso: function () {} };
  vm.createContext(amb); vm.runInContext(html.slice(a, html.indexOf('\n}\n', a) + 3), amb);
  amb.colarDescricao({ clipboardData: { getData: function () { return t; } }, preventDefault: function () {} });
  confere('colar vale na hora e descarta a leitura que ainda vinha', amb.POST.escrita === true && amb.POST.pedido === 4 && caixa.value === t && !leu.length);
  fila[0](); confere('e só então a IA lê, com o texto colado', leu.join() === t);
})();

// Curiosidades: três sugestões por vez, o que saiu não volta, e a IA só pensa quando falta
(function () {
  function no() { return { className: '', textContent: '', disabled: false, filhos: [], classList: { toggle: function () {}, add: function () {} }, setAttribute: function () {}, appendChild: function (x) { this.filhos.push(x); } }; }
  function pega(cab) { var a = html.indexOf(cab), l = html.slice(a, html.indexOf('\n', a)); return /\}\s*$/.test(l) ? l : html.slice(a, html.indexOf('\n}\n', a) + 3); }
  function abre(ia, prontas, ideias) {
    var nos = {}, amb = { pedidos: [], CURIO: { prontas: prontas.map(function (t) { return { id: t, titulo: t + '?', postada: /!/.test(t) ? '2026-12-01T10:00' : '' }; }).concat({ id: 'branco', titulo: '' }), ideias: (ideias || []).map(function (p) { return { pergunta: p }; }), mostra: [], ia: ia },
      el: function (id) { return nos[id] = nos[id] || no(); }, criar: function (t, c, x) { var n = no(); n.tag = t; n.textContent = x || ''; return n; }, mantendoLugar: function (c, f) { c.filhos = []; f(); }, pontos: no, traduzir: function (e) { return e.message; },
      pedir: function (nome, dados, ok, falha) { amb.pedidos.push({ nome: nome, vistos: Array.from(dados[0]), ok: ok, falha: falha }); } };
    vm.createContext(amb); vm.runInContext(['function sugestoesCurio(', 'function encherSugestoes(', 'function outrasCurio(', 'function pedirIdeias(', 'function desenharAssuntos('].map(pega).join('\n'), amb);
    amb.desenharAssuntos(); amb.ver = function () { return nos.curioAssuntos.filhos.map(function (n) { return n.tag === 'i' ? '_' : n.textContent; }).join(' '); }; amb.dica = function () { return nos.curioDica.textContent; }; return amb;
  }
  var x = abre(false, ['a', 'b!', 'c', 'd', 'e', 'f']), v = [x.ver()]; x.outrasCurio(); v.push(x.ver()); x.outrasCurio(); v.push(x.ver());
  confere('sem a IA: três por vez, a que saiu não aparece, e depois da última volta ao começo', v.join(' | ') === 'a? c? d? | e? f? | a? c? d?' && !x.pedidos.length, v.join(' | '));
  x.CURIO.prontas[2].postada = '2026-12-28T10:00'; x.desenharAssuntos(); confere('a que acabou de sair dá lugar a outra, sem mexer nas vizinhas', x.ver() === 'a? d? e?', x.ver());
  x = abre(true, ['a', 'b', 'c', 'd'], ['x?']); x.outrasCurio(); confere('com a IA: mostra o que tem e pede mais quando faltam', x.ver() === 'd? x? _' && x.pedidos.length === 1 && x.pedidos[0].vistos.join() === 'a?,b?,c?,d?,x?', x.ver() + ' ' + x.pedidos.length);
  x.outrasCurio(); confere('tocar de novo enquanto ela pensa não pede duas vezes', x.pedidos.length === 1);
  x.pedidos[0].ok([{ pergunta: 'n1?' }, { pergunta: 'n2?' }]); confere('as novas entram nos lugares vazios', x.ver() === 'd? x? n1?', x.ver());
  x = abre(true, ['a']); x.outrasCurio(); x.pedidos[0].falha(new Error('Sem internet.')); confere('se a IA falha, volta o que havia e diz por quê', x.ver() === 'a?' && x.dica() === 'Sem internet.', x.ver() + ' ' + x.dica());
  x = abre(false, ['a!']); confere('tudo usado e sem IA: explica em vez de deixar assunto velho', x.ver() === '' && /Não há mais sugestões prontas\. Ative a IA em Configurações para gerar novas/.test(x.dica()), x.dica());
})();

// Baixar as artes: o nome do arquivo e o caminho de cada aparelho
(function () {
  function pega(cab) { var a = html.indexOf(cab), l = html.slice(a, html.indexOf('\n', a)); return /\}\s*$/.test(l) ? l : html.slice(a, html.indexOf('\n}\n', a) + 3); }
  function abre(ua, dedos) {
    var amb = { navigator: { userAgent: ua, maxTouchPoints: dedos || 0, canShare: function () { return true; }, share: function (o) { amb.foi.push('compartilhar ' + o.files.length); return { catch: function () {} }; } }, foi: [], setTimeout: function (f) { f(); }, FOLHA: null, el: function () {}, baixar: function (b, n) { amb.foi.push('baixar ' + n); }, aviso: function () {} };
    vm.createContext(amb); vm.runInContext(['function sem(', 'function nomeArquivo(', 'function ehApple(', 'function daParaCompartilhar(', 'function compartilhar(', 'function entregar('].map(pega).join('\n'), amb); amb.entregar([{ name: 'a.jpg' }], 'barraPost'); return amb;
  }
  var x = abre('Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile'), nomes = ['Por que o freio a disco segura melhor na chuva?', 'Trek Émonda SL/7', '???', ''].map(function (n) { return x.nomeArquivo(n, 'post'); });
  confere('nome do arquivo sem acento, espaço ou sinal', nomes.join('|') === 'por-que-o-freio-a-disco-segura-melhor-na-chuva|trek-emonda-sl-7|post|post', nomes.join('|'));
  var v = [x.foi, abre('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)').foi, abre('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5).foi, abre('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)').foi].join('|');
  confere('iPhone e iPad compartilham para cair nas Fotos, os outros baixam', v === 'baixar a.jpg|compartilhar 1|compartilhar 1|baixar a.jpg', v);
})();

// Curiosidades: a peça escolhida para a capa tem de entrar no desenho, em todas as artes. Oficina e Pista já ignoraram a escolha
(function () {
  var a = html.slice(html.indexOf('var ARTES = {')), ps = a.slice(0, a.indexOf('\n};\n')).split(/\n  (\w+): \{\n    nome: /), sem = [], n = 0;
  for (var i = 1; i < ps.length; i += 2) { n++; if (!/semPeca: true/.test(ps[i + 1]) && !/\bd\.desenho\b|\b(pecaDe|qualPeca)\(d, i\)|\bpecaVista\(\w+, d, i\b/.test(ps[i + 1])) sem.push(ps[i]); }
  confere('trocar o desenho da capa muda a arte, em todas as que têm desenho', n === 26 && !sem.length, n + ' artes; ignoram: ' + sem.join(', '));
  // sugestão que aponta para arte apagada sumiria calada da lista
  var nomes = ps.filter(function (_, i) { return i % 2; }), pecas = Object.keys(new Function(html.slice(html.indexOf('var BARULHO = {'), html.indexOf('\n', html.indexOf('var BARULHO = {'))) + ' return BARULHO;')());
  var b = html.slice(html.indexOf('var COMBINA = ['), html.indexOf('function artesSugeridas(d)')), C = new Function(b + ' return [COMBINA, COMBINA_PECA];')();
  var usadas = C[0].reduce(function (l, p) { return l.concat(p[1]); }, []).concat.apply([], Object.keys(C[1]).map(function (k) { return C[1][k]; })).concat(C[0].reduce(function (l, p) { return l.concat(p[1]); }, []));
  confere('toda arte sugerida existe, e toda peça tem sugestão', pecas.length === 14 && usadas.every(function (u) { return nomes.indexOf(u) >= 0; }) && pecas.every(function (p) { return (C[1][p] || []).length === 4; }), usadas.filter(function (u) { return nomes.indexOf(u) < 0; }).join(', '));
})();

// Dias fixos: qual horário está livre, e para onde vão a bike nova e a curiosidade
(function () {
  function pega(cab) { var a = html.indexOf(cab), l = html.slice(a, html.indexOf('\n', a)); return /\}\s*$/.test(l) ? l : html.slice(a, html.indexOf('\n}\n', a) + 3); }
  var NOMES = ['function horarios(', 'function horaFixa(', 'function minutos(', 'function vaga(', 'function horariosLivres(', 'function sugerirQuando(', 'function horaPara(', 'function diaIso(', 'function horaIso(', 'function meioDia(', 'function somarDias(', 'function hojeIso(', 'function ultimoDia(', 'function podeAgendar(', 'function listaDe(', 'function fixosTexto('].map(pega).join('\n');
  function abre(agora, fixos, posts, extra) {
    var T = new Date(agora).getTime(); function D(a) { return arguments.length ? new Date(a) : new Date(T); } D.now = function () { return T; };
    var nos = {}, amb = Object.assign({ Date: D, Math: Math, Number: Number, POST: { agenda: { posts: (posts || []).map(function (p, i) { return { id: 'p' + i, quando: p[0], curiosidade: p[1] === 'curio', situacao: p[2] || 'Agendado' }; }), horarios: fixos } }, CURIO: {}, SEMANA: ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'],
      guardado: function () { return ''; }, el: function (id) { return nos[id] = nos[id] || { value: '' }; }, rotuloAgendar: function () {}, rotuloCurio: function () {} }, extra);
    vm.createContext(amb); vm.runInContext(NOMES, amb); amb.sugerirQuando();
    amb.bike = nos.postDia.value + 'T' + nos.postHora.value; amb.curio = nos.curioDia.value + 'T' + nos.curioHora.value; return amb;
  }
  var TQ = [{ dia: 2, hora: '18:00' }, { dia: 4, hora: '12:30' }], x;             // 28/12/2026 é segunda
  x = abre('2026-12-28T10:00', []); confere('sem dias fixos, tudo como antes', x.bike === '2026-12-28T18:00' && x.curio === x.bike && !x.horariosLivres(3).length, x.bike + ' ' + x.curio);
  x = abre('2026-12-28T10:00', TQ); confere('bike no próximo horário fixo, curiosidade fora dele', x.bike === '2026-12-29T18:00' && x.curio === '2026-12-28T18:00', x.bike + ' ' + x.curio);
  confere('os próximos três, cada um com a sua hora', Array.from(x.horariosLivres(3)).join() === '2026-12-29T18:00,2026-12-31T12:30,2027-01-05T18:00', Array.from(x.horariosLivres(3)).join());
  x = abre('2026-12-28T10:00', TQ, [['2026-12-29T09:00'], ['2026-12-31T12:00', 'curio'], ['2027-01-05T18:00', '', 'Cancelado']]); confere('dia com bike ou curiosidade colada está ocupado; cancelado não ocupa', x.bike === '2027-01-05T18:00', x.bike);
  x = abre('2026-12-28T10:00', TQ, [['2026-12-29T09:00', 'curio']]); confere('curiosidade de manhã não tira o horário da noite', x.bike === '2026-12-29T18:00', x.bike);
  x = abre('2026-12-29T16:30', TQ); confere('em cima da hora, vai para o seguinte', x.bike === '2026-12-31T12:30', x.bike); confere('mas o calendário ainda mostra o de hoje', x.vaga('2026-12-29') === '18:00' && x.vaga('2026-12-28') === '' && x.vaga('2027-04-20') === '');
  x = abre('2026-12-28T10:00', [0, 1, 2, 3, 4, 5, 6].map(function (d) { return { dia: d, hora: '08:00' }; })); confere('os sete dias marcados: a curiosidade ainda acha lugar', /^2026-12-28/.test(x.curio) && x.bike === '2026-12-29T08:00', x.bike + ' ' + x.curio);
  x = abre('2026-12-28T10:00', TQ); x.POST.quandoMexido = true; x.el('postDia').value = 'a'; x.sugerirQuando(); confere('dia escolhido pela pessoa não muda sozinho', x.el('postDia').value === 'a'); confere('abrir um dia fixo usa a hora dele, e só para bike', x.horaPara('2026-12-31', true) === '12:30' && x.horaPara('2026-12-31') === '18:00');
  confere('os dias por extenso', x.fixosTexto(TQ) === 'terça às 18:00 e quinta às 12:30' && x.fixosTexto([{ dia: 2, hora: '18:00' }, { dia: 4, hora: '18:00' }]) === 'terça e quinta às 18:00');
})();
confere('erro das funções de anúncio de fora diz o arquivo certo', /Fora\$/.test(html));
confere('nada sai do ar sem estar marcado', html.indexOf('return a.pode && marcas[a.codigo]') > 0);
confere('foto da entrada que ainda sobe é esperada antes de guardar o anúncio', html.indexOf('return a.lote && a.lote.envio;') > 0);

// a tela reconhece alguns erros do servidor pelo texto: se a frase mudar de um lado só, ela deixa de reagir
(function () {
  function gs(n) { return fs.readFileSync(path.join(__dirname, n), 'utf8'); }
  [['Formulario.gs', 'Este registro já foi salvo na consignação ', '/já foi salvo na consignação/.test(txt)'],
   ['Instagram.gs', 'O post a ser substituído já foi publicado', '/post a ser substituído|já foi publicado no/.test(t)'],
   ['Fichas.gs', 'E-mail inválido', '/e-mail/i.test(dica.textContent)']].forEach(function (x) {
    confere('servidor e tela com a mesma frase: ' + x[1], gs(x[0]).indexOf(x[1]) > 0 && html.indexOf(x[2]) > 0);
  });
})();

// O Google pode não responder nunca: toda chamada tem prazo, e só vale a primeira resposta
(function () {
  var soltas = html.split('\n').filter(function (l) { return /google\.script\.run\s*(\.with|$)/.test(l) && !/noPrazo|p\.ok/.test(l); });
  confere('nenhuma chamada ao servidor sem prazo', !soltas.length, soltas.join(' / ').slice(0, 200));
  var i = html.indexOf('var PRAZO ='), j = html.indexOf('/** Igual ao google.script.run'), tempos = [], amb = { document: { hidden: false, addEventListener: function (n, f) { amb.volta = f; } }, Date: { now: function () { return amb.agora; } }, agora: 1e6, setTimeout: function (f, ms) { tempos.push([f, ms]); return tempos.length; }, clearTimeout: function (n) { if (n) tempos[n - 1][0] = null; }, Error: Error };
  vm.createContext(amb); vm.runInContext(html.slice(i, j), amb);
  function toca(n) { if (tempos[n][0]) { var f = tempos[n][0]; tempos[n][0] = null; f(); } }
  var dito = [], p = amb.noPrazo(function (x) { dito.push('ok ' + x); }, function (e) { dito.push(e.prazo ? 'prazo' : e.message); });
  p.ok(1); toca(0); p.falha(new Error('x')); confere('respondeu: o prazo não vale mais', dito.join() === 'ok 1', dito.join());
  dito.length = tempos.length = 0; p = amb.noPrazo(function (x) { dito.push('ok ' + x); }, function (e) { dito.push(e.prazo ? 'prazo' : e.message); }); toca(0); p.ok(2); confere('não respondeu: avisa uma vez e ignora a resposta atrasada', dito.join() === 'prazo', dito.join());
  dito.length = tempos.length = 0; p = amb.noPrazo(null, function () { dito.push('prazo'); }); amb.volta(); toca(0); var antes = dito.join(); amb.agora += 20000; toca(1); confere('acabou de voltar para o app: espera mais um pouco', antes === '' && dito.join() === 'prazo', antes + '|' + dito.join());
})();
// no Dashboard, todo número e todo gráfico diz o que é: título em cima, em qualquer tamanho de tela
(function () {
  var usos = html.match(/numeroGrande\((?!pai)[^\n]{0,90}/g) || [], semNome = usos.filter(function (x) { return !/^numeroGrande\(c, (?:tam === 'largo' \? )?'[A-Z][^']{6,}'/.test(x); });
  confere('Dashboard: cada número grande tem título', usos.length >= 4 && !semNome.length, semNome.join(' | '));
  confere('Dashboard: cada quadro escreve o título do assunto aberto', /m\.cab\.appendChild\(criar\('h2', '', todos\[atual\]\.titulo\)\)/.test(html) && !/mudo: true/.test(html));
})();
// voltar: a seta some só no Início, e volta por onde a pessoa passou
(function () {
  var a = html.indexOf('var CAMINHO = []'), b = html.indexOf('function trocar(qual)', a), espera = [], some = {};
  var M = new Function('setTimeout', 'el', "var ABA = 'inicio', CFG = 'geral', P = { pag: 'geral' }, POST = { vista: 'novo' };" + html.slice(a, b) +
    "function ir(d) { anotarSaida(); d = d.split('/'); ABA = d[0]; if (d[0] === 'post') POST.vista = d[1] || 'novo'; if (d[0] === 'painel' && d[1]) P.pag = d[1]; }" +
    "return { ir: ir, volta: voltarTela, onde: lugarAtual };")(function (f) { espera.push(f); }, function (id) { return { classList: { toggle: function (c, v) { some[id] = v; } } }; });
  function passo(f) { f(); espera.splice(0).forEach(function (g) { g(); }); }
  ['estoque', 'painel/estoque', 'post/novo', 'post/curio', 'post/agenda', 'clientes'].forEach(function (d) { passo(function () { M.ir(d); }); });
  var fez = []; for (var i = 0; i < 5; i++) { passo(function () { M.volta(); M.volta(); }); fez.push(M.onde()); }
  confere('voltar: um passo por toque, na ordem em que a pessoa passou', fez.join() === 'post/agenda,post/curio,painel/estoque,estoque,inicio', fez.join());
  confere('voltar: a seta some no Início', some.voltaTopo === true && some.voltaMenu === true);
  passo(function () { M.ir('clientes'); }); confere('voltar: a seta aparece fora do Início', some.voltaTopo === false && some.voltaMenu === false);
})();
// o gráfico do mês liga um dia de venda ao outro
(function () {
  var a = html.indexOf('  function linha(ds, ate) {'), f = new Function('X0', 'Y1', 'x', 'y', html.slice(a, html.indexOf('\n  }', a) + 4) + ' return linha;')(0, 100, function (d) { return d; }, function (v) { return 100 - v; });
  var v = f([{ dia: 3, total: 10 }, { dia: 9, total: 40 }], 31), um = f([{ dia: 1, total: 10 }], 31);
  confere('gráfico do mês: linha de ponto a ponto, sem degrau', v === 'M0 100L3.0 90.0L9.0 60.0H31.0' && um === 'M1.0 90.0H31.0', v + ' ' + um);
})();
// Curiosidades: as artes já tiveram quase todas a mesma montagem (texto em cima, desenho embaixo) e o mesmo desenho em toda tela
(function () {
  function linha(ini) { var i = html.indexOf(ini); return html.slice(i, html.indexOf('\n', i)); }
  var cs = (html.slice(html.indexOf('var ARTES = {')).match(/\n    caixa: function .*/g) || []).map(function (l) { return new Function('return ' + l.trim().slice(7).replace(/,$/, ''))(); });
  function repetidas(i) { var v = {}, m = 0; cs.forEach(function (f) { var q = f(i, 5, false), k = [q.x, q.y > 400 ? 'baixo' : 'cima', Math.round(q.w / 60)].join(' '); v[k] = (v[k] || 0) + 1; m = Math.max(m, v[k]); }); return m; }
  confere('o texto não fica no mesmo lugar em todas as artes', cs.length === 26 && [0, 1, 2, 3].every(function (i) { return repetidas(i) <= 8; }), cs.length + ' artes; no mesmo lugar: ' + [0, 1, 2, 3].map(repetidas));
  confere('o texto nunca sai da tela', cs.every(function (f) { return [0, 1, 2, 3, 4].every(function (i) { var q = f(i, 5, i === 4); return q.x >= 60 && q.y >= 50 && q.x + q.w <= 1030 && q.y + q.h <= 1010; }); }));
  var i = html.indexOf('var PERTO = {'), P = new Function(html.slice(i, html.indexOf('};', i) + 2) + ' return PERTO;')(), pecas = Object.keys(new Function(linha('var NOME_PECA = {') + ' return NOME_PECA;')());
  var sai = new Function('qualPeca', linha('function jaSaiu(') + ' return jaSaiu;')(function (d, k) { return d[k]; });
  confere('peça que se repete no carrossel aparece de perto', pecas.length === 14 && pecas.every(function (p) { return P[p] && P[p].length === 2 && P[p].every(function (v) { return v.length === 3 && v[2] > 1; }); }) && [0, 1, 2, 3].map(function (k) { return sai(['roda', 'disco', 'roda', 'roda'], k); }).join() === '0,0,1,2');
})();
// Dentro de um carrossel, a cena de uma tela não volta em outra: quem aparece, a pose e o que está em volta mudam em pelo menos seis telas.
(function () {
  function lista(abre) { var a = html.indexOf(abre), i = a + abre.length - 1, f = 0, j; if (a < 0) return null; for (j = i; j < html.length; j++) { if (html[j] === '[') f++; else if (html[j] === ']' && !--f) return html.slice(i, j + 1); } return null; }
  function itens(t) { var f = 0, s = '', r = []; t.slice(1, -1).split('').forEach(function (l) { if ('[{('.indexOf(l) >= 0) f++; if (']})'.indexOf(l) >= 0) f--; if (l === ',' && !f) { r.push(s.trim()); s = ''; } else s += l; }); r.push(s.trim()); return r; }
  var ruins = ['var OUTRAS = [', 'var CENAS = [', 'var PASSA = [', 'AREIA = [', 'MONTES = [', 'var naRoca = [', 'var TRIO = ['].filter(function (a) { var t = lista(a), x = t && itens(t).filter(function (v) { return v !== "''"; }); return !x || x.length < 5 || x.some(function (v, i) { return x.indexOf(v) !== i; }); });
  var artes = html.slice(html.indexOf('var ARTES = {'), html.indexOf('function desenharCurio('));
  ['muro', 'chuva', 'cordel', 'trilha', 'metro', 'sala', 'prancheta'].forEach(function (a) { var de = artes.indexOf('\n  ' + a + ': {'), t = artes.slice(de, artes.indexOf('\n  },\n', de)); if (de < 0 || (t.match(/(?:\bm|\bv|i % 6) === [0-6]/g) || []).filter(function (v, i, xs) { return xs.indexOf(v) === i; }).length < 4) ruins.push(a); });
  confere('nenhuma cena se repete dentro do carrossel', !ruins.length, ruins.join(', '));
})();

// Curiosidades: cores, grupos e sorteio das artes
(function () {
  var a = html.indexOf('var CORES_ARTE = {'), b = html.indexOf('function escolherArte('), amb = { Math: Math, CURIO: { sorte: [], atual: { arte: 'serra', cor: '' } } }, x, i, vistas = {}, cores = true, volta;
  amb.ARTES = {}; html.slice(html.indexOf('var ARTES = {')).split('\n};\n')[0].replace(/\n  (\w+): \{\n    nome: /g, function (m, n) { amb.ARTES[n] = {}; return m; });
  vm.createContext(amb); vm.runInContext(html.slice(a, b) + html.slice(html.indexOf('function sortearArte('), html.indexOf('/** A fila de artes')), amb);
  amb.escolherArte = function (n, c) { amb.CURIO.atual = { arte: n, cor: c || '' }; };
  var nomes = Object.keys(amb.ARTES), nosGrupos = amb.GRUPOS_ARTE.reduce(function (l, g) { return l.concat(Array.from(g[1])); }, []);
  confere('toda arte está em um grupo, e só em um', nosGrupos.slice().sort().join() === nomes.slice().sort().join(), nosGrupos.length + ' de ' + nomes.length);
  confere('cores: a primeira é a de fábrica, as outras trocam as três tintas sem repetir', nomes.every(function (n) { var c = Array.from(amb.coresDa(n)); return n === 'foto' ? !c.length : c[0] === '' && c.length > 1 && c.every(function (v, i) { return c.indexOf(v) === i && (!v || v.split('').sort().join('') === 'bpv'); }); }) && Object.keys(amb.CORES_ARTE).every(function (n) { return amb.ARTES[n]; }));
  for (i = 0; i < nomes.length - 2; i++) { amb.sortearArte(); x = amb.CURIO.atual; if (vistas[x.arte] || x.arte === 'foto') cores = false; vistas[x.arte] = 1; if (amb.coresDa(x.arte).indexOf(x.cor) < 0) cores = false; }
  confere('sortear passa por todas as artes antes de repetir, e pula a de foto quando não há foto', cores && Object.keys(vistas).length === nomes.length - 2, Object.keys(vistas).length);
  for (i = 0; i < nomes.length; i++) amb.voltarSorte(); volta = amb.CURIO.atual; confere('voltar desfaz os sorteios até a arte do começo', volta.arte === 'serra' && !volta.cor && !amb.CURIO.sorte.length, volta.arte);
})();
// Curiosidades: dentro do carrossel, cada pessoa tem o seu cabelo, o seu rosto e a sua roupa
(function () {
  var a = html.indexOf('var TURMA = ['), l = new Function(html.slice(a, html.indexOf('];', a) + 2) + ' return TURMA;')();
  confere('nenhum rosto se repete na turma', l.length === 7 && ['cabelo', 'cara', 'corpo'].every(function (k) { return l.every(function (p, i) { return p[k] && l.map(function (q) { return q[k]; }).indexOf(p[k]) === i; }); }), JSON.stringify(l).slice(0, 300));
})();

// Vídeo da curiosidade: o arquivo no formato que o Instagram aceita, e o tempo dentro do limite do Reels e do Stories
(function () {
  function corte(nome) { var i = html.indexOf('function ' + nome + '('); return html.slice(i, html.indexOf('\n}', i) + 2); }
  var V = html.match(/var VIDEO = \{.*?\};/)[0], tudo = null, F = new Function('Blob', V + corte('montarMp4') + corte('temposDoVideo') + ' return { mp4: montarMp4, tempos: temposDoVideo, v: VIDEO };')(function (ps) { tudo = Buffer.concat(ps.map(function (p) { return Buffer.from(p); })); });
  var qs = [0, 1, 2, 3, 4, 5].map(function (i) { return { dados: new Uint8Array(10 + i).fill(i + 1), chave: i % 3 === 0 }; }), nomes = [], p = 0, mdat = 0, onde, s;
  F.mp4(qs, new Uint8Array([1, 66, 224, 40]), { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false });
  while (p < tudo.length) { nomes.push(tudo.toString('latin1', p + 4, p + 8)); if (nomes[nomes.length - 1] === 'mdat') mdat = p; p += tudo.readUInt32BE(p); }
  s = tudo.toString('latin1'); onde = tudo.readUInt32BE(s.indexOf('stco') + 12);
  confere('MP4 com o índice antes do vídeo, sem lista de edição e com o tamanho certo', nomes.join() === 'ftyp,moov,mdat' && p === tudo.length && s.indexOf('edts') < 0, nomes.join());
  confere('o índice do MP4 aponta para o primeiro quadro, e os quadros-chave são os marcados', onde === mdat + 8 && tudo[onde] === 1 && tudo.readUInt32BE(s.indexOf('stss') + 8) === 2 && tudo.readUInt32BE(s.indexOf('stss') + 16) === 4 && tudo.readUInt32BE(s.indexOf('stsz') + 12) === 6, onde + ' ' + mdat);
  confere('vídeo em pé, 9 por 16, entre 23 e 60 quadros por segundo', F.v.w * 16 === F.v.h * 9 && F.v.fps >= 23 && F.v.fps <= 60);
  var longo = { titulo: 'um dois três', telas: [] }, soma = function (d) { return F.tempos(d).reduce(function (a, b) { return a + b; }, 0); }, i; for (i = 0; i < 8; i++) longo.telas.push({ titulo: 'palavra', texto: new Array(60).join('palavra ') });
  confere('o vídeo nunca passa de 60 segundos nem fica com menos de 3', soma(longo) <= 60 && soma({ titulo: 'a', telas: [{ texto: 'b' }] }) >= 3, soma(longo));
})();
// Arte de vendida: sem preço, comprador, dono ou comissão
(function () {
  var i = html.indexOf('function textoDeVendida('), f = html.slice(i, html.indexOf('\n}', html.indexOf('function arteDeVendida(', i)));
  confere('a arte de vendida não usa valor, comprador, dono nem comissão', i > 0 && !/r\.(valor|dono|comprador|obs)|brl\(|dinheiro\(|comiss[aã]o/i.test(f.replace(/consigna[^ ]+/g, '')), (f.match(/r\.(valor|dono|comprador|obs)/) || [])[0]);
  confere('a agenda não confunde o post de vendida com o anúncio da bike', (html.match(/!p\.vendida|!x\.vendida|!g\.vendida/g) || []).length >= 5);
})();

// O que a varredura de janeiro achou: prévia que não toca, foto que não abre e logo em cima do texto na arte Gigante
confere('vídeo que o aparelho não toca diz que dá para salvar', /v\.onerror = function[^\n]*pronto para salvar/.test(html));
confere('foto que não abre na arte de vendida sai da lista e avisa', /artes\.splice\(artes\.indexOf\(o\), 1\)[^\n]*Não foi possível abrir esta foto/.test(html));
confere('na arte Gigante o logo do fim fica abaixo do texto', /if \(sobe\) logoNoFim\(c, d, i, '#F4F4F4', 1080 \* i \+ 806, 372, 190\)/.test(html));

// Linguagem de software comum: o app não conversa nem fala de si na primeira pessoa (mensagem para cliente e post são da loja)
blocos.forEach(function (b) { partes(b).forEach(function (p) {
  if (p[0] === 'texto') confere('texto de interface sem tom de conversa', !/\b(encontramos|prontinho|vamos lá|oba|ops|opa|uhu|que tal|deu certo|deu ruim|tudo certo|sem problemas?|relaxa|fique tranquilo|estou aqui|posso ajudar|deixa comigo|vou te|o que deseja|sinto muito|desculpe)\b/i.test(p[1].slice(1, -1)), p[1].slice(0, 80));
}); });
confere('barra de tempo em loja alinhada com o rótulo', /\.faixa \.trilho \{[^}]*align-self: center/.test(html));
confere('fotos do anúncio começam juntas à esquerda', /\.copia > \.tiraFotos \{ justify-content: flex-start; \}/.test(html));

if (erros.length) { console.log(erros.length + ' problema(s):\n- ' + erros.slice(0, 30).join('\n- ')); process.exit(1); }
console.log(Object.keys(regras).length + ' regras da tela passaram');
