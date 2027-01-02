// Testes do Formulario.gs contra uma planilha falsa em memória. Rodar: node appsscript/teste_formulario.js
const fs = require('fs'), { LOJA, PLANILHA, PROJETO, formatDate, parseDate, dia, naCelula } = require('./teste_fuso.js');
const codigo = fs.readFileSync(require('path').join(__dirname, 'Formulario.gs'), 'utf8');

function novaPlanilha() {
  const abas = {
    'Consignações': [
      ['ID_Consignação','ID_Bike','ID_Componente','ID_Cliente','Tipo','Item / Produto','Proprietário','Valor (R$)','Loja','Status','Data Entrada','Data Saída','Observações'],
      [101, 11, '', 1, 'Bicicleta', 'Tarmac SL7', 'Beatriz Almeida', 24900, 'Física', 'Vendido', dia(2026, 6, 1), dia(2026, 8, 10), ''],
      [102, 12, '', 2, 'Bicicleta', 'Trek Madone', 'Caio Barbosa', 31500, '', 'Em estoque', dia(2026, 7, 5), '', 'risco no quadro'],
    ],
    'Bicicletas': [['ID_Bike','Nome/Descrição','Status','Marca','Categoria','Tamanho','Material','Ano'], [11,'Tarmac SL7','Vendido','Specialized','Speed',54,'Carbono',2022], [12,'Trek Madone','Em estoque','Trek ','Speed','M','Carbono','20023']],
    'Componentes': [['ID_Componente','Nome/Descrição','Status','Marca','Categoria']],
    'Proprietários': [['ID_Cliente','Nome','Contato'], [1,'Beatriz Almeida',''], [2,'Caio Barbosa',''], [3,'Daniela Carvalho','']],
  };
  const formatos = {};
  function aba(nome) {
    const m = abas[nome];
    return {
      getLastRow: () => m.length, getMaxRows: () => 1000, getMaxColumns: () => 26,
      getLastColumn: () => Math.max(...m.map(r => r.length)),
      getRange(r, c, nr = 1, nc = 1) {
        return {
          getValues: () => Array.from({length: nr}, (_, i) => Array.from({length: nc}, (_, j) => (m[r-1+i] || [])[c-1+j] ?? '')),
          getValue: () => (m[r-1] || [])[c-1] ?? '',
          setValue(v) { while (m.length < r) m.push([]); m[r-1][c-1] = v; },
          setValues(vs) { vs.forEach((row, i) => row.forEach((v, j) => { while (m.length < r+i) m.push([]); m[r-1+i][c-1+j] = v; })); },
          setNumberFormat(f) { formatos[nome + r + ',' + c] = f; },
        };
      },
      appendRow(row) { m.push(row); },
      deleteRow(r) { m.splice(r - 1, 1); },
      setFrozenRows() {},
    };
  }
  return {
    abas,
    ss: {
      getName: () => 'Cairo Bikes (teste)',
      getSpreadsheetTimeZone: () => PLANILHA, setSpreadsheetTimeZone() {},
      getSheetByName: n => abas[n] ? aba(n) : null,
      insertSheet: n => { abas[n] = []; return aba(n); },
    },
  };
}

function carregar(agora) {
  const p = novaPlanilha(), guardado = {}, passos = [], props = {};
  class Parado extends Date { constructor(...a) { if (a.length) super(...a); else super(agora); } static now() { return agora; } }
  const trava = { tryLock: () => { passos.push('trava'); return !p.ocupada; }, releaseLock() { passos.push('solta'); } };
  const ctx = {
    Date: agora ? Parado : Date,
    SpreadsheetApp: { getActive: () => p.ss, flush: () => passos.push('flush') },
    // em app da Web o Google pode devolver null na trava do documento
    LockService: { getDocumentLock: () => p.semTravaDoDocumento ? null : trava, getScriptLock: () => trava },
    CacheService: { getScriptCache: () => { if (p.semCache) throw new Error('cache fora do ar'); return { get: k => guardado[k] || null, put: (k, v) => { guardado[k] = v; } }; } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props['L:' + k] || null, setProperty: (k, v) => { props['L:' + k] = v; }, deleteProperty: k => { delete props['L:' + k]; } }), getUserProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    Session: { getScriptTimeZone: () => PROJETO, getActiveUser: () => ({ getEmail: () => 'cairo@loja.com' }) },
    Utilities: { formatDate, parseDate },
    HtmlService: {},
  };
  const f = new Function(...Object.keys(ctx), codigo + '\nreturn { carregarOpcoes, corrigirRegistro, registrarEntrada, registrarSaida, desfazerEntrada, desfazerSaida, registrarConferencia, salvarPreferencia, listarHistorico, salvarMeta };');
  return Object.assign(f(...Object.values(ctx)), { abas: p.abas, planilha: p, passos });
}

let falhas = 0;
function caso(nome, fn) {
  try { fn(); console.log('  ✓ ' + nome); } catch (e) { falhas++; console.log('  ✗ ' + nome + ': ' + e.message); }
}
function igual(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', veio ' + JSON.stringify(a)); }
function falha(fn, trecho) {
  try { fn(); } catch (e) { if (!e.message.includes(trecho)) throw new Error('erro errado: ' + e.message); return; }
  throw new Error('deveria ter recusado');
}
const reg = (g, id) => g.carregarOpcoes().registros.find(r => r.id === String(id));

caso('carregarOpcoes lista registros do mais recente ao mais antigo, com datas ISO', () => {
  const g = carregar(), rs = g.carregarOpcoes().registros;
  igual(rs.map(r => r.id), ['102', '101']);
  igual(rs[1].entrada, '2026-07-01'); igual(rs[1].saida, '2026-09-10'); igual(rs[0].saida, '');
});

