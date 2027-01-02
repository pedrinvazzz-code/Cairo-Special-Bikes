/**
 * Cairo Special Bikes — formulário de entrada e saída.
 *
 * App web, não barra lateral: barra lateral não abre no app do Google Sheets
 * no celular, e é no celular que a loja preenche.
 *
 * O que ele resolve:
 *
 *   Cadastrar uma bike hoje mexe em três abas — Proprietários, Bicicletas e
 *   Consignações — e exige digitar dois IDs à mão. Fechar uma venda exige
 *   mudar o status em dois lugares. Em 22/09/2026, 34 itens de 589 estavam
 *   com as duas versões do status divergentes.
 *
 *   Aqui a pessoa preenche uma tela só e o script escreve onde precisa.
 *
 * IMPORTANTE: o gatilho onEdit do Codigo.gs NÃO dispara em escrita por script.
 * Por isso a propagação de status está repetida aqui, de propósito.
 *
 * Implantação (Implantar → Nova implantação → App da Web):
 *   Executar como:      Usuário que acessa o app da Web
 *   Quem pode acessar:  Qualquer pessoa com Conta do Google
 *
 * Com "executar como usuário que acessa", quem abrir o link escreve com a
 * própria permissão. Quem não tem acesso de edição à planilha simplesmente não
 * consegue gravar. O controle de acesso é o compartilhamento da planilha, e não
 * uma lista de e-mails para alguém manter.
 */

var ABAS = {
  consignacoes: 'Consignações',
  bicicletas:   'Bicicletas',
  componentes:  'Componentes',
  proprietarios:'Proprietários'
};

var TIPO_BIKE = 'Bicicleta';
var TIPO_COMP = 'Componente/Acessório';

/**
 * Os arquivos do app são colados à mão, um por um, e cada um diz a sua versão. Se algum ficar
 * para trás, o app avisa qual é, em vez de falhar de um jeito que ninguém entende.
 */
var VERSAO = '5.9.0';
function partesVelhas_() {
  var v = {
    'Agente.gs':       typeof VERSAO_AGENTE === 'string' ? VERSAO_AGENTE : '',
    'Canais.gs':       typeof VERSAO_CANAIS === 'string' ? VERSAO_CANAIS : '',
    'Contas.gs':       typeof VERSAO_CONTAS === 'string' ? VERSAO_CONTAS : '',
    'Fichas.gs':       typeof VERSAO_FICHAS === 'string' ? VERSAO_FICHAS : '',
    'Curiosidades.gs': typeof VERSAO_CURIOSIDADES === 'string' ? VERSAO_CURIOSIDADES : '',
    'Instagram.gs':    typeof VERSAO_INSTAGRAM === 'string' ? VERSAO_INSTAGRAM : ''
  };
  return Object.keys(v).filter(function (nome) { return v[nome] !== VERSAO; });
}


/**
 * O nome do arquivo HTML é digitado à mão na criação do projeto, e o Apps Script
 * não aceita dois arquivos com o mesmo nome-base — nem sendo um .gs e outro
 * .html. Então o HTML acaba ganhando um sufixo. Em vez de amarrar o código a
 * uma grafia, tenta as prováveis e, se nenhuma abrir, mostra o erro de cada uma.
 *
 * Na instalação de 22/09 o arquivo ficou como "Formulário_visual".
 */
function paginaDoApp_(erros) {
  var candidatos = ['Formulário_visual', 'Formulario_visual',
                    'Formulario', 'Formulário', 'formulario', 'Form'];
  for (var i = 0; i < candidatos.length; i++) {
    try { return HtmlService.createHtmlOutputFromFile(candidatos[i]); }
    catch (e) { erros.push(candidatos[i] + ': ' + e.message); }
  }
  return null;
}

function doGet(e) {
  // de volta do Mercado Livre, com o código que liga a conta da loja (Canais.gs)
  if (e && e.parameter && (e.parameter.code || (e.parameter.error && e.parameter.state)) && typeof receberMercadoLivre_ === 'function') return receberMercadoLivre_(e.parameter);
  var erros = [], pagina = paginaDoApp_(erros);
  if (!pagina) {
    return HtmlService.createHtmlOutput(
      '<div style="font-family:system-ui;padding:24px;line-height:1.6">' +
      '<p>Não deu para abrir a tela do app. Se o arquivo HTML não existir no Apps Script: <b>+</b> ao ' +
      'lado de Arquivos &rarr; <b>HTML</b> &rarr; nome <b>Formulario_visual</b> &rarr; cole o ' +
      'conteúdo de Formulario.html.</p><p>O que o Google respondeu:</p><ul><li>' +
      erros.map(function (t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }).join('</li><li>') +
      '</li></ul></div>');
  }

  // Título, ícone e etiquetas são acabamento: o Google recusa endereço de ícone
  // que não termina em .png e etiqueta fora da lista dele. Já aconteceu de uma
  // recusa dessas derrubar o app inteiro, então cada uma falha sozinha.
  [
    function () { pagina.addMetaTag('viewport', 'width=device-width, initial-scale=1'); },
    function () { pagina.setTitle('Cairo Special Bikes'); },
    function () { pagina.addMetaTag('apple-mobile-web-app-capable', 'yes'); },
    function () { pagina.addMetaTag('mobile-web-app-capable', 'yes'); },
    function () { pagina.setFaviconUrl('https://cairospecialbikes.com.br/cdn/shop/files/2_Sem_fundo.png'); }
  ].forEach(function (enfeitar) {
    try { enfeitar(); } catch (e) { console.warn('Acabamento da página recusado: ' + e.message); }
  });
  return pagina;
}


// ---------------------------------------------------------------- utilidades

function aba_(chave) {
  var aba = SpreadsheetApp.getActive().getSheetByName(ABAS[chave]);
  if (!aba) throw new Error('A planilha não tem mais a aba ' + ABAS[chave] + '. Se ela mudou de nome, volte o nome de antes.');
  return aba;
}

/** Aba do Google tem fim (uma nova nasce com 1000 linhas), e gravar depois dele dá erro. Devolve a primeira linha livre, abrindo espaço se faltar. */
function linhaNova_(aba, quantas) {
  var linha = aba.getLastRow() + 1, falta = linha + (quantas || 1) - 1 - aba.getMaxRows();
  if (falta > 0) aba.insertRowsAfter(aba.getMaxRows(), falta);
  return linha;
}
/** O mesmo para o lado: a primeira coluna livre. */
function colunaNova_(aba) {
  var col = aba.getLastColumn() + 1;
  if (col > aba.getMaxColumns()) aba.insertColumnsAfter(aba.getMaxColumns(), 1);
  return col;
}
/** Uma linha inteira de uma vez: ou entra toda, ou não entra. valores: { 'Cabeçalho': valor }. */
function escreverLinha_(aba, cols, linha, valores) {
  var v = [];
  for (var i = aba.getLastColumn(); i > 0; i--) v.push('');
  for (var c in valores) if (cols[c]) v[cols[c] - 1] = valores[c];
  aba.getRange(linha, 1, 1, v.length).setValues([v]);
}
/**
 * Muda células de uma linha que já existe, só as pedidas. Se uma falhar, as outras voltam ao que eram.
 * lista: [['Cabeçalho', como era, o que gravar, formato]]. A última é a que diz que a mudança valeu.
 */
function mudarLinha_(aba, cols, linha, lista) {
  var feitas = [];
  try {
    lista.forEach(function (x) {
      var cel = aba.getRange(linha, cols[x[0]]);
      feitas.push([cel, x[1]]);
      cel.setValue(x[2]);
      if (x[3]) cel.setNumberFormat(x[3]);
    });
    SpreadsheetApp.flush();                 // o Google só reclama de uma célula aqui: depois daqui, gravou
  } catch (e) {
    feitas.reverse().forEach(function (x) { try { x[0].setValue(typeof x[1] === 'string' ? texto_(x[1]) : x[1]); } catch (e2) { console.warn('Não voltou: ' + e2.message); } });
    throw e;
  }
}
var FORMATO_DATA = 'dd/MM/yyyy', FORMATO_VALOR = 'R$ #,##0.00';
/** O input date do navegador manda yyyy-mm-dd; na planilha vai data de verdade. */
function dataNaPlanilha_(texto) { return texto ? Utilities.parseDate(texto, fusoPlanilha_(), 'yyyy-MM-dd') : ''; }

/** O que chega da tela é sempre um objeto. Fora disso, alguém chamou por fora. */
function pedido_(f) {
  if (!f || typeof f !== 'object') throw new Error('Solicitação incompleta. Recarregue o app e tente novamente.');
  return f;
}
/**
 * Só quem pode editar a planilha. O Apps Script não tem pergunta para isso: gravar nela o que já está lá
 * falha para quem só pode ver. É para o que mexe FORA da planilha (site, Mercado Livre, fotos, chaves),
 * onde o compartilhamento do Google não chega.
 */
