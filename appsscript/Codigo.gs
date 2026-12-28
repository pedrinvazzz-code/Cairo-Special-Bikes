/**
 * Cairo Special Bikes — automações de preenchimento da planilha.
 *
 * Duas coisas que a pessoa não precisa mais fazer à mão:
 *
 *   1. Digitar ID. Linha nova ganha o próximo número sozinha, nas quatro abas.
 *   2. Atualizar o status em dois lugares. Mudou em Consignações, desce
 *      sozinho para a aba do item.
 *
 * A decisão que sustenta o item 2: a aba Consignações é a fonte de verdade
 * para status. As abas Bicicletas e Componentes guardam uma cópia de leitura.
 * Em 22/09/2026, 34 itens de 589 estavam com as duas versões divergentes.
 *
 * As colunas são localizadas PELO NOME no cabeçalho, nunca pela posição — se
 * alguém inserir uma coluna no meio, isto continua funcionando. É a mesma
 * regra do extract.py do pipeline.
 *
 * Instalação: Extensões → Apps Script → cola este arquivo → Salvar.
 * O gatilho onEdit é automático, não precisa configurar nada.
 */

var ABA_CONSIGNACOES = 'Consignações';

/** aba -> coluna do ID, e as colunas que indicam "esta linha começou a ser preenchida" */
var ABAS_COM_ID = {
  'Consignações': { id: 'ID_Consignação', gatilhos: ['Tipo', 'Item / Produto', 'Proprietário'] },
  'Bicicletas':   { id: 'ID_Bike',        gatilhos: ['Nome/Descrição', 'Marca'] },
  'Componentes':  { id: 'ID_Componente',  gatilhos: ['Nome/Descrição', 'Marca'] },
  'Proprietários':{ id: 'ID_Cliente',     gatilhos: ['Nome', 'Contato'] }
};

/** coluna de FK em Consignações -> aba do item que recebe a cópia do status */
var DESTINOS_STATUS = {
  'ID_Bike':       'Bicicletas',
  'ID_Componente': 'Componentes'
};


function onEdit(e) {
  if (!e || !e.range) return;
  var aba = e.range.getSheet();
  var nome = aba.getName();

  try {
    if (ABAS_COM_ID[nome]) preencherId_(aba, nome, e.range);
    if (nome === ABA_CONSIGNACOES) propagarStatus_(aba, e.range);
  } catch (err) {
    // onEdit silencioso é pior que onEdit que reclama: sem isto, um erro aqui
    // faz a automação parar de funcionar sem ninguém perceber.
    aba.getRange(e.range.getRow(), 1).setNote('Erro na automação: ' + err.message);
  }
}


/** cabeçalho -> índice da coluna (1-based), lido da linha 1 */
function colunas_(aba) {
  var cabecalho = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  var mapa = {};
  for (var i = 0; i < cabecalho.length; i++) {
    var nome = String(cabecalho[i]).trim();
    if (nome) mapa[nome] = i + 1;
  }
  return mapa;
}


/** As linhas editadas, sem o cabeçalho. Colar ou arrastar mexe em várias de uma vez, e o Google avisa uma vez só. */
function linhasEditadas_(aba, range) {
  var de = Math.max(2, range.getRow()), ate = Math.min(aba.getLastRow(), range.getRow() + range.getNumRows() - 1), r = [];
  for (var i = de; i <= ate; i++) r.push(i);
  return r;
}

/** Preenche o ID de cada linha editada que já tem conteúdo e ainda não tem ID. */
function preencherId_(aba, nomeAba, range) {
  var config = ABAS_COM_ID[nomeAba];
  var cols = colunas_(aba);
  var colId = cols[config.id];
  if (!colId) return;

  function falta(linha) {
    var v = aba.getRange(linha, 1, 1, aba.getLastColumn()).getValues()[0];
    if (String(v[colId - 1]).trim() !== '') return false;
    // só gera ID depois que a linha tem algum conteúdo de verdade
    return config.gatilhos.some(function (g) { return cols[g] && String(v[cols[g] - 1]).trim() !== ''; });
  }
  var linhas = linhasEditadas_(aba, range).filter(falta);
  if (!linhas.length) return;

  // getDocumentLock pode devolver null: aí vale a trava do script
  var trava = LockService.getDocumentLock() || LockService.getScriptLock();
  if (!trava.tryLock(10000)) throw new Error('a planilha estava ocupada e o número não entrou. Mexa na linha de novo.');
  try {
    // numeroNovo_ está no Formulario.gs e não repete número de linha apagada; sozinho, este arquivo usa o maior da aba
    var id = typeof numeroNovo_ === 'function' ? numeroNovo_(nomeAba) : proximoId_(aba, colId);
    linhas.filter(falta).forEach(function (linha) { aba.getRange(linha, colId).setValue(id++); });
    SpreadsheetApp.flush();
  } finally {
    trava.releaseLock();
  }
}