caso('carregarOpcoes manda ao painel os dados das bikes, sem repetir nem inventar ano', () => {
  const o = carregar().carregarOpcoes();
  igual(o.bikes, [
    { id: '11', marca: 'Specialized', categoria: 'Speed', tamanho: '54', material: 'Carbono', ano: 2022, modelo: '' },
    { id: '12', marca: 'Trek', categoria: 'Speed', tamanho: 'M', material: 'Carbono', ano: 0, modelo: '' },   // 20023 é erro de digitação
  ]);
  igual(o.registros.map(r => r.idBike), ['12', '11']);
  igual([o.comps, o.marcas, o.categoriasBike, o.tamanhos], [[], ['Specialized', 'Trek'], ['Speed'], ['54', 'M']]);
});

caso('linha sem ID não vira bike no painel, e coluna que falta não quebra', () => {
  const g = carregar();
  g.abas['Bicicletas'].push(['', 'rascunho', '', 'Oggi']);
  g.abas['Componentes'].push([1, 'Selle', 'Em estoque']); g.abas['Componentes'][0].length = 3;
  const o = g.carregarOpcoes();
  igual(o.bikes.length, 2);
  igual(o.comps, [{ id: '1', marca: '', categoria: '' }]);
});

[['R$ 12.500,00', 12500], ['12.500', 12500], ['1,234.56', 1234.56], ['1500,50', 1500.5], [24900, 24900], ['', 0], ['a combinar', 0]]
  .forEach(([celula, valor]) => caso('valor lido da célula ' + JSON.stringify(celula), () => {
    const g = carregar();
    g.abas['Consignações'][2][7] = celula;
    igual(reg(g, 102).valor, valor);
  }));

caso('carregarOpcoes diz qual conta está usando o app', () => {
  const u = carregar().carregarOpcoes().usuario;
  igual(u.email, 'cairo@loja.com'); igual(u.planilha, 'Cairo Bikes (teste)');
});

caso('corrige o valor e registra no histórico', () => {
  const g = carregar(), a = reg(g, 102);
  const msg = g.corrigirRegistro({ id: '102', antes: a, depois: Object.assign({}, a, { valor: '29900' }) });
  igual(msg, 'Consignação 102 corrigida (1 alteração).');
  igual(g.abas['Consignações'][2][7], 29900);
  const h = g.abas['Histórico de correções'];
  igual(h[0], ['Quando','Quem','ID_Consignação','Campo','Antes','Depois']);
  igual(h.slice(1).map(r => [r[1], r[2], r[3], r[4], r[5]]), [['cairo@loja.com', '102', 'valor', '31500', '29900']]);
});

caso('reabrir venda limpa saída e canal e devolve o status à aba Bicicletas', () => {
  const g = carregar(), a = reg(g, 101);
  g.corrigirRegistro({ id: '101', antes: a, depois: Object.assign({}, a, { status: 'Em estoque', saida: '', loja: '' }) });
  const l = g.abas['Consignações'][1];
  igual([l[9], l[8], l[11]], ['Em estoque', '', '']);
  igual(g.abas['Bicicletas'][1][2], 'Em estoque');
  const campos = g.abas['Histórico de correções'].slice(1).map(r => r[3]).sort();
  igual(campos, ['loja', 'saida', 'status']);
});

caso('reabrir mesmo se a tela mandar a data de saída antiga ainda preenchida', () => {
  const g = carregar(), a = reg(g, 101);
  g.corrigirRegistro({ id: '101', antes: a, depois: Object.assign({}, a, { status: 'Em estoque' }) });
  const l = g.abas['Consignações'][1];
  igual([l[9], l[8], l[11]], ['Em estoque', '', '']);
});

caso('recusa se outra pessoa mudou o campo enquanto a tela estava aberta', () => {
  const g = carregar(), a = reg(g, 102);
  g.abas['Consignações'][2][7] = 30000;  // alguém editou direto na planilha
  falha(() => g.corrigirRegistro({ id: '102', antes: a, depois: Object.assign({}, a, { valor: '29900' }) }), 'alterado por outra pessoa');
  igual(g.abas['Consignações'][2][7], 30000);
});

caso('mudança em OUTRO campo por outra pessoa não bloqueia', () => {
  const g = carregar(), a = reg(g, 102);
  g.abas['Consignações'][2][12] = 'obs nova';
  g.corrigirRegistro({ id: '102', antes: a, depois: Object.assign({}, a, { valor: '29900' }) });
  igual(g.abas['Consignações'][2][12], 'obs nova');
});

caso('venda sem canal é recusada', () => {
  const g = carregar(), a = reg(g, 102);
  falha(() => g.corrigirRegistro({ id: '102', antes: a, depois: Object.assign({}, a, { status: 'Vendido', saida: '2026-09-20', loja: '' }) }), 'canal');
});

caso('saída antes da entrada é recusada', () => {
  const g = carregar(), a = reg(g, 101);
  falha(() => g.corrigirRegistro({ id: '101', antes: a, depois: Object.assign({}, a, { saida: '2026-06-01' }) }), 'A data de saída é anterior à data de entrada');
});

caso('valor zero é recusado', () => {
  const g = carregar(), a = reg(g, 102);
  falha(() => g.corrigirRegistro({ id: '102', antes: a, depois: Object.assign({}, a, { valor: '0' }) }), 'entre R$ 10');
});

caso('trocar o dono grava ID_Cliente e o nome em Proprietário', () => {
  const g = carregar(), a = reg(g, 102);
  g.corrigirRegistro({ id: '102', antes: a, depois: Object.assign({}, a, { donoId: '3' }) });
  const l = g.abas['Consignações'][2];
  igual([String(l[3]), l[6]], ['3', 'Daniela Carvalho']);
});