function exigirEdicao_() {
  exigirAcesso_();
  try { var ss = SpreadsheetApp.getActive(); ss.setSpreadsheetTimeZone(ss.getSpreadsheetTimeZone()); }
  catch (e) { throw new Error('Sua conta não pode editar a planilha. Solicite acesso ao proprietário.'); }
}

/** cabeçalho -> coluna (1-based). Lido por nome: inserir coluna não quebra. */
function colunas_(aba) {
  var cab = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  var m = {};
  for (var i = 0; i < cab.length; i++) {
    var n = String(cab[i]).trim();
    if (n) m[n] = i + 1;
  }
  return m;
}

function dados_(aba) {
  var ultima = aba.getLastRow();
  if (ultima < 2) return [];
  return aba.getRange(2, 1, ultima - 1, aba.getLastColumn()).getValues();
}

function proximoId_(aba, colId) {
  var linhas = dados_(aba), maior = 0;
  for (var i = 0; i < linhas.length; i++) {
    var n = parseInt(linhas[i][colId - 1], 10);
    if (!isNaN(n) && n > maior) maior = n;
  }
  return maior + 1;
}

/**
 * O número da próxima linha. O de uma linha apagada não volta: foto, anúncio, comprador e histórico são
 * guardados pelo número, e a bike nova apareceria com os da antiga. Codigo.gs usa a mesma conta.
 */
var ONDE_FICA_O_NUMERO = {
  'Consignações':  ['ID_Consignação', ['Histórico de correções', 'Fotos', 'Kits', 'Anúncios', 'Compradores', 'Posts']],
  'Bicicletas':    ['ID_Bike',        ['Consignações']],
  'Componentes':   ['ID_Componente',  ['Consignações']],
  'Proprietários': ['ID_Cliente',     ['Consignações']]
};
function numeroNovo_(nome) {
  var x = ONDE_FICA_O_NUMERO[nome], ss = SpreadsheetApp.getActive();
  return [nome].concat(x[1]).reduce(function (maior, n) {
    var aba = ss.getSheetByName(n), col = aba && aba.getLastRow() > 1 && colunas_(aba)[x[0]];
    if (!col) return maior;
    return aba.getRange(2, col, aba.getLastRow() - 1, 1).getValues().reduce(function (m, l) { var k = parseInt(l[0], 10); return k > m ? k : m; }, maior);
  }, 0) + 1;
}

function acharLinhaPorId_(aba, colId, alvo) {
  var linhas = dados_(aba);
  for (var i = 0; i < linhas.length; i++) {
    if (String(linhas[i][colId - 1]).trim() === String(alvo).trim()) return i + 2;
  }
  return null;
}
/** Linha copiada à mão deixa duas bikes com o mesmo número: gravar na primeira que aparecer venderia a errada. */
function linhaDaConsignacao_(aba, cols, id) {
  if (!/^(string|number)$/.test(typeof id) || !String(id).trim()) throw new Error('Selecione o item.');
  var c = cols['ID_Consignação'], iguais = dados_(aba).filter(function (l) { return String(l[c - 1]).trim() === String(id).trim(); }).length;
  if (iguais > 1) throw new Error('O número ' + id + ' está em ' + iguais + ' linhas da aba ' + ABAS.consignacoes + '. Corrija a numeração na planilha e tente novamente.');
  return iguais ? acharLinhaPorId_(aba, c, id) : null;
}
/** Quem preenche a planilha à mão escreve "vendido " ou "Vendida": é a mesma situação. O que não for nenhuma das três volta como está. */
function situacao_(v) {
  var s = String(v === undefined || v === null ? '' : v).trim(), n = semAcento_(s);
  return n === 'em estoque' ? 'Em estoque' : /^vendid[oa]$/.test(n) ? 'Vendido' : /^retirad[oa]$/.test(n) ? 'Retirado' : s;
}

/** Saiu mesmo da loja? Linha que sumiu, situação em branco ou coluna renomeada não é venda: é planilha com defeito. */
function saiuDoEstoque_(item) { return !!item && /^(Vendido|Retirado)$/.test(item.status); }

/**
 * Uma gravação por vez. getDocumentLock() pode devolver null em app da Web (está
 * na documentação); aí vale a trava do script, que protege do mesmo jeito.
 */
function travar_() {
  var trava = LockService.getDocumentLock() || LockService.getScriptLock();
  if (!trava.tryLock(20000)) throw new Error('Planilha em uso. Tente novamente.');
  return trava;
}

/**
 * O Apps Script junta as gravações e só depois manda para a planilha. Sem o
 * flush, a trava era solta antes disso, e quem entrasse em seguida lia a
 * planilha velha: dois cadastros no mesmo segundo podiam sair com o mesmo ID.
 */
function soltar_(trava) {
  try { SpreadsheetApp.flush(); } finally { trava.releaseLock(); }
}

/**
 * Resposta perdida: a planilha gravou, mas a internet caiu antes de o celular
 * saber, e a pessoa toca de novo. A tela manda a mesma chave nas duas vezes, e a
 * segunda recebe o resultado da primeira em vez de gravar outra vez.
 */
function jaFeito_(f) {
  var g = null;
  try { g = f.chave && JSON.parse(CacheService.getScriptCache().get('feito_' + String(f.chave).slice(0, 80))); } catch (e) { /* sem cache, segue */ }
  if (!g) return null;
  // mesma chave com outros dados: a pessoa mudou algo entre as duas tentativas
  if (g.pedido !== JSON.stringify(f)) {
    throw new Error('Este registro já foi salvo na consignação ' + (g.resultado.id || f.idCons) +
                    '. Para alterar os dados, use Corrigir no Estoque.');
  }
  return g.resultado;
}
/**
 * O Google pode cortar a execução no meio, sem erro nenhum para tratar. O que esta gravação vai criar
 * fica anotado antes: quem toca de novo termina a mesma, em vez de começar outra ou ser recusado.
 */
function anotarIda_(f, x) {
  try { if (f.chave) CacheService.getScriptCache().put('indo_' + String(f.chave).slice(0, 80), JSON.stringify(x), 21600); } catch (e) { console.warn('Cache indisponível: ' + e.message); }
}
function ondeParou_(f) {
  try { return (f.chave && JSON.parse(CacheService.getScriptCache().get('indo_' + String(f.chave).slice(0, 80)))) || {}; } catch (e) { return {}; }
}
/** Falhar aqui não pode virar erro: a gravação já deu certo. */
function feito_(f, resultado) {
  try {
    if (f.chave) CacheService.getScriptCache().put('feito_' + String(f.chave).slice(0, 80), JSON.stringify({ pedido: JSON.stringify(f), resultado: resultado }), 21600);
  } catch (e) { console.warn('Cache indisponível: ' + e.message); }
  return resultado;
}

/** Confere os cabeçalhos ANTES de gravar: coluna renomeada não pode deixar cadastro pela metade. */
function exigir_(chaveAba, cols, nomes) {
  nomes.forEach(function (n) {
    if (!cols[n]) throw new Error('A coluna "' + n + '" não existe na aba ' + ABAS[chaveAba] + '. Confira o cabeçalho da planilha.');
  });
}

/**
 * O fuso da loja, para saber que horas são. O do projeto não serve: um projeto pode nascer no
 * de outro país, e aí o post sairia em outra hora e o dia viraria antes ou depois da meia-noite.
 */
var FUSO = 'America/Sao_Paulo';
/** Data escrita numa célula vale no fuso da planilha: é a que a pessoa vê ali. Guardado, porque a leitura pergunta em cada linha. */
var FUSO_PLANILHA = '';
function fusoPlanilha_() { return FUSO_PLANILHA || (FUSO_PLANILHA = SpreadsheetApp.getActive().getSpreadsheetTimeZone() || FUSO); }

/** Data da planilha como yyyy-mm-dd, ou '' se vazia ou ilegível. */
function dataIso_(v) {
  if (v instanceof Date && !isNaN(v)) {
    return Utilities.formatDate(v, fusoPlanilha_(), 'yyyy-MM-dd');
  }
  var s = String(v).trim(), m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return m[0];
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) {
    return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  }
  return '';
}

/**
 * Valor da planilha como número, ou 0 se vazio ou ilegível.
 *
 * Célula digitada como texto ("R$ 12.500,00", "12.500") não chega como número,
 * e Number("12.500") daria 12,5. Mesma leitura do fmt_valor() do pipeline.
 */
function numero_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  var s = String(v === null || v === undefined ? '' : v).replace(/R\$|\s/g, '');
  if (s.indexOf('.') >= 0 && s.indexOf(',') >= 0) {
    // os dois separadores: o que vem por último é o decimal
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (/^\d{1,3}([.,]\d{3})+$/.test(s)) {
    s = s.replace(/[.,]/g, '');            // só separador de milhar
  } else {
    s = s.replace(',', '.');
  }
  return Number(s) || 0;
}

/**
 * Uma linha da aba Consignações no formato que a tela usa.
 *
 * O mesmo formato serve para listar (aba Estoque) e para conferir, na hora de
 * gravar uma correção, se a linha ainda é a que a pessoa viu.
 */