/** Maior ID numérico da coluna, mais um. */
function proximoId_(aba, colId) {
  var ultima = aba.getLastRow();
  if (ultima < 2) return 1;
  var valores = aba.getRange(2, colId, ultima - 1, 1).getValues();
  var maior = 0;
  for (var i = 0; i < valores.length; i++) {
    var n = parseInt(valores[i][0], 10);
    if (!isNaN(n) && n > maior) maior = n;
  }
  return maior + 1;
}


/**
 * Status mudou em Consignações: copia para a aba do item.
 *
 * Só desce quando esta é a consignação mais recente do item — senão corrigir
 * uma consignação antiga de um item que já teve segunda passagem sobrescreveria
 * o status atual com o antigo.
 */
function propagarStatus_(abaCons, range) {
  var cols = colunas_(abaCons), col = cols['Status'];
  if (!col || range.getColumn() > col || range.getColumn() + range.getNumColumns() - 1 < col) return;
  linhasEditadas_(abaCons, range).forEach(function (linha) { propagarLinha_(abaCons, cols, linha); });
}

/** "vendida " e "Vendido" são a mesma situação: para a aba do item vai escrita do jeito certo. */
function situacaoCerta_(v) {
  var s = String(v).trim(), n = s.toLowerCase().replace(/\s+/g, ' ');
  return n === 'em estoque' ? 'Em estoque' : /^vendid[oa]$/.test(n) ? 'Vendido' : /^retirad[oa]$/.test(n) ? 'Retirado' : s;
}

function propagarLinha_(abaCons, cols, linha) {
  var status = situacaoCerta_(abaCons.getRange(linha, cols['Status']).getValue());
  if (!status) return;

  var idCons = parseInt(abaCons.getRange(linha, cols['ID_Consignação']).getValue(), 10);

  for (var colFk in DESTINOS_STATUS) {
    if (!cols[colFk]) continue;
    var idItem = String(abaCons.getRange(linha, cols[colFk]).getValue()).trim();
    if (!idItem) continue;

    if (!ehMaisRecente_(abaCons, cols, colFk, idItem, idCons)) continue;

    var abaItem = SpreadsheetApp.getActive().getSheetByName(DESTINOS_STATUS[colFk]);
    if (!abaItem) continue;

    var colsItem = colunas_(abaItem);
    if (!colsItem['Status'] || !colsItem[colFk]) continue;

    var linhaItem = acharLinha_(abaItem, colsItem[colFk], idItem);
    if (linhaItem) abaItem.getRange(linhaItem, colsItem['Status']).setValue(status);
  }
}


/** Esta consignação é a de maior ID entre as do mesmo item? */
function ehMaisRecente_(abaCons, cols, colFk, idItem, idCons) {
  var ultima = abaCons.getLastRow();
  var dados = abaCons.getRange(2, 1, ultima - 1, abaCons.getLastColumn()).getValues();
  var maior = 0;
  for (var i = 0; i < dados.length; i++) {
    if (String(dados[i][cols[colFk] - 1]).trim() !== idItem) continue;
    var n = parseInt(dados[i][cols['ID_Consignação'] - 1], 10);
    if (!isNaN(n) && n > maior) maior = n;
  }
  return maior === 0 || idCons >= maior;
}


/** Número da linha cujo valor na coluna `col` é `alvo`. */
function acharLinha_(aba, col, alvo) {
  var ultima = aba.getLastRow();
  if (ultima < 2) return null;
  var valores = aba.getRange(2, col, ultima - 1, 1).getValues();
  for (var i = 0; i < valores.length; i++) {
    if (String(valores[i][0]).trim() === String(alvo).trim()) return i + 2;
  }
  return null;
}