caso('descrição corrigida também muda na aba Bicicletas', () => {
  const g = carregar(), a = reg(g, 102);
  g.corrigirRegistro({ id: '102', antes: a, depois: Object.assign({}, a, { item: 'Trek Madone SLR 7' }) });
  igual(g.abas['Consignações'][2][5], 'Trek Madone SLR 7');
  igual(g.abas['Bicicletas'][2][1], 'Trek Madone SLR 7');
});

caso('sem mudança real ("31500" vs 31500) não grava nada', () => {
  const g = carregar(), a = reg(g, 102);
  igual(g.corrigirRegistro({ id: '102', antes: a, depois: Object.assign({}, a, { valor: '31500.00' }) }), 'Nenhuma alteração.');
  igual(g.abas['Histórico de correções'], undefined);
});

// ------------------------------------------- marca, tamanho e o resto da aba do item
const PECA = { marca: 'Trek', categoria: 'Speed', tamanho: 'M', material: 'Carbono', ano: '' };
const peca = (g, muda, outros = {}) => { const a = reg(g, outros.id || 102); return g.corrigirRegistro({ id: a.id, antes: a, depois: Object.assign({}, a, outros.depois), itemAntes: outros.era || PECA, itemDepois: Object.assign({}, outros.era || PECA, muda) }); };
caso('corrigir só os dados da bike: grava na aba dela, anota e não mexe na consignação', () => {
  const g = carregar(), era = JSON.stringify(g.abas['Consignações']);
  igual(peca(g, { tamanho: '56', ano: '2023' }), 'Consignação 102 corrigida (2 alterações).');
  igual(g.abas['Bicicletas'][2].slice(3), ['Trek ', 'Speed', '56', 'Carbono', 2023]); igual(JSON.stringify(g.abas['Consignações']), era);
  igual(g.listarHistorico().map(h => h.mudancas || h).length > 0, true);
  const h = JSON.stringify(g.abas['Histórico de correções']); ['tamanho', 'ano'].forEach(c => { if (h.indexOf('"' + c + '"') < 0) throw new Error('faltou ' + c + ' em ' + h); });
});
caso('dados da bike e valor de uma vez contam juntos', () => {
  const g = carregar(); igual(peca(g, { marca: 'Trek Bikes' }, { depois: { valor: '29900' } }), 'Consignação 102 corrigida (2 alterações).');
  igual([g.abas['Bicicletas'][2][3], g.abas['Consignações'][2][7]], ['Trek Bikes', 29900]);
});
caso('nada mudou nos dados da bike: não grava', () => { const g = carregar(); igual(peca(g, {}), 'Nenhuma alteração.'); igual(g.abas['Histórico de correções'], undefined); });
caso('outra pessoa mudou o mesmo dado: recusa tudo, valor também', () => {
  const g = carregar(); g.abas['Bicicletas'][2][5] = 'L';
  falha(() => peca(g, { tamanho: '56' }, { depois: { valor: '29900' } }), 'alterado por outra pessoa'); igual([g.abas['Bicicletas'][2][5], g.abas['Consignações'][2][7]], ['L', 31500]);
});
caso('tentar de novo depois de a resposta se perder não reclama', () => { const g = carregar(), a = reg(g, 102), f = { id: '102', antes: a, depois: Object.assign({}, a), itemAntes: PECA, itemDepois: Object.assign({}, PECA, { tamanho: '56' }) }; g.corrigirRegistro(f); igual(g.corrigirRegistro(f), 'Nenhuma alteração.'); });
caso('ano torto é recusado antes de gravar qualquer coisa', () => { const g = carregar(); ['20', '1800', '2200', 'abc'].forEach(x => falha(() => peca(g, { ano: x, tamanho: '56' }, { depois: { valor: '29900' } }), 'Ano de fabricação')); igual([g.abas['Bicicletas'][2][5], g.abas['Consignações'][2][7]], ['M', 31500]); });
caso('ano apagado fica vazio, e texto com cara de fórmula entra como texto', () => { const g = carregar(), era = { marca: 'Specialized', categoria: 'Speed', tamanho: '54', material: 'Carbono', ano: '2022' }; peca(g, { ano: '', marca: '=1+1' }, { id: 101, era }); igual([g.abas['Bicicletas'][1][7], g.abas['Bicicletas'][1][3]], ['', "'=1+1"]); });
caso('coluna que a planilha não tem: diz qual falta e não grava', () => { const g = carregar(); falha(() => peca(g, { modelo: 'SLR', tamanho: '56' }, { era: Object.assign({ modelo: '' }, PECA) }), 'Modelo'); igual(g.abas['Bicicletas'][2][5], 'M'); });
caso('componente muda marca e categoria na aba dele', () => {
  const g = carregar(); g.abas['Componentes'].push([21, 'Selim', 'Em estoque', 'Fizik', 'Selim']); g.abas['Consignações'].push([103, '', 21, 1, 'Componente/Acessório', 'Selim', 'Beatriz Almeida', 700, '', 'Em estoque', new Date(2026, 7, 5), '', '']);
  peca(g, { categoria: 'Canote' }, { id: 103, era: { marca: 'Fizik', categoria: 'Selim' } }); igual(g.abas['Componentes'][1].slice(3), ['Fizik', 'Canote']);
});
caso('item que sumiu da aba: avisa sem gravar', () => { const g = carregar(); g.abas['Bicicletas'].splice(2, 1); falha(() => peca(g, { tamanho: '56' }), 'não está na aba'); });
caso('app antigo, que não manda os dados da bike, continua corrigindo', () => { const g = carregar(), a = reg(g, 102); g.corrigirRegistro({ id: '102', antes: a, depois: Object.assign({}, a, { valor: '29900' }) }); igual(g.abas['Consignações'][2][7], 29900); });

caso('Vendido para Retirado limpa o canal', () => {
  const g = carregar(), a = reg(g, 101);
  g.corrigirRegistro({ id: '101', antes: a, depois: Object.assign({}, a, { status: 'Retirado' }) });
  const l = g.abas['Consignações'][1];
  igual([l[9], l[8]], ['Retirado', '']);
  igual(g.abas['Bicicletas'][1][2], 'Retirado');
});