function registro_(linha, cols) {
  function v(nome) { return cols[nome] ? linha[cols[nome] - 1] : ''; }
  return {
    id:      String(v('ID_Consignação')).trim(),
    tipo:    String(v('Tipo')).trim(),
    item:    String(v('Item / Produto')).trim(),
    dono:    String(v('Proprietário')).trim(),
    donoId:  String(v('ID_Cliente')).trim(),
    idBike:  String(v('ID_Bike')).trim(),
    idComp:  String(v('ID_Componente')).trim(),
    valor:   numero_(v('Valor (R$)')),
    status:  situacao_(v('Status')),
    entrada: dataIso_(v('Data Entrada')),
    saida:   dataIso_(v('Data Saída')),
    loja:    String(v('Loja')).trim(),
    obs:     String(v('Observações')).trim()
  };
}

// --------------------------------------------------------------- validação
//
// A tela já confere quase tudo, mas qualquer pessoa com acesso à planilha
// consegue chamar estas funções direto pelo console do navegador. O servidor
// é a última barreira, então confere de novo.

// Abaixo de R$ 10 o pipeline lê o valor como ausente (transform.fmt_valor),
// e uma venda "sem valor" derruba a verificação pós-carga.
var VALOR_MIN = 10, VALOR_MAX = 1000000;

function valorValido_(v, rotulo) {
  var n = Number(v);
  if (!isFinite(n) || n < VALOR_MIN || n > VALOR_MAX) {
    throw new Error((rotulo || 'O valor') + ' precisa estar entre R$ ' + VALOR_MIN +
                    ' e R$ 1.000.000. Digite só números, sem ponto de milhar: 24900.');
  }
  // R$ 18.900,555 entraria na planilha, e nenhum lugar aceitaria anunciar por ele
  if (Math.abs(n * 100 - Math.round(n * 100)) > 0.001) throw new Error((rotulo || 'O valor') + ' tem mais de duas casas depois da vírgula.');
  return n;
}

function hojeIso_() {
  return Utilities.formatDate(new Date(), FUSO, 'yyyy-MM-dd');
}