const ENTRADA = { tipo: 'Bicicleta', descricao: 'Cervélo S5', valor: '26400', dataEntrada: '2026-09-30' };

caso('entrada devolve os IDs criados para poder desfazer', () => {
  const g = carregar();
  const r = g.registrarEntrada(Object.assign({ donoNovo: 'Gabriela Nunes' }, ENTRADA));
  igual([r.id, r.idItem, r.bike, r.idCliente, r.donoNovo], ['103', '13', true, '4', true]);
  igual(g.abas['Consignações'].length, 4);
});

caso('desfazer entrada apaga consignação, item e o dono criado junto', () => {
  const g = carregar();
  const r = g.registrarEntrada(Object.assign({ donoNovo: 'Gabriela Nunes' }, ENTRADA));
  g.desfazerEntrada(r);
  igual(g.abas['Consignações'].length, 3);
  igual(g.abas['Bicicletas'].map(l => l[0]), ['ID_Bike', 11, 12]);
  igual(g.abas['Proprietários'].map(l => l[1]), ['Nome', 'Beatriz Almeida', 'Caio Barbosa', 'Daniela Carvalho']);
  igual(g.abas['Histórico de correções'][1][3], 'entrada desfeita');
});

caso('desfazer entrada de dono existente não apaga o dono', () => {
  const g = carregar();
  const r = g.registrarEntrada(Object.assign({ donoId: '3' }, ENTRADA));
  g.desfazerEntrada(r);
  igual(g.abas['Proprietários'].length, 4);
});

caso('desfazer entrada recusa se o item já foi fechado', () => {
  const g = carregar();
  const r = g.registrarEntrada(Object.assign({ donoId: '3' }, ENTRADA));
  g.registrarSaida({ idCons: r.id, status: 'Vendido', canal: 'Física', dataSaida: '2026-09-30' });
  falha(() => g.desfazerEntrada(r), 'já mudou');
  igual(g.abas['Consignações'].length, 4);
});

caso('desfazer saída volta ao estoque e restaura valor e observação', () => {
  const g = carregar();
  g.registrarSaida({ idCons: '102', status: 'Vendido', canal: 'Online', valor: '29000', dataSaida: '2026-09-30', observacoes: 'pix' });
  g.desfazerSaida({ id: '102', status: 'Vendido', valor: 31500, obs: 'risco no quadro' });
  const l = g.abas['Consignações'][2];
  igual([l[9], l[8], l[11], l[7], l[12]], ['Em estoque', '', '', 31500, 'risco no quadro']);
  igual(g.abas['Bicicletas'][2][2], 'Em estoque');
});

caso('desfazer saída recusa se o status já é outro', () => {
  const g = carregar();
  falha(() => g.desfazerSaida({ id: '101', status: 'Retirado', valor: 1, obs: '' }), 'não está mais como');
});

caso('conferência fica no histórico e volta no carregarOpcoes', () => {
  const g = carregar();
  g.registrarConferencia('102');
  const iso = formatDate(new Date(), LOJA, 'yyyy-MM-dd');
  igual(g.carregarOpcoes().conferencias, { '102': iso });
  igual(g.abas['Consignações'][2][9], 'Em estoque');
});

caso('conferência só vale para item em estoque', () => {
  const g = carregar();
  falha(() => g.registrarConferencia('101'), 'não está em estoque');
});

// ---- o projeto do Google pode nascer no fuso de outro país, e a planilha ter o seu (ver teste_fuso.js)
caso('data digitada no app entra na planilha no dia certo, à meia-noite de lá, e volta igual', () => {
  const g = carregar(), coluna = c => g.abas['Consignações'][0].indexOf(c);
  g.registrarEntrada({ tipo: 'Bicicleta', descricao: 'Aethos', valor: '30000', dataEntrada: '2026-09-30', donoId: '1' });
  const linha = g.abas['Consignações'][3];
  igual([naCelula(linha[coluna('Data Entrada')]), reg(g, linha[0]).entrada], ['2026-09-30 00:00', '2026-09-30']);
  g.registrarSaida({ idCons: '102', status: 'Vendido', canal: 'Física', valor: '31500', dataSaida: '2026-09-30' });
  igual([naCelula(g.abas['Consignações'][2][coluna('Data Saída')]), reg(g, 102).saida], ['2026-09-30 00:00', '2026-09-30']);
});

caso('"hoje" e "agora" são os da loja, perto da meia-noite também', () => {
  const de = t => { const o = carregar(t).carregarOpcoes(); return [o.hoje, o.agora]; };
  igual(de(Date.UTC(2026, 11, 25, 1, 30)), ['2026-12-24', '2026-12-24T22:30']);       // em Tóquio já é 25
  igual(de(Date.UTC(2026, 11, 25, 4, 0)), ['2026-12-25', '2026-12-25T01:00']);        // em Los Angeles ainda é 24
  const g = carregar(Date.UTC(2026, 11, 25, 1, 30)), entra = d => g.registrarEntrada({ tipo: 'Bicicleta', descricao: 'Aethos', valor: '30000', dataEntrada: d, donoId: '1' });
  falha(() => entra('2026-12-25'), 'futuro');
  entra('2026-12-24');
  g.registrarConferencia('102');
  igual([g.carregarOpcoes().conferencias['102'], g.listarHistorico()[0].quando], ['2026-12-24', '2026-12-24 22:30']);
});

// ---- QA: entradas malformadas que o servidor aceitava (cada uma era um bug)
const BASE = { tipo: 'Bicicleta', descricao: 'Teste', valor: '1000', dataEntrada: '2026-09-30', donoId: '1' };
[
  ['valor "0"', { valor: '0' }, 'entre R$ 10'],
  ['valor "abc"', { valor: 'abc' }, 'entre R$ 10'],
  ['valor negativo', { valor: '-500' }, 'entre R$ 10'],
  ['valor "24.9" (era "24.900" digitado com ponto)', { valor: '24.9' }, null],
  ['valor acima de 1 milhão', { valor: '1e9' }, 'entre R$ 10'],
  ['data "ontem"', { dataEntrada: 'ontem' }, 'inválida'],
  ['data 31/02', { dataEntrada: '2026-02-31' }, 'inválida'],
  ['data no futuro', { dataEntrada: '2031-05-01' }, 'no futuro'],
  ['data antes de 2020', { dataEntrada: '2019-12-31' }, 'anterior a 2020'],
  ['tipo inexistente', { tipo: 'Patinete' }, 'Selecione bicicleta ou componente'],
  ['dono inexistente', { donoId: '999' }, 'não encontrado'],
  ['dono novo com nome já cadastrado (sem acento, minúsculo)', { donoId: '', donoNovo: '  beatriz   ALMEIDA ' }, 'Já existe'],
].forEach(([nome, mud, erro]) => caso('entrada recusa ' + nome, () => {
  const g = carregar();
  if (erro) falha(() => g.registrarEntrada(Object.assign({}, BASE, mud)), erro);
  else g.registrarEntrada(Object.assign({}, BASE, mud));   // 24.9 é válido no servidor; quem pega "24.900" é a tela
  igual(g.abas['Consignações'].length, erro ? 3 : 4);
}));

[
  ['situação "Em estoque"', { status: 'Em estoque' }, 'Selecione vendido ou retirado'],
  ['situação "Doado"', { status: 'Doado' }, 'Selecione vendido ou retirado'],
  ['canal "Feira"', { canal: 'Feira' }, 'canal'],
  ['saída antes da entrada', { dataSaida: '2026-01-01' }, 'anterior à entrada'],
  ['data "amanhã"', { dataSaida: 'amanhã' }, 'inválida'],
  ['valor "0"', { valor: '0' }, 'entre R$ 10'],
].forEach(([nome, mud, erro]) => caso('saída recusa ' + nome, () => {
  const g = carregar();
  falha(() => g.registrarSaida(Object.assign({ idCons: '102', status: 'Vendido', canal: 'Física', dataSaida: '2026-09-30' }, mud)), erro);
  igual(g.abas['Consignações'][2][9], 'Em estoque');
}));

caso('correção recusa data de entrada ilegível em vez de apagá-la', () => {
  const g = carregar(), a = reg(g, 102);
  falha(() => g.corrigirRegistro({ id: '102', antes: a, depois: Object.assign({}, a, { entrada: 'xx' }) }), 'inválida');
  igual(g.abas['Consignações'][2][10] instanceof Date, true);
});

caso('desfazer recusa consignação que não é a entrada mais recente', () => {
  const g = carregar();
  g.registrarEntrada(Object.assign({}, BASE));   // a 103 passa a ser a mais recente
  falha(() => g.desfazerEntrada({ id: '102', idItem: '12', bike: true, idCliente: '2', donoNovo: true }), 'mais recente');
  igual(g.abas['Consignações'].length, 4);
  igual(g.abas['Proprietários'].length, 4);
});

caso('desfazer não apaga dono antigo mesmo se a tela disser que era novo', () => {
  const g = carregar();
  const r = g.registrarEntrada(Object.assign({}, BASE, { donoId: '1' }));
  g.desfazerEntrada(Object.assign({}, r, { donoNovo: true, idCliente: '1' }));
  igual(g.abas['Proprietários'].map(l => l[1]).includes('Beatriz Almeida'), true);
});

caso('texto que começa com = + - @ é gravado como texto, não fórmula', () => {
  const g = carregar();
  g.registrarEntrada(Object.assign({}, BASE, { descricao: '=IMPORTRANGE("x")', observacoes: '- pago no pix' }));
  const l = g.abas['Consignações'].slice(-1)[0];
  igual([l[5], l[12]], ["'=IMPORTRANGE(\"x\")", "'- pago no pix"]);
});

caso('telefone do dono novo vai como texto (mantém + e zero)', () => {
  const g = carregar();
  g.registrarEntrada(Object.assign({}, BASE, { donoId: '', donoNovo: 'Gabriela Nunes', donoContato: '+55 034 99999-0000' }));
  igual(g.abas['Proprietários'].slice(-1)[0][2], "'+55 034 99999-0000");
});

caso('conferir duas vezes no mesmo dia grava uma linha só', () => {
  const g = carregar();
  g.registrarConferencia('102'); g.registrarConferencia('102');
  igual(g.abas['Histórico de correções'].length, 2);
});

// ---- gravação: trava, repetição, cadastro pela metade
const NOVA = { tipo: 'Bicicleta', descricao: 'Venge', donoId: '3', donoNovo: '', valor: '9000', dataEntrada: '2026-08-10', chave: 'k1' };
const SAIDA = { idCons: '102', status: 'Vendido', canal: 'Física', valor: '30000', dataSaida: '2026-08-20', chave: 'k2' };
const tamanhos = g => ['Consignações', 'Bicicletas', 'Componentes', 'Proprietários'].map(a => g.abas[a].length);

caso('toda gravação confirma na planilha antes de soltar a trava', () => {
  const g = carregar(), a = reg(g, 102);
  g.corrigirRegistro({ id: '102', antes: a, depois: Object.assign({}, a, { valor: '29900' }) });
  g.registrarConferencia('102'); g.registrarSaida(SAIDA); g.desfazerSaida({ id: '102', status: 'Vendido', valor: 31500, obs: '' });
  g.desfazerEntrada(g.registrarEntrada(NOVA));
  igual(g.passos.join(' ').match(/trava( flush)+ solta/g).length, 6); igual(g.passos.join(' ').replace(/trava( flush)+ solta ?/g, ''), '');
});