/** yyyy-mm-dd válida, entre 2020 e hoje (o pipeline descarta fora de 2020–2030). */
function dataValida_(texto, rotulo) {
  var m = String(texto || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  var d = m && new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (!m || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) {
    throw new Error(rotulo + ' inválida.');
  }
  if (texto < '2020-01-01') throw new Error(rotulo + ' anterior a 2020.');
  if (texto > hojeIso_()) throw new Error(rotulo + ' no futuro.');
  return texto;
}

/**
 * Texto livre como TEXTO na planilha. O Google lê o que chega como se alguém tivesse digitado: "=...",
 * "- pago no pix" viram fórmula (#ERROR!), "15/10", "10/2026" e "mar 2020" viram data, "12:30" vira hora,
 * "50%" vira 0,5 e "0349..." perde o zero. O apóstrofo no começo não aparece na célula nem na leitura.
 * Número inteiro simples segue como número: é assim que tamanho e ano já estão na planilha.
 */
var VIRA_OUTRA_COISA = new RegExp([
  "^[=+\\-@']", '^0\\d', '^(?=.*\\D)[\\d.,:\\/\\-%\\s]*\\d[\\d.,:\\/\\-%\\s]*$', '^\\d+([.,]\\d+)?e[+\\-]?\\d+$', '^(r\\$|us\\$|\\$|€|£)\\s*[\\d.,]+$',
  '^\\d{1,2}(:\\d\\d)+\\s*[ap]\\.?m\\.?$', '^(true|false|verdadeiro|falso)$',
  '^\\d{1,2}(\\s+de)?[\\s.\\/\\-]*(jan|fev|feb|mar|abr|apr|mai|may|jun|jul|ago|aug|set|sep|out|oct|nov|dez|dec)', '^(jan|fev|feb|mar|abr|apr|mai|may|jun|jul|ago|aug|set|sep|out|oct|nov|dez|dec)[a-zç]*\\.?(\\s+de)?[\\s.\\/\\-]*\\d'
].join('|'), 'i');
function texto_(v) {
  var s = String(v === null || v === undefined ? '' : v).trim();
  return VIRA_OUTRA_COISA.test(s) ? "'" + s : s;
}
/** Em célula já marcada como texto ('@'), nas abas que são só do app: ali o Google não mexe em número nem em data, só em fórmula. */
function textoPuro_(v) {
  var s = String(v === null || v === undefined ? '' : v).trim();
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}
/** O caminho de volta: em célula já marcada como texto o apóstrofo pode ficar, e não é da pessoa. */
function semAspa_(v) {
  var s = String(v);
  return s.charAt(0) === "'" && VIRA_OUTRA_COISA.test(s.slice(1)) ? s.slice(1) : s;
}

/** A célula aceita 50 mil letras; um texto colado por engano não pode ir parar lá. */
var TEXTO_MAX = 1000;
function limitar_(f) {
  for (var k in f) {
    if (typeof f[k] === 'string' && f[k].length > TEXTO_MAX) throw new Error('Texto longo demais: o limite é de 1.000 letras por campo.');
  }
}

/** Telefone sempre como texto: "+55..." e "034..." perdiam o + e o zero. */
function telefone_(v) {
  var s = String(v || '').trim();
  return s ? "'" + s : '';
}

function semAcento_(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Bicicletas ou componentes, só com os campos pedidos: { chave: 'Cabeçalho' }.
 * O painel da tela conta por marca, categoria, tamanho, material e ano.
 */
function itens_(chaveAba, campos) {
  var aba = aba_(chaveAba), cols = colunas_(aba);
  return dados_(aba).map(function (linha) {
    var x = {};
    for (var k in campos) x[k] = cols[campos[k]] ? String(linha[cols[campos[k]] - 1]).trim() : '';
    return x;
  });
}

/** Ano de fabricação, ou 0. Um ano digitado errado (20023) esticaria o gráfico. */
function anoValido_(v) {
  var n = Math.floor(Number(v));
  return n >= 1950 && n <= new Date().getFullYear() + 2 ? n : 0;
}

function unicos_(itens, campo) {
  var vistos = {}, saida = [];
  itens.forEach(function (x) {
    if (x[campo] && !vistos[x[campo]]) { vistos[x[campo]] = true; saida.push(x[campo]); }
  });
  return saida.sort();
}


// ------------------------------------------------------- o que a tela carrega

/**
 * Quem está usando o app. Com "executar como o usuário que acessa", é a conta
 * Google com que o link foi aberto — e no celular, com várias contas logadas,
 * nem sempre é a que a pessoa acha. Mostrar o e-mail tira a dúvida.
 */
function usuario_() {
  var email = '', url = '';
  try { email = Session.getActiveUser().getEmail() || ''; } catch (e) {}
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) {}
  var ss = SpreadsheetApp.getActive(), link = '', pref = {};
  try { link = ss.getUrl(); } catch (e) {}
  try { var p = PropertiesService.getUserProperties(); for (var k in PREFERENCIAS) pref[k] = p.getProperty(k) || ''; } catch (e) {}
  return { email: email, planilha: ss.getName(), link: link, url: url, tema: pref.tema || '', inicio: pref.inicio || '' };
}

/** O que cada pessoa escolhe em Configurações, guardado na conta dela: um aparelho novo já abre do mesmo jeito. */
var PREFERENCIAS = {
  tema:   ['sistema', 'claro', 'escuro'],
  inicio: ['inicio', 'post', 'post/agenda', 'painel/geral', 'painel/financeiro', 'painel/estoque', 'painel/produtos', 'entrada', 'saida', 'estoque', 'clientes', 'chat']
};
function salvarPreferencia(chave, valor) {
  if (!PREFERENCIAS.hasOwnProperty(chave) || PREFERENCIAS[chave].indexOf(valor) < 0) throw new Error('Preferência inválida.');
  PropertiesService.getUserProperties().setProperty(chave, valor);
  return valor;
}

/** A meta de receita do mês é da loja, a mesma para todos. Vazia, o app usa a média dos meses fechados. */
var META_MIN = 1000, META_MAX = 10000000;
function metaDaLoja_() { return Number(PropertiesService.getScriptProperties().getProperty('META_MES')) || 0; }
function salvarMeta(valor) {
  exigirEdicao_();
  var props = PropertiesService.getScriptProperties(), n = Number(valor);
  if (valor === '' || valor === null || valor === undefined) { props.deleteProperty('META_MES'); return 0; }
  if (typeof valor === 'object' || !isFinite(n) || n < META_MIN || n > META_MAX) throw new Error('A meta precisa estar entre R$ 1.000 e R$ 10.000.000.');
  props.setProperty('META_MES', String(Math.round(n)));
  return metaDaLoja_();
}

/** Sem foto o estoque abre do mesmo jeito: falta do Fichas.gs ou do Supabase não pode fechar o app. */
function fotosOuNada_() {
  try { return typeof fotosDaLoja_ === 'function' ? fotosDaLoja_() : {}; } catch (e) { console.warn('Fotos: ' + e.message); return {}; }
}

function carregarOpcoes() {
  var abaCons = aba_('consignacoes');
  var colsCons = colunas_(abaCons);
  exigir_('consignacoes', colsCons, ['ID_Consignação', 'Item / Produto', 'Status']);
  var linhas = dados_(abaCons);

  var donos = [];
  var abaProp = aba_('proprietarios');
  var colsProp = colunas_(abaProp);
  exigir_('proprietarios', colsProp, ['ID_Cliente', 'Nome']);
  var linhasProp = dados_(abaProp);
  for (var i = 0; i < linhasProp.length; i++) {
    var id = String(linhasProp[i][colsProp['ID_Cliente'] - 1]).trim();
    var nome = String(linhasProp[i][colsProp['Nome'] - 1]).trim();
    if (id && nome) donos.push({ id: id, nome: nome });
  }
  donos.sort(function (a, b) { return a.nome.localeCompare(b.nome); });

  // Todas as consignações, da mais recente para a mais antiga. A tela tira
  // daqui o estoque (aba Fechar e aba Estoque) e o que pode ser corrigido.
  // Lido da planilha e não do banco: o banco só sincroniza a cada 2h, e quem
  // acabou de cadastrar espera ver o item na hora.
  var registros = [];
  for (var j = linhas.length - 1; j >= 0; j--) {
    var r = registro_(linhas[j], colsCons);
    if (r.id) registros.push(r);
  }

  // cada aba é lida uma vez só; daqui saem as sugestões do formulário e o painel
  var bikes = itens_('bicicletas', { id: 'ID_Bike', marca: 'Marca', categoria: 'Categoria',
                                     tamanho: 'Tamanho', material: 'Material', ano: 'Ano', modelo: 'Modelo' });
  var comps = itens_('componentes', { id: 'ID_Componente', marca: 'Marca', categoria: 'Categoria' });
  bikes.forEach(function (b) { b.ano = anoValido_(b.ano); });
  var comId = function (x) { return x.id; };

  return {
    versao: VERSAO,
    velhos: partesVelhas_(),
    usuario: usuario_(),
    agora: Utilities.formatDate(new Date(), FUSO, "yyyy-MM-dd'T'HH:mm"),
    conferencias: conferencias_(),
    fotos: fotosOuNada_(),
    avisos: typeof avisosLigados_ === 'function' ? avisosLigados_() : null,
    avisosPara: typeof avisosPara_ === 'function' ? avisosPara_() : '',
    meta: metaDaLoja_(),
    copia: typeof estadoCopia_ === 'function' ? estadoCopia_() : null,
    donos: donos,
    registros: registros,
    bikes: bikes.filter(comId),
    comps: comps.filter(comId),
    marcas:         unicos_(bikes, 'marca').concat(unicos_(comps, 'marca')).sort(),
    categoriasBike: unicos_(bikes, 'categoria'),
    materiais:      unicos_(bikes, 'material'),
    tamanhos:       unicos_(bikes, 'tamanho'),
    categoriasComp: unicos_(comps, 'categoria'),
    hoje: hojeIso_()
  };
}


// ------------------------------------------------------------- nova entrada

function registrarEntrada(f) {
  pedido_(f);
  var trava = travar_();

  var novas = [];                                   // linhas criadas nesta entrada, para voltar atrás
  try {
    var repetida = jaFeito_(f);
    if (repetida) return repetida;
    limitar_(f);
    if (!String(f.descricao || '').trim()) throw new Error('Informe a descrição do item.');
    if (f.tipo !== TIPO_BIKE && f.tipo !== TIPO_COMP) throw new Error('Selecione bicicleta ou componente.');
    valorValido_(f.valor);
    dataValida_(f.dataEntrada, 'Data de entrada');
    if (!f.donoId && !String(f.donoNovo || '').trim()) throw new Error('Informe o proprietário.');

    var ehBike = (f.tipo === TIPO_BIKE), chaveItem = ehBike ? 'bicicletas' : 'componentes', colIdItem = ehBike ? 'ID_Bike' : 'ID_Componente';
    if (ehBike && String(f.ano || '').trim() && !anoValido_(f.ano)) throw new Error('Ano de fabricação inválido: ' + f.ano + '.');
    var abaProp = aba_('proprietarios'), abaItem = aba_(chaveItem), abaCons = aba_('consignacoes');
    var colsProp = colunas_(abaProp), colsItem = colunas_(abaItem), colsCons = colunas_(abaCons);
    exigir_('proprietarios', colsProp, ['ID_Cliente', 'Nome']);
    exigir_(chaveItem, colsItem, [colIdItem, 'Nome/Descrição', 'Status'].concat(
      f.marca ? 'Marca' : [], f.categoria ? 'Categoria' : [], ehBike && f.modelo ? 'Modelo' : [],
      ehBike && f.ano ? 'Ano' : [], ehBike && f.tamanho ? 'Tamanho' : [], ehBike && f.material ? 'Material' : []));
    exigir_('consignacoes', colsCons, ['ID_Consignação', colIdItem, 'ID_Cliente', 'Tipo',
      'Item / Produto', 'Proprietário', 'Status', 'Valor (R$)', 'Data Entrada'].concat(f.observacoes ? 'Observações' : []));
    var ia = ondeParou_(f);                         // vazio, a não ser que o Google tenha cortado esta mesma entrada no meio
    function pronta(idCons) {
      return feito_(f, {
        msg: 'Consignação ' + idCons + ', ' + (ehBike ? 'bike' : 'componente') + ' ' + ia.idItem + '.',
        id: idCons, idItem: ia.idItem, bike: ehBike, idCliente: ia.idCliente, donoNovo: !f.donoId      // é o que o "Desfazer" pede (desfazerEntrada)
      });
    }

    // 1. o dono, se for novo
    var nomeDono = '', donos = dados_(abaProp), donoDe = function (l) { return String(l[colsProp['Nome'] - 1]).trim(); };
    if (f.donoId) {
      var dono = donos.filter(function (x) { return String(x[colsProp['ID_Cliente'] - 1]).trim() === String(f.donoId).trim(); })[0];
      if (!dono) throw new Error('Proprietário ' + f.donoId + ' não encontrado. Recarregue o app.');
      ia.idCliente = String(f.donoId).trim(); nomeDono = donoDe(dono);
    } else {
      // mesmo nome, ignorando maiúsculas, acentos e espaços: é a mesma pessoa
      var igual = donos.filter(function (x) { return semAcento_(donoDe(x)) === semAcento_(f.donoNovo); })[0];
      nomeDono = String(f.donoNovo).trim();
      if (igual && !(ia.idCliente && String(igual[colsProp['ID_Cliente'] - 1]).trim() === ia.idCliente)) {
        throw new Error('Já existe o proprietário "' + donoDe(igual) + '". Selecione na lista.');
      }
      if (!igual) {
        ia = { idCliente: String(numeroNovo_(ABAS.proprietarios)) };
        anotarIda_(f, ia);
        var linhaProp = linhaNova_(abaProp);
        novas.push([abaProp, linhaProp]);
        escreverLinha_(abaProp, colsProp, linhaProp, { 'ID_Cliente': ia.idCliente, 'Nome': texto_(nomeDono), 'Contato': telefone_(f.donoContato), 'Cidade': texto_(f.donoCidade) });
      }
    }

    // a consignação é a última a ser gravada: se ela já está lá, só faltou a resposta
    if (ia.idItem) {
      var ja = dados_(abaCons).map(function (l) { return registro_(l, colsCons); }).filter(function (r) {
        return (ehBike ? r.idBike : r.idComp) === ia.idItem && r.donoId === ia.idCliente && r.item === String(f.descricao).trim() && r.valor === Number(f.valor) && r.entrada === f.dataEntrada;
      })[0];
      if (ja) return pronta(ja.id);
    }

    // 2. o item
    var guardado = ia.idItem && acharLinhaPorId_(abaItem, colsItem[colIdItem], ia.idItem);
    if (!guardado || String(abaItem.getRange(guardado, colsItem['Nome/Descrição']).getValue()).trim() !== String(f.descricao).trim()) {
      ia.idItem = String(numeroNovo_(ABAS[chaveItem]));
      anotarIda_(f, ia);
      var linhaItem = linhaNova_(abaItem), item = { 'Nome/Descrição': texto_(f.descricao), 'Marca': texto_(f.marca), 'Categoria': texto_(f.categoria), 'Status': 'Em estoque' };
      item[colIdItem] = ia.idItem;
      if (ehBike) { item['Modelo'] = texto_(f.modelo); item['Ano'] = anoValido_(f.ano) || ''; item['Tamanho'] = texto_(f.tamanho); item['Material'] = texto_(f.material); }
      novas.push([abaItem, linhaItem]);
      escreverLinha_(abaItem, colsItem, linhaItem, item);
    }

    // 3. a consignação
    var idCons = String(numeroNovo_(ABAS.consignacoes)), linhaCons = linhaNova_(abaCons);
    var nova = { 'ID_Consignação': idCons, 'ID_Cliente': ia.idCliente, 'Tipo': f.tipo, 'Item / Produto': texto_(f.descricao), 'Proprietário': texto_(nomeDono), 'Status': 'Em estoque',
                 'Valor (R$)': Number(f.valor), 'Data Entrada': dataNaPlanilha_(f.dataEntrada), 'Observações': texto_(f.observacoes) };
    nova[colIdItem] = ia.idItem;
    novas.push([abaCons, linhaCons]);
    escreverLinha_(abaCons, colsCons, linhaCons, nova);
    abaCons.getRange(linhaCons, colsCons['Valor (R$)']).setNumberFormat(FORMATO_VALOR);
    abaCons.getRange(linhaCons, colsCons['Data Entrada']).setNumberFormat(FORMATO_DATA);
    SpreadsheetApp.flush();                         // o Google só reclama de uma célula aqui
    return pronta(idCons);
  } catch (e) {
    // falhou no meio: apaga o que já tinha criado, senão sobra dono ou item sem consignação
    if (novas.length) {
      novas.reverse().forEach(function (x) { if (x[0].getLastRow() >= x[1]) x[0].deleteRow(x[1]); });
      anotarIda_(f, {});
    }
    throw e;
  } finally {
    soltar_(trava);
  }
}


// --------------------------------------------------------- fechar saída

/**
 * Fecha a consignação como Vendido ou Retirado.
 *
 * Canal só faz sentido em venda. Em retirada a coluna Loja fica VAZIA — foi
 * justamente digitar "retirada" ali que produziu os 6 registros com o
 * movimento na coluna do canal.
 *
 * O comprador é opcional e vai para uma aba à parte, só depois de a venda estar
 * gravada: se ele não entrar, a venda continua valendo e a mensagem conta.
 */
function registrarSaida(f) {
  pedido_(f);
  var msg = fecharSaida_(f), nome = String(f.compradorNome || '').trim(), contato = String(f.compradorContato || '').trim();
  if (f.status !== 'Vendido' || !(nome || contato)) {
    // reaberta à mão e fechada de novo: quem comprou da outra vez não é mais o comprador
    try { if (typeof esquecerComprador_ === 'function') esquecerComprador_(f.idCons); }
    catch (e) { console.warn('Comprador: ' + e.message); return msg + ' O comprador da venda anterior não foi removido da ficha da bike.'; }
    return msg;
  }
  try { guardarComprador_(f.idCons, nome, contato); return msg; }
  catch (e) { console.warn('Comprador: ' + e.message); return msg + ' O comprador não foi salvo. Adicione pela ficha da bike.'; }
}
function fecharSaida_(f) {
  var trava = travar_();

  try {
    var repetida = jaFeito_(f);
    if (repetida) return repetida;
    limitar_(f);
    if (f.status !== 'Vendido' && f.status !== 'Retirado') throw new Error('Selecione vendido ou retirado.');
    dataValida_(f.dataSaida, 'Data de saída');
    if (f.status === 'Vendido' && CANAIS_VALIDOS.indexOf(f.canal) < 0) throw new Error('Informe o canal da venda.');
    if (f.valor !== undefined && f.valor !== null && String(f.valor) !== '') valorValido_(f.valor);

    var abaCons = aba_('consignacoes');
    var cols = colunas_(abaCons);
    exigir_('consignacoes', cols, ['ID_Consignação', 'Status', 'Data Entrada', 'Data Saída', 'Valor (R$)', 'Loja', 'Observações']);
    var linha = linhaDaConsignacao_(abaCons, cols, f.idCons);
    if (!linha) throw new Error('Consignação ' + f.idCons + ' não encontrada.');

    var era = abaCons.getRange(linha, 1, 1, abaCons.getLastColumn()).getValues()[0], r = registro_(era, cols);
    // a mesma saída, que o Google cortou depois de gravar: só falta a aba do item
    var comecou = ondeParou_(f).saida, cortada = comecou && r.status === f.status && r.saida === f.dataSaida;
    if (r.status !== 'Em estoque' && !cortada) throw new Error('A consignação ' + f.idCons + ' já está como "' + r.status + '".');
    if (!cortada) {
      if (r.entrada && f.dataSaida < r.entrada) {
        throw new Error('A data de saída é anterior à entrada (' + r.entrada.split('-').reverse().join('/') + ').');
      }
      // venda sem valor não entra na receita e derruba a conferência da carga
      if (f.status === 'Vendido' && !f.valor && r.valor < VALOR_MIN) throw new Error('Informe o valor da venda.');

      anotarIda_(f, { saida: true });
      var antes = function (nome) { return era[cols[nome] - 1]; }, nota = String(f.observacoes || '').trim();
      var lista = [['Data Saída', antes('Data Saída'), dataNaPlanilha_(f.dataSaida), FORMATO_DATA]];
      if (f.valor) lista.push(['Valor (R$)', antes('Valor (R$)'), Number(f.valor), FORMATO_VALOR]);
      lista.push(['Loja', antes('Loja'), f.status === 'Vendido' ? f.canal : '']);
      // soma à observação da entrada ("risco no quadro"), que antes era apagada
      if (obsDaSaida_(r.obs, nota) !== r.obs) lista.push(['Observações', antes('Observações'), texto_(obsDaSaida_(r.obs, nota))]);
      lista.push(['Status', antes('Status'), f.status]);          // por último: é ela que diz que saiu
      lembrarSaida_(f, r, nota, comecou);
      mudarLinha_(abaCons, cols, linha, lista);
    }

    // o onEdit não dispara em escrita por script: propaga aqui
    return feito_(f, 'Consignação ' + f.idCons + ' fechada.' + propagarOuAvisar_(abaCons, cols, linha, f.status));
  } finally {
    soltar_(trava);
  }
}

/** A consignação já está gravada e é ela que vale: a cópia na aba do item não pode fazer parecer que não deu certo. */
function propagarOuAvisar_(abaCons, cols, linha, status) {
  try {
    try { propagar_(abaCons, cols, linha, status); SpreadsheetApp.flush(); }
    catch (e) { propagar_(abaCons, cols, linha, status); SpreadsheetApp.flush(); }        // o Google tropeça uma vez e volta
    return '';
  } catch (e) { console.warn('Situação do item: ' + e.message); return ' A situação na aba do item não foi atualizada: ' + e.message; }
}

/**
 * Copia o status para a aba do item, só quando esta é a passagem mais recente
 * dele pela loja. Corrigir a venda antiga de uma bike que voltou não pode mudar
 * o status de agora. É a mesma regra do propagarStatus_ do Codigo.gs.
 */
function propagar_(abaCons, cols, linha, status) {
  var linhas = dados_(abaCons), esta = linhas[linha - 2];
  var numero = function (l) { return parseInt(l[cols['ID_Consignação'] - 1], 10) || 0; };
  var destinos = [
    { colFk: 'ID_Bike',       aba: 'bicicletas',  colId: 'ID_Bike' },
    { colFk: 'ID_Componente', aba: 'componentes', colId: 'ID_Componente' }
  ];
  for (var i = 0; i < destinos.length; i++) {
    var d = destinos[i];
    if (!cols[d.colFk]) continue;
    var idItem = String(esta[cols[d.colFk] - 1]).trim();
    if (!idItem) continue;
    var temOutraDepois = linhas.some(function (l) {
      return String(l[cols[d.colFk] - 1]).trim() === idItem && numero(l) > numero(esta);
    });
    if (temOutraDepois) continue;
    var abaItem = aba_(d.aba);
    var colsItem = colunas_(abaItem);
    exigir_(d.aba, colsItem, [d.colId, 'Status']);
    var linhaItem = acharLinhaPorId_(abaItem, colsItem[d.colId], idItem);
    if (linhaItem) abaItem.getRange(linhaItem, colsItem['Status']).setValue(status);
  }
}


// ------------------------------------------------------------ correção

var CAMPOS_CORRIGIVEIS = {
  item:    'Item / Produto',
  valor:   'Valor (R$)',
  entrada: 'Data Entrada',
  saida:   'Data Saída',
  loja:    'Loja',
  obs:     'Observações',
  status:  'Status',
  donoId:  'ID_Cliente'
};
/** O que mora na aba do item, e não na da consignação. */
var CAMPOS_BIKE = { marca: 'Marca', modelo: 'Modelo', categoria: 'Categoria', ano: 'Ano', tamanho: 'Tamanho', material: 'Material' };
var CAMPOS_COMP = { marca: 'Marca', categoria: 'Categoria' };
var STATUS_VALIDOS = ['Em estoque', 'Vendido', 'Retirado'];
var CANAIS_VALIDOS = ['Física', 'Online'];

function nomeDoDono_(id) {
  var aba = aba_('proprietarios'), cols = colunas_(aba);
  exigir_('proprietarios', cols, ['ID_Cliente', 'Nome']);
  var linha = acharLinhaPorId_(aba, cols['ID_Cliente'], normalizar_('donoId', id));
  if (!linha) throw new Error('Proprietário ' + id + ' não encontrado.');
  return String(aba.getRange(linha, cols['Nome']).getValue()).trim();
}

/**
 * Corrige uma consignação já gravada.
 *
 * Recebe o registro como a pessoa o viu (`antes`) e como ela quer que fique
 * (`depois`). Marca, tamanho e o resto da aba do item vêm à parte, em
 * `itemAntes` e `itemDepois`. Antes de gravar, confere campo a campo se a planilha ainda está
 * como `antes`: se alguém mudou a mesma linha nesse meio-tempo, recusa em vez
 * de sobrescrever calado.
 *
 * Toda alteração vai para a aba "Histórico de correções". A planilha não
 * guarda versões, e foi a falta de rastro que tornou a auditoria de setembro
 * tão trabalhosa.
 */
function corrigirRegistro(f) {
  pedido_(f); pedido_(f.antes); pedido_(f.depois);
  var trava = travar_();

  try {
    var abaCons = aba_('consignacoes');
    var cols = colunas_(abaCons);
    var linha = linhaDaConsignacao_(abaCons, cols, f.id);
    if (!linha) throw new Error('Consignação ' + f.id + ' não encontrada.');

    var valores = abaCons.getRange(linha, 1, 1, abaCons.getLastColumn()).getValues()[0];
    var atual = registro_(valores, cols);

    // pedidos: tudo o que a pessoa mudou na tela. mudancas: o que ainda não está assim na planilha.
    var mudancas = [], pedidos = {};
    for (var campo in CAMPOS_CORRIGIVEIS) {
      if (!(campo in f.depois)) continue;
      var antes = normalizar_(campo, f.antes[campo]);
      var depois = normalizar_(campo, f.depois[campo]);
      if (antes === depois) continue;
      var um = {}; um[campo] = depois; limitar_(um);
      pedidos[campo] = true;
      // já está como se pediu: é a segunda tentativa de uma gravação que deu certo
      if (normalizar_(campo, atual[campo]) === depois) continue;
      if (normalizar_(campo, atual[campo]) !== antes) {
        throw new Error('Este registro foi alterado por outra pessoa enquanto você corrigia. ' +
                        'Feche e abra novamente para ver a versão atual.');
      }
      mudancas.push({ campo: campo, antes: antes, depois: depois });
    }
    var nomeDono = pedidos.donoId ? nomeDoDono_(f.depois.donoId) : null;
    if (nomeDono === atual.dono) nomeDono = null;
    var peca = mudancasDoItem_(abaCons, cols, valores, f);          // recusa aqui, antes de qualquer gravação

    if (!mudancas.length) {
      // o número do dono entrou e o nome não: sem isto, a bike ficaria com o número de um e o nome de outro
      if (nomeDono !== null) mudarLinha_(abaCons, cols, linha, [['Proprietário', valores[cols['Proprietário'] - 1], texto_(nomeDono)]]);
      // a tentativa anterior gravou e caiu antes de chegar na aba do item
      var resto = propagarCorrecao_(abaCons, cols, linha, pedidos, atual);
      if (!peca.mudancas.length) return 'Nenhuma alteração.' + resto;
      mudarLinha_(peca.aba, peca.cols, peca.linha, peca.lista);
      return corrigida_(f.id, peca.mudancas.length) + resto + anotarOuAvisar_(f.id, peca.mudancas);
    }

    // o estado final, para validar o conjunto e não só cada campo
    var fim = {};
    for (var k in atual) fim[k] = normalizar_(k, atual[k]);
    for (var i = 0; i < mudancas.length; i++) fim[mudancas[i].campo] = mudancas[i].depois;

    // Em estoque não tem saída nem canal; retirada não tem canal. Limpar aqui
    // evita reabrir um item e deixar a data de saída antiga para trás.
    if (fim.status === 'Em estoque') { fim.saida = ''; fim.loja = ''; }
    if (fim.status === 'Retirado') fim.loja = '';
    acrescentarLimpeza_(mudancas, atual, fim, ['saida', 'loja']);

    if (STATUS_VALIDOS.indexOf(fim.status) < 0) throw new Error('Status inválido: ' + fim.status);
    if (!fim.item) throw new Error('A descrição não pode ficar vazia.');
    if (pedidos.valor) valorValido_(f.depois.valor);
    // valor vazio ou torto na planilha não impede de corrigir o dono ou a observação; venda sem valor, sim
    else if (pedidos.status && fim.status === 'Vendido') valorValido_(fim.valor);
    // data mudada precisa ser válida; vazia só para saída de item em estoque
    if (mudancas.some(function (m) { return m.campo === 'entrada'; })) dataValida_(fim.entrada, 'Data de entrada');
    if (fim.saida && mudancas.some(function (m) { return m.campo === 'saida'; })) dataValida_(fim.saida, 'Data de saída');
    if (fim.status !== 'Em estoque' && !fim.saida) throw new Error('Informe a data de saída.');
    if (fim.status === 'Vendido' && CANAIS_VALIDOS.indexOf(fim.loja) < 0) {
      throw new Error('Informe o canal da venda.');
    }
    if (fim.entrada && fim.saida && fim.saida < fim.entrada) {
      throw new Error('A data de saída é anterior à data de entrada.');
    }

    // grava, com a situação por último
    exigir_('consignacoes', cols, mudancas.map(function (m) { return CAMPOS_CORRIGIVEIS[m.campo]; }).concat(nomeDono === null ? [] : 'Proprietário'));
    var lista = mudancas.map(function (m) {
      var col = CAMPOS_CORRIGIVEIS[m.campo], era = valores[cols[col] - 1];
      if (m.campo === 'valor') return [col, era, Number(m.depois), FORMATO_VALOR];
      if (m.campo === 'entrada' || m.campo === 'saida') return [col, era, dataNaPlanilha_(m.depois), FORMATO_DATA];
      return [col, era, m.campo === 'item' || m.campo === 'obs' ? texto_(m.depois) : m.depois];
    });
    if (nomeDono !== null) {
      lista.push(['Proprietário', valores[cols['Proprietário'] - 1], texto_(nomeDono)]);
      mudancas.push({ campo: 'dono', antes: atual.dono, depois: nomeDono });
    }
    lista.sort(function (a, b) { return (a[0] === 'Status') - (b[0] === 'Status'); });
    mudarLinha_(abaCons, cols, linha, lista);

    // daqui em diante a correção já vale: o que falhar vira recado, e não erro
    var recado = propagarCorrecao_(abaCons, cols, linha, pedidos, fim);
    if (peca.mudancas.length) {
      try { mudarLinha_(peca.aba, peca.cols, peca.linha, peca.lista); mudancas = mudancas.concat(peca.mudancas); }
      catch (e) { recado += ' Os dados da aba do item não foram atualizados: ' + e.message; }
    }
    recado += anotarOuAvisar_(f.id, mudancas);
    if (pedidos.status && fim.status !== 'Vendido' && typeof esquecerComprador_ === 'function') {
      try { esquecerComprador_(f.id); } catch (e) { console.warn('Comprador: ' + e.message); }
    }
    return corrigida_(f.id, mudancas.length) + recado +
           (pedidos.status && fim.status === 'Em estoque' && typeof ABA_ANUNCIOS === 'string' ? aindaForaDoAr_(f.id) : '');
  } finally {
    soltar_(trava);
  }
}
function corrigida_(id, n) { return 'Consignação ' + id + ' corrigida (' + n + (n === 1 ? ' alteração).' : ' alterações).'); }
/**
 * Marca, modelo, categoria, ano, tamanho e material. A mesma bike pode ter voltado à loja: os dados são dela, e valem para
 * todas as passagens. Só lê e confere; quem grava é corrigirRegistro.
 */
function mudancasDoItem_(abaCons, cols, valores, f) {
  var nada = { mudancas: [] };
  if (!f.itemDepois) return nada;
  pedido_(f.itemAntes); pedido_(f.itemDepois);
  var id = function (col) { return cols[col] ? String(valores[cols[col] - 1]).trim() : ''; }, bike = id('ID_Bike'), comp = id('ID_Componente');
  if (!bike && !comp) throw new Error('Este registro não aponta para nenhum item nas abas de bicicletas e componentes.');
  var chave = bike ? 'bicicletas' : 'componentes', colId = bike ? 'ID_Bike' : 'ID_Componente', campos = bike ? CAMPOS_BIKE : CAMPOS_COMP;
  var aba = aba_(chave), colsItem = colunas_(aba), linha = acharLinhaPorId_(aba, colsItem[colId], bike || comp), mudancas = [], lista = [];
  if (!linha) throw new Error((bike ? 'A bike ' : 'O componente ') + (bike || comp) + ' não está na aba ' + ABAS[chave] + '.');
  limitar_(f.itemDepois);
  var celulas = aba.getRange(linha, 1, 1, aba.getLastColumn()).getValues()[0];
  // ano torto na planilha chega à tela vazio: aqui ele também conta como vazio
  var limpo = function (campo, v) { return campo === 'ano' ? String(anoValido_(v) || '') : String(v === null || v === undefined ? '' : v).trim(); };
  for (var campo in campos) {
    if (!(campo in f.itemDepois)) continue;
    var antes = limpo(campo, f.itemAntes[campo]), quer = String(f.itemDepois[campo] === null || f.itemDepois[campo] === undefined ? '' : f.itemDepois[campo]).trim(), depois = limpo(campo, quer);
    if (campo === 'ano' && quer && quer !== '0' && !depois) throw new Error('Ano de fabricação inválido: ' + quer + '.');
    if (antes === depois) continue;
    exigir_(chave, colsItem, [campos[campo]]);
    var era = celulas[colsItem[campos[campo]] - 1], atual = limpo(campo, era);
    if (atual === depois) continue;                                  // a tentativa anterior já gravou
    if (atual !== antes) throw new Error('Este registro foi alterado por outra pessoa enquanto você corrigia. Feche e abra novamente para ver a versão atual.');
    mudancas.push({ campo: campo, antes: antes, depois: depois });
    lista.push([campos[campo], era, campo === 'ano' ? Number(depois) || '' : texto_(depois)]);
  }
  return { mudancas: mudancas, lista: lista, aba: aba, cols: colsItem, linha: linha };
}
/** A descrição e a situação vivem também na aba do item. */
function propagarCorrecao_(abaCons, cols, linha, pedidos, fim) {
  var recado = '';
  if (pedidos.item) try { atualizarItem_(abaCons, cols, linha, 'Nome/Descrição', texto_(fim.item)); SpreadsheetApp.flush(); } catch (e) { recado = ' A descrição na aba do item não foi atualizada: ' + e.message; }
  return recado + (pedidos.status ? propagarOuAvisar_(abaCons, cols, linha, fim.status) : '');
}
function anotarOuAvisar_(id, mudancas) {
  try { registrarHistorico_(id, mudancas); SpreadsheetApp.flush(); return ''; }
  catch (e) { console.warn('Histórico: ' + e.message); return ' O Histórico não foi atualizado: ' + e.message; }
}

/** Mesmo valor, mesma forma: sem isto "24900" e 24900 contariam como mudança. */
function normalizar_(campo, v) {
  if (v === null || v === undefined) return '';
  if (campo === 'valor') return String(Number(v) || 0);
  if (campo === 'entrada' || campo === 'saida') return v === '' ? '' : (dataIso_(v) || String(v).trim());
  return String(v).trim();
}

/** Registra como mudança os campos que a regra de status limpou. */
function acrescentarLimpeza_(mudancas, atual, fim, campos) {
  for (var i = 0; i < campos.length; i++) {
    var c = campos[i], antes = normalizar_(c, atual[c]);
    var ja = mudancas.some(function (m) { return m.campo === c; });
    if (ja) {
      mudancas.forEach(function (m) { if (m.campo === c) m.depois = fim[c]; });
    } else if (antes !== fim[c]) {
      mudancas.push({ campo: c, antes: antes, depois: fim[c] });
    }
  }
  for (var j = mudancas.length - 1; j >= 0; j--) {
    if (mudancas[j].antes === mudancas[j].depois) mudancas.splice(j, 1);
  }
}

function atualizarItem_(abaCons, cols, linha, coluna, valor) {
  var destinos = [
    { colFk: 'ID_Bike',       aba: 'bicicletas',  colId: 'ID_Bike' },
    { colFk: 'ID_Componente', aba: 'componentes', colId: 'ID_Componente' }
  ];
  for (var i = 0; i < destinos.length; i++) {
    var d = destinos[i];
    if (!cols[d.colFk]) continue;
    var idItem = String(abaCons.getRange(linha, cols[d.colFk]).getValue()).trim();
    if (!idItem) continue;
    var abaItem = aba_(d.aba);
    var colsItem = colunas_(abaItem);
    var linhaItem = acharLinhaPorId_(abaItem, colsItem[d.colId], idItem);
    if (linhaItem && colsItem[coluna]) abaItem.getRange(linhaItem, colsItem[coluna]).setValue(valor);
  }
}

function registrarHistorico_(idCons, mudancas) {
  var ss = SpreadsheetApp.getActive();
  var aba = ss.getSheetByName('Histórico de correções');
  if (!aba) {
    aba = ss.insertSheet('Histórico de correções');
    aba.appendRow(['Quando', 'Quem', 'ID_Consignação', 'Campo', 'Antes', 'Depois']);
    aba.setFrozenRows(1);
  }
  var quem = Session.getActiveUser().getEmail() || '';
  var agora = new Date();
  var linhas = mudancas.map(function (m) {
    return [agora, quem, idCons, m.campo, texto_(m.antes), texto_(m.depois)];
  });
  aba.getRange(linhaNova_(aba, linhas.length), 1, linhas.length, 6).setValues(linhas);
}


// ------------------------------------------------------- desfazer e conferir

/**
 * Desfaz uma entrada recém-registrada: apaga a consignação, o item e, se o
 * dono foi cadastrado nessa mesma entrada e não tem mais nada, o dono.
 *
 * Só apaga se a consignação ainda estiver exatamente como foi criada (Em
 * estoque, apontando para o mesmo item). Se alguém já fechou ou mexeu, recusa:
 * aí o caminho é a correção, que deixa rastro campo a campo.
 */
function desfazerEntrada(f) {
  var msg = apagarEntrada_(pedido_(f));
  // a bike não existe mais: as fotos dela também não
  try { if (typeof esquecerFotos_ === 'function') esquecerFotos_(f.id); } catch (e) { console.warn('Fotos: ' + e.message); }
  // alguém já pode ter anunciado em outro aparelho: sai do ar agora, sem esperar o acionador
  var sobrou = [];
  try { if (typeof tirar_ === 'function') sobrou = tirar_(f.id); } catch (e) { console.warn('Anúncios: ' + e.message); }
  return msg + (sobrou.length ? ' Remova o anúncio de: ' + sobrou.join(', ') + '.' : '');
}
function apagarEntrada_(f) {
  var trava = travar_();
  try {
    var abaCons = aba_('consignacoes'), cols = colunas_(abaCons);
    var linha = linhaDaConsignacao_(abaCons, cols, f.id);
    if (!linha) return 'Esta entrada não está mais na planilha.';          // tocou de novo porque a resposta se perdeu
    var r = registro_(abaCons.getRange(linha, 1, 1, abaCons.getLastColumn()).getValues()[0], cols);
    var colFk = f.bike ? 'ID_Bike' : 'ID_Componente';
    var idItemNaLinha = String(abaCons.getRange(linha, cols[colFk]).getValue()).trim();
    if (r.status !== 'Em estoque' || idItemNaLinha !== String(f.idItem)) {
      throw new Error('A consignação ' + f.id + ' já mudou desde a entrada. Use "Corrigir registro".');
    }
    // Desfazer é para a entrada que acabou de ser feita: ela é a de maior número na aba.
    // Sem isto, chamar com o ID de qualquer consignação em estoque a apagava.
    if (Number(f.id) !== proximoId_(abaCons, cols['ID_Consignação']) - 1) {
      throw new Error('Só é possível desfazer a entrada mais recente. Para as outras, use "Corrigir registro".');
    }

    // a consignação sai por último: se o Google cortar no meio, tocar de novo em Desfazer termina o serviço
    var abaItem = aba_(f.bike ? 'bicicletas' : 'componentes'), colsItem = colunas_(abaItem);
    var linhaItem = acharLinhaPorId_(abaItem, colsItem[f.bike ? 'ID_Bike' : 'ID_Componente'], f.idItem);
    if (linhaItem) abaItem.deleteRow(linhaItem);

    var abaProp = aba_('proprietarios'), colsProp = colunas_(abaProp), donoApagado = false;
    if (f.donoNovo && Number(f.idCliente) === proximoId_(abaProp, colsProp['ID_Cliente']) - 1) {
      var outras = dados_(abaCons).some(function (l, i) { return i + 2 !== linha && String(l[cols['ID_Cliente'] - 1]).trim() === String(f.idCliente); });
      var lp = !outras && acharLinhaPorId_(abaProp, colsProp['ID_Cliente'], f.idCliente);
      if (lp) { abaProp.deleteRow(lp); donoApagado = true; }
    }
    abaCons.deleteRow(linha);
    SpreadsheetApp.flush();

    return 'Entrada desfeita: consignação ' + f.id + ' removida' + (donoApagado ? ', com o proprietário novo.' : '.') +
           anotarOuAvisar_(f.id, [{ campo: 'entrada desfeita', antes: r.item + ' · ' + r.dono, depois: '' }]);
  } finally {
    soltar_(trava);
  }
}

/**
 * Desfaz um fechamento recém-registrado: volta a Em estoque e restaura o valor,
 * o canal e as observações que a tela guardou de antes da saída.
 */
/** Observação da entrada mais a da saída, sem repetir a que já está lá. */
function obsDaSaida_(obs, nota) { return !nota || obs === nota || obs.slice(-nota.length - 3) === ' | ' + nota ? obs : (obs ? obs + ' | ' : '') + nota; }
/**
 * Como a linha estava e como a saída a deixou. Quem desfaz volta para o que estava na planilha, e não para o que
 * uma tela aberta há horas ainda mostrava; e só se ninguém corrigiu a venda nesse meio-tempo.
 */
function lembrarSaida_(f, r, nota, comecou) {
  var ja = comecou && saidaLembrada_(f.idCons);
  // cortada no meio: a linha já está pela metade, e "antes" é o da primeira vez. Da mesma venda, não de outra mais antiga
  if (ja && ja.chave === String(f.chave)) r = ja.antes;
  var saida = comoFicou_(f, r, nota); saida.chave = String(f.chave);
  var lugar = 'saida_' + String(f.idCons).slice(0, 80);
  try { CacheService.getScriptCache().put(lugar, JSON.stringify(saida), 21600); }
  catch (e) { console.warn('Cache indisponível: ' + e.message); CacheService.getScriptCache().remove(lugar); }     // melhor nada que a de uma venda antiga
}
function comoFicou_(f, r, nota) {
  return { antes: { saida: '', valor: r.valor, loja: r.loja, obs: r.obs },
           depois: { status: f.status, saida: f.dataSaida, valor: f.valor ? Number(f.valor) : r.valor, loja: f.status === 'Vendido' ? f.canal : '', obs: obsDaSaida_(r.obs, nota) } };
}
function saidaLembrada_(id) {
  try { return JSON.parse(CacheService.getScriptCache().get('saida_' + String(id).slice(0, 80))); } catch (e) { return null; }
}
/** Onde o anúncio que o app cuida saiu do ar com a venda. Quem desfaz precisa saber que ele não volta sozinho. */
function aindaForaDoAr_(id) {
  try {
    var onde = lerAba_(ABA_ANUNCIOS).filter(function (a) { return a['ID_Consignação'] === String(id) && a['Situação'] === 'Fora do ar' && a['ID no canal']; }).map(function (a) { return a['Canal']; });
    var feitosFora = typeof foraDaBike_ === 'function' && foraDaBike_(id).length;
    return (onde.length ? ' O anúncio continua fora do ar (' + onde.join(' e ') + '). Publique novamente em Anúncios.' : '') +
           (feitosFora ? ' Os anúncios criados fora do app também continuam fora do ar. Publique novamente pela ficha da bike.' : '');
  } catch (e) { console.warn('Anúncios: ' + e.message); return ''; }
}
function desfazerSaida(f) {
  var msg = reabrir_(pedido_(f));
  try { if (typeof esquecerComprador_ === 'function') esquecerComprador_(f.id); } catch (e) { console.warn('Comprador: ' + e.message); }
  return msg + (typeof ABA_ANUNCIOS === 'string' ? aindaForaDoAr_(f.id) : '');
}
function reabrir_(f) {
  var trava = travar_();
  try {
    var abaCons = aba_('consignacoes'), cols = colunas_(abaCons);
    var linha = linhaDaConsignacao_(abaCons, cols, f.id);
    if (!linha) throw new Error('Consignação ' + f.id + ' não encontrada.');
    var era = abaCons.getRange(linha, 1, 1, abaCons.getLastColumn()).getValues()[0], r = registro_(era, cols);
    if (f.status !== 'Vendido' && f.status !== 'Retirado') throw new Error('Selecione vendido ou retirado.');
    // tocou de novo porque a resposta se perdeu
    if (r.status === 'Em estoque') return 'A consignação ' + f.id + ' já está no estoque.' + propagarOuAvisar_(abaCons, cols, linha, 'Em estoque');
    if (r.status !== f.status) {
      throw new Error('A consignação ' + f.id + ' não está mais como "' + f.status + '". Use "Corrigir registro".');
    }

    // o Google esquece em 6 horas. Tela de pronto aberta de um dia para o outro: vale o que ela mesma gravou
    var v = f.venda, g = saidaLembrada_(f.id) || (v && typeof v === 'object' ? comoFicou_({ status: f.status, dataSaida: v.dataSaida, valor: v.valor, canal: v.canal }, f, String(v.observacoes || '').trim()) : null);
    var antes = g ? g.antes : f;
    // um campo que já voltou é de um desfazer que o Google cortou no meio: esse continua
    if (g && ['saida', 'valor', 'loja', 'obs'].some(function (c) { var x = normalizar_(c, r[c]); return x !== normalizar_(c, g.depois[c]) && x !== normalizar_(c, g.antes[c]); })) {
      throw new Error('A consignação ' + f.id + ' foi corrigida depois de fechada, e desfazer apagaria a correção. Use "Corrigir registro" e mude a situação para "Em estoque".');
    }
    var lista = [], por = function (nome, v, formato) { if (cols[nome]) lista.push([nome, era[cols[nome] - 1], v, formato]); };
    por('Data Saída', '');
    por('Loja', CANAIS_VALIDOS.indexOf(antes.loja) < 0 ? '' : antes.loja);
    if (Number(antes.valor)) por('Valor (R$)', valorValido_(antes.valor), FORMATO_VALOR);
    else if (g && g.depois.valor) por('Valor (R$)', '');            // entrou sem valor: o da venda não fica
    por('Observações', texto_(antes.obs));
    por('Status', 'Em estoque');                    // por último: até aqui, tocar de novo recomeça
    mudarLinha_(abaCons, cols, linha, lista);

    try { CacheService.getScriptCache().remove('saida_' + String(f.id).slice(0, 80)); } catch (e) { console.warn('Cache indisponível: ' + e.message); }
    return 'Fechamento desfeito: a consignação ' + f.id + ' voltou para o estoque.' + propagarOuAvisar_(abaCons, cols, linha, 'Em estoque') +
           anotarOuAvisar_(f.id, [{ campo: 'saída desfeita', antes: r.status + ' em ' + r.saida, depois: 'Em estoque' }]);
  } finally {
    soltar_(trava);
  }
}

/**
 * "Ainda está na loja": a revisão dos parados confirma que o item existe sem
 * mudar a consignação. Fica só no histórico, que a tela lê de volta para não
 * pedir a mesma conferência todo dia.
 */
function registrarConferencia(id) {
  var trava = travar_();
  try {
    var abaCons = aba_('consignacoes'), cols = colunas_(abaCons);
    var linha = linhaDaConsignacao_(abaCons, cols, id);
    if (!linha) throw new Error('Consignação ' + id + ' não encontrada.');
    var status = situacao_(abaCons.getRange(linha, cols['Status']).getValue());
    if (status !== 'Em estoque') throw new Error('A consignação ' + id + ' não está em estoque.');
    if (conferencias_()[String(id)] === hojeIso_()) return 'Já conferido hoje.';
    registrarHistorico_(String(id), [{ campo: 'conferência', antes: '', depois: 'ainda na loja' }]);
    return 'Conferido.';
  } finally {
    soltar_(trava);
  }
}

/** As últimas mudanças feitas pelo app, da mais nova para a mais antiga. */
var HISTORICO_MAX = 150;
function listarHistorico() { return lerHistorico_(HISTORICO_MAX); }
/** As de uma bike só, por mais antigas que sejam. */
function historicoDe_(id, quantas) { return lerHistorico_(Infinity).filter(function (h) { return h.id === String(id); }).slice(0, quantas); }
function lerHistorico_(max) {
  var aba = SpreadsheetApp.getActive().getSheetByName('Histórico de correções');
  var ultima = aba ? aba.getLastRow() : 0, n = Math.min(max, ultima - 1);
  if (n < 1) return [];
  // a planilha transforma "2026-09-01" em data: volta como texto
  var t = function (v) { return v instanceof Date ? dataIso_(v) : String(v); };
  return aba.getRange(ultima - n + 1, 1, n, 6).getValues().reverse().map(function (l) {
    return { quando: l[0] instanceof Date ? Utilities.formatDate(l[0], FUSO, 'yyyy-MM-dd HH:mm') : String(l[0]),
             quem: String(l[1]), id: t(l[2]), campo: t(l[3]), antes: t(l[4]), depois: t(l[5]) };
  });
}

/** id da consignação -> data (yyyy-mm-dd) da última conferência. */
function conferencias_() {
  var aba = SpreadsheetApp.getActive().getSheetByName('Histórico de correções');
  var mapa = {};
  if (!aba || aba.getLastRow() < 2) return mapa;
  var linhas = aba.getRange(2, 1, aba.getLastRow() - 1, 4).getValues();
  for (var i = 0; i < linhas.length; i++) {
    if (String(linhas[i][3]).trim() !== 'conferência') continue;
    var id = String(linhas[i][2]).trim(), t = linhas[i][0], quando = t instanceof Date ? Utilities.formatDate(t, FUSO, 'yyyy-MM-dd') : dataIso_(t);
    if (quando && (!mapa[id] || quando > mapa[id])) mapa[id] = quando;
  }
  return mapa;
}