caso('funciona sem a trava do documento e recusa com a planilha ocupada', () => {
  const g = carregar(); g.planilha.semTravaDoDocumento = true;
  g.registrarSaida(SAIDA); igual(reg(g, 102).status, 'Vendido');
  g.planilha.ocupada = true;
  falha(() => g.registrarConferencia('102'), 'em uso');
});

caso('repetir a mesma entrada ou saída não grava duas vezes', () => {
  const g = carregar(), r = g.registrarEntrada(NOVA), t = tamanhos(g);
  igual(g.registrarEntrada(NOVA), r); igual(tamanhos(g), t);
  igual(g.registrarSaida(SAIDA), g.registrarSaida(SAIDA));
  g.registrarEntrada(Object.assign({}, NOVA, { chave: 'outra' })); igual(tamanhos(g)[0], t[0] + 1);
});

caso('repetir uma correção que já entrou não acusa conflito', () => {
  const g = carregar(), a = reg(g, 102), f = { id: '102', antes: a, depois: Object.assign({}, a, { valor: '29900' }) };
  g.corrigirRegistro(f); igual(g.corrigirRegistro(f), 'Nenhuma alteração.');
});

caso('cache fora do ar não impede nem desfaz a gravação', () => {
  const g = carregar(); g.planilha.semCache = true;
  g.registrarEntrada(NOVA); igual(tamanhos(g)[0], 4);
});

caso('coluna renomeada recusa a entrada sem deixar dono nem item sobrando', () => {
  [['Consignações', 7], ['Bicicletas', 1], ['Proprietários', 1]].forEach(([aba, col]) => {
    const g = carregar(), t = tamanhos(g); g.abas[aba][0][col] = 'Outro nome';
    falha(() => g.registrarEntrada(Object.assign({}, NOVA, { donoId: '', donoNovo: 'Zélia' })), 'não existe na aba ' + aba);
    igual(tamanhos(g), t);
  });
});

caso('falha no meio da entrada volta atrás', () => {
  const g = carregar(), t = tamanhos(g), pegar = g.planilha.ss.getSheetByName;
  g.planilha.ss.getSheetByName = n => { const a = pegar(n); if (a && n === 'Consignações') { const r = a.getRange; a.getRange = (...x) => { const c = r(...x); if (x[0] > 3) c.setValues = () => { throw new Error('Service Spreadsheets failed'); }; return c; }; } return a; };
  falha(() => g.registrarEntrada(Object.assign({}, NOVA, { donoId: '', donoNovo: 'Zélia' })), 'Service');
  igual(tamanhos(g), t);
});

caso('observação da venda soma à da entrada, e desfazer devolve valor, canal e observação', () => {
  const g = carregar(); g.abas['Consignações'][2][8] = 'Online';
  g.registrarSaida(Object.assign({}, SAIDA, { observacoes: 'pago no pix' }));
  igual(reg(g, 102).obs, 'risco no quadro | pago no pix');
  g.desfazerSaida({ id: '102', status: 'Vendido', valor: 31500, loja: 'Online', obs: 'risco no quadro' });
  const r = reg(g, 102); igual([r.obs, r.loja, r.valor, r.saida, r.status], ['risco no quadro', 'Online', 31500, '', 'Em estoque']);
});

caso('venda sem valor na tela nem na planilha é recusada', () => {
  const g = carregar(); g.abas['Consignações'][2][7] = '';
  falha(() => g.registrarSaida(Object.assign({}, SAIDA, { valor: '' })), 'Informe o valor');
  igual(reg(g, 102).status, 'Em estoque');
});

caso('corrigir a passagem antiga não muda o status da bike que voltou', () => {
  const g = carregar(); g.abas['Consignações'].push([103, 11, '', 3, 'Bicicleta', 'Tarmac SL7', 'Daniela Carvalho', 20000, '', 'Em estoque', dia(2026, 8, 12), '', '']);
  g.abas['Bicicletas'][1][2] = 'Em estoque';
  const a = reg(g, 101); g.corrigirRegistro({ id: '101', antes: a, depois: Object.assign({}, a, { status: 'Retirado', loja: '' }) });
  igual(g.abas['Bicicletas'][1][2], 'Em estoque');
});

caso('texto que parece fórmula ou data entra como texto, também no histórico', () => {
  const g = carregar(), r = g.registrarEntrada(Object.assign({}, NOVA, { categoria: '=A1', material: '@x', observacoes: '15/10' }));
  igual([g.abas['Bicicletas'][3][4], g.abas['Bicicletas'][3][6]], ["'=A1", "'@x"]);
  igual(g.abas['Consignações'][3][12], "'15/10");
  const a = reg(g, 102); g.corrigirRegistro({ id: '102', antes: a, depois: Object.assign({}, a, { obs: '- pago' }) });
  igual(g.abas['Histórico de correções'][1][5], "'- pago");
});

caso('ano impossível e texto gigante são recusados', () => {
  const g = carregar(), t = tamanhos(g);
  ['2100', '20023', 'abc'].forEach(ano => falha(() => g.registrarEntrada(Object.assign({}, NOVA, { ano })), 'Ano de fabricação'));
  falha(() => g.registrarEntrada(Object.assign({}, NOVA, { descricao: 'x'.repeat(5000) })), 'Texto longo');
  igual(tamanhos(g), t);
});

caso('preferências ficam na conta, voltam ao abrir e só aceitam o que existe', () => {
  const g = carregar();
  g.salvarPreferencia('tema', 'escuro'); g.salvarPreferencia('tema', 'sistema'); g.salvarPreferencia('inicio', 'painel/produtos');
  const u = g.carregarOpcoes().usuario;
  igual([u.tema, u.inicio], ['sistema', 'painel/produtos']);
  [['tema', 'roxo'], ['inicio', 'cofre'], ['senha', 'x'], ['constructor', 'x']].forEach(p => falha(() => g.salvarPreferencia(...p), 'Preferência inválida'));
});

caso('histórico vem da mudança mais nova para a mais antiga, com data em texto', () => {
  const g = carregar(); igual(g.listarHistorico(), []);
  const a = reg(g, 102);
  g.corrigirRegistro({ id: '102', antes: a, depois: Object.assign({}, a, { valor: '30000' }) }); g.registrarConferencia('102');
  const h = g.listarHistorico();
  igual(h.map(m => [m.id, m.campo, m.antes, m.depois]), [['102', 'conferência', '', 'ainda na loja'], ['102', 'valor', '31500', '30000']]);
  igual(h[0].quem, 'cairo@loja.com');
  g.abas['Histórico de correções'].push([dia(2026, 8, 2), 'x', 101, 'saida', dia(2026, 8, 1), dia(2026, 8, 2)]);
  igual([g.listarHistorico()[0].antes, g.listarHistorico()[0].depois], ['2026-09-01', '2026-09-02']);
  for (let i = 0; i < 300; i++) g.abas['Histórico de correções'].push([dia(2026, 8, 3), 'x', 101, 'obs', '', 'n' + i]);
  igual([g.listarHistorico().length, g.listarHistorico()[0].depois], [150, 'n299']);
});

// ---- abertura da página: o HtmlService recusa ícone sem extensão e etiqueta fora da lista
function abrirPagina(arquivos, recusaTudo) {
  const avisos = [];
  const saida = html => {
    const s = { html, metas: [] };
    s.setTitle = t => { if (recusaTudo) throw new Error('título recusado'); s.titulo = t; return s; };
    s.setFaviconUrl = u => { if (recusaTudo || !/\.(png|ico|gif|jpe?g)$/.test(u)) throw new Error('The favicon icon image type is not supported.'); s.icone = u; return s; };
    s.addMetaTag = n => {
      if (recusaTudo || !['apple-mobile-web-app-capable', 'google-site-verification', 'mobile-web-app-capable', 'twitter:card', 'twitter:site', 'viewport'].includes(n)) throw new Error('The meta tag you specified is not allowed in this context.');
      s.metas.push(n); return s;
    };
    return s;
  };
  const HtmlService = {
    createHtmlOutput: saida,
    createHtmlOutputFromFile: n => { if (!(n in arquivos)) throw new Error('No HTML file named ' + n + ' was found.'); if (arquivos[n] instanceof Error) throw arquivos[n]; return saida(arquivos[n]); },
  };
  const pagina = new Function('HtmlService', 'console', codigo + '\nreturn doGet();')(HtmlService, { warn: m => avisos.push(m) });
  return { pagina, avisos };
}

caso('a página abre com ícone, título e etiquetas aceitos pelo Google', () => {
  const { pagina, avisos } = abrirPagina({ 'Formulário_visual': 'APP' });
  igual([pagina.html, pagina.titulo, pagina.metas.includes('viewport'), !!pagina.icone, avisos], ['APP', 'Cairo Special Bikes', true, true, []]);
});

caso('ícone ou etiqueta recusados não derrubam o app', () => {
  const { pagina, avisos } = abrirPagina({ 'Formulário_visual': 'APP' }, true);
  igual([pagina.html, avisos.length], ['APP', 5]);
});

caso('se o HTML não abrir, a tela mostra o motivo que o Google deu', () => {
  const { pagina } = abrirPagina({ 'Formulário_visual': new Error('Malformed HTML <x>') });
  igual([pagina.html.includes('Malformed HTML &lt;x>'), pagina.html.includes('No HTML file named Formulario was found')], [true, true]);
});

// ---------------------------------------------------------------- a tela
// No navegador e no Apps Script, a segunda função com o mesmo nome toma o lugar da primeira sem avisar.
const ler = f => fs.readFileSync(require('path').join(__dirname, f), 'utf8');
const tela = ler('Formulario.html');
const repetidos = xs => [...new Set(xs.filter((x, i) => xs.indexOf(x) !== i))];
const globais = t => [...t.matchAll(/^(?:async )?(?:function\s+([\wÀ-ú$]+)|var\s+([\wÀ-ú$]+)\s*=)/gm)].map(m => m[1] || m[2]);

const GS = ['Formulario.gs', 'Agente.gs', 'Instagram.gs', 'Canais.gs', 'Curiosidades.gs', 'Contas.gs', 'Fichas.gs'];

caso('todos os arquivos dizem a mesma versão, e a que aparece em Configurações é ela ou um conserto só da tela', () => {
  const v = GS.map(f => /^var VERSAO(?:_[A-Z]+)? = '([\d.]+)'/m.exec(ler(f))[1]).concat(/^var VERSAO_TELA = '([\d.]+)'/m.exec(tela)[1]), dita = /class="versao">Versão ([\d.]+),/.exec(tela)[1];
  igual([v.length, new Set(v).size], [8, 1]);
  // um conserto que só mexe na tela sobe só o número que aparece: assim, basta colar o Formulário_visual
  const [a, b] = [dita, v[0]].map(x => x.split('.').map(Number));
  igual([a.slice(0, 2), a[2] >= b[2]], [b.slice(0, 2), true]);
});

caso('anunciar com um rascunho no meio sempre pergunta, com ou sem bike escolhida', () => {
  const f = /^function anunciarBike\([\s\S]*?^}/m.exec(tela)[0];
  const usar = (bike, mexido, refaz) => {
    const feito = [], campo = { value: bike };
    new Function('el', 'POST', 'postMexido', 'verVista', 'fecharTudo', 'ir', 'trocarDeAnuncio', 'limparPost', 'atualizarRotulo', 'escolherBikePost', 'fotosDeAnuncio', 'trazerDaFicha', 'trazerFotos', 'arquivosDaEntrada', 'pedir', f + '; anunciarBike("7", { fotos: [] });')(
      () => campo, { refaz, fotos: [], abrindo: 0 }, () => mexido, () => {}, () => {}, () => feito.push('abriu'), (perde, segue) => { feito.push(perde ? 'pergunta' : 'segue'); if (!perde) segue(); },
      () => { feito.push('limpou'); campo.value = ''; }, () => {}, () => feito.push('bike ' + campo.value), x => x.fotos, () => {}, () => {}, () => {}, () => {});
    return feito;
  };
  igual(usar('', true), ['pergunta']);
  igual(usar('3', true), ['pergunta']);
  igual(usar('7', true), ['abriu']);
  igual(usar('7', true, {}), ['pergunta']);
  igual(usar('', false), ['segue', 'limpou', 'abriu', 'bike 7']);
  igual(usar('3', false), ['segue', 'limpou', 'abriu', 'bike 7']);
});

caso('o convite para seguir fecha todo carrossel, com a frase da loja, e não conta como texto do assunto', () => {
  const pega = n => new RegExp('^function ' + n + '\\([\\s\\S]*?^}|^function ' + n + '\\(.*}$', 'm').exec(tela)[0];
  const usar = guarda => new Function('guardado', 'CURIO', 'NOME_PECA', /^var CONVITE = .*$/m.exec(tela)[0] + ['convite', 'temFim', 'doAssunto', 'escreveuCurio'].map(pega).join('\n') + 'return { convite, temFim, doAssunto, escreveuCurio };')(() => guarda, {}, { roda: 'Roda', bike: 'Bike' });
  const g = usar(null), f = g.convite(), c = { titulo: '', telas: [{ titulo: '', texto: '' }] };
  igual([f.titulo, /Siga/.test(f.texto), f === g.convite(), g.temFim(c)], ['Curtiu essa?', true, true, false]);
  c.telas.push(f); igual([g.temFim(c), g.doAssunto(c).length, g.escreveuCurio(c)], [true, 1, false]);
  igual(usar('{"titulo":"Gostou?","texto":"Siga a loja.","desenho":"bike","fim":true}').convite(), { fim: true, titulo: 'Gostou?', texto: 'Siga a loja.', desenho: 'bike' });
  igual(usar('{"titulo":"  ","texto":"Siga a loja.","desenho":"nave"}').convite(), { fim: true, titulo: 'Curtiu essa?', texto: 'Siga a loja.', desenho: 'roda' });
  igual(usar('{quebrado').convite().titulo, 'Curtiu essa?');
});

caso('nenhum nome global repetido, na tela e nos arquivos do Apps Script', () => {
  const gs = GS.map(ler).join('\n');
  igual([globais(tela).length > 300, repetidos(globais(tela)), repetidos(globais(gs))], [true, [], []]);
});

caso('nenhum id repetido na tela', () => {
  igual(repetidos([...tela.slice(tela.indexOf('</style>')).matchAll(/<[a-z][^>]*?\sid="([^"]+)"/g)].map(m => m[1])), []);
});

caso('todo botão da tela chama uma função que existe, e todo el() acha o seu elemento', () => {
  const nomes = new Set(globais(tela)), ids = new Set([...tela.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const criado = i => tela.includes("id = '" + i + "'") || tela.includes("id: '" + i + "'") || tela.includes("[['" + i + "'") || tela.includes("], ['" + i + "'") || ids.has(i.replace(/Busca$/, ''));   // os que o programa cria
  const chama = [...tela.matchAll(/\son(?:click|change|input|keydown|scroll)="([^"]+)"/g)].flatMap(m => [...m[1].matchAll(/(?<![.\w])([a-zA-Z]\w*)\(/g)].map(x => x[1])).filter(n => !/^(if|el|function|Number)$/.test(n));
  igual([chama.length > 60, chama.filter(n => !nomes.has(n))], [true, []]);
  igual([...new Set([...tela.matchAll(/\bel\('([^']+)'\)/g)].map(m => m[1]))].filter(i => !ids.has(i) && !criado(i)), []);
});

caso('número repetido na planilha: não vende, não corrige e não desfaz na linha errada', () => {
  const g = carregar(); g.planilha.abas['Consignações'].push([102, 11, '', 1, 'Bicicleta', 'Copiada à mão', 'Beatriz Almeida', 9000, '', 'Em estoque', dia(2026, 7, 6), '', '']);
  const antes = JSON.stringify(g.planilha.abas), r = reg(g, 102);
  falha(() => g.registrarSaida(Object.assign({}, SAIDA, { chave: 'rep-1' })), 'está em 2 linhas da aba Consignações');
  falha(() => g.corrigirRegistro({ id: '102', antes: r, depois: Object.assign({}, r, { valor: '1000' }) }), 'está em 2 linhas');
  falha(() => g.registrarConferencia('102'), 'está em 2 linhas');
  igual(JSON.stringify(g.planilha.abas), antes);
});
caso('situação escrita à mão com outra letra vale; a que não existe volta como está', () => {
  const g = carregar(), c = g.planilha.abas['Consignações'];
  [['vendido ', 'Vendido'], ['VENDIDA', 'Vendido'], ['retirada', 'Retirado'], ['em  Estoque', 'Em estoque'], ['Reservado', 'Reservado'], ['', '']].forEach(([escrito, vale]) => { c[2][9] = escrito; igual(reg(g, 102).status, vale, escrito); });
  c[2][9] = 'em estoque'; g.registrarSaida(Object.assign({}, SAIDA, { chave: 'sit-1' })); igual(c[2][9], 'Vendido');
});

console.log(falhas ? '\n❌ ' + falhas + ' falha(s)' : '\n✅ todos passaram');
process.exit(falhas ? 1 : 0);
