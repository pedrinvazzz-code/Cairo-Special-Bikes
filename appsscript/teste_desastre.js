// Ensaio de desastre: a planilha quebra (aba apagada ou renomeada, coluna renomeada, linhas apagadas) com anúncios no ar
// e um post marcado. O app não pode tirar nada do ar, cancelar post nem apagar foto por causa disso, e tem de voltar
// sozinho quando a planilha volta. Nada sai para a internet. Rodar: node appsscript/teste_desastre.js
const fs = require('fs'), path = require('path');
const banco = fs.readFileSync(path.join(__dirname, 'teste_canais.js'), 'utf8').split('\nlet falhas = 0')[0];      // as lojas de mentira são as mesmas
const { noSite, ML, KIT, FOTO } = new Function('require', '__dirname', banco + '\nreturn { noSite, ML, KIT, FOTO };')(require, __dirname);
const copia = x => JSON.parse(JSON.stringify(x));

function loja() {
  const g = noSite(); ML(g); g.porNoAr({ id: '101', canal: 'site', preco: 53900 });
  g.props.INSTAGRAM_TOKEN = 'IGx'; g.props.CANAIS_VISTO = String(g.relogio);
  g.agendarPost({ chave: 'post-abc-123', id: '101', nome: 'Cannondale', legenda: 'Bike à venda', quando: '2026-12-24T20:00', fotos: [FOTO], onde: ['instagram'] });
  g.passar(5);                                   // o acionador já rodou com tudo certo pelo menos uma vez
  return g;
}
const estado = g => ({ site: Object.values(g.sh.produtos).map(p => p.status).join(), ml: Object.values(g.ml.itens).map(i => i.status).join(),
  post: (g.abas.Posts || [[]]).slice(1).map(l => l[g.abas.Posts[0].indexOf('Situação')]).join(), fotos: Object.keys(g.guardadas).length });

let falhas = 0, total = 0;
function caso(nome, quebrar, { vende = false } = {}) {
  total++;
  try {
    const g = loja(), antes = estado(g), abas = copia(g.abas); let erro = '';
    if (antes.site !== 'ACTIVE' || antes.ml !== 'active' || antes.post !== 'Agendado') throw new Error('a loja de teste não montou: ' + JSON.stringify(antes));
    quebrar(g.abas);
    // dois dias e meio de acionador com a planilha quebrada, passando da hora do post e do prazo de apagar foto velha
    for (let i = 0; i < 40; i++) { g.relogio += (i < 30 ? 5 : 180) * 60000; try { g.publicarPosts(); } catch (e) { erro = e.message; } }
    const depois = estado({ ...g, abas: g.abas.Posts && g.abas.Posts[0].includes('Situação') ? g.abas : abas });
    if (vende) { if (depois.site !== 'DRAFT' || depois.ml !== 'paused') throw new Error('a bike vendida continua no ar: ' + JSON.stringify(depois)); return; }
    if (depois.site !== 'ACTIVE' || depois.ml !== 'active') throw new Error('TIROU DO AR: ' + JSON.stringify(depois));
    if (antes.post && /Cancelado/.test(depois.post)) throw new Error('CANCELOU O POST');
    if (depois.fotos < antes.fotos) throw new Error('APAGOU FOTO: ' + antes.fotos + ' para ' + depois.fotos);
    if (process.argv[2] === '-v') console.log('  ✓ ' + nome + (erro ? '  [' + erro + ']' : ''));
  } catch (e) { falhas++; console.log('  ✗ ' + nome + ': ' + e.message); }
}
const renomear = (n, c) => a => { a[n][0][a[n][0].indexOf(c)] = c + ' novo'; };
const COLUNAS = ['ID_Consignação', 'Tipo', 'Item / Produto', 'Proprietário', 'Valor (R$)', 'Status', 'Data Entrada', 'Data Saída'];
COLUNAS.forEach(c => caso('coluna ' + c + ' renomeada', renomear('Consignações', c)));
caso('aba Consignações apagada', a => { delete a['Consignações']; });
caso('aba Consignações renomeada', a => { a.Estoque = a['Consignações']; delete a['Consignações']; });
caso('todas as linhas apagadas', a => { a['Consignações'].length = 1; });
caso('todas as linhas em branco', a => { a['Consignações'].slice(1).forEach(l => l.fill('')); });
caso('cabeçalho apagado', a => { a['Consignações'].shift(); });
caso('só a linha da bike apagada', a => { a['Consignações'].splice(1, 1); });
caso('situação da bike em branco', a => { a['Consignações'][1][6] = ''; });
caso('situação que não existe', a => { a['Consignações'][1][6] = '#REF!'; });
caso('números da coluna ID trocados', a => { a['Consignações'].slice(1).forEach(l => { l[0] = l[0] + 500; }); });
caso('aba Bicicletas apagada', a => { delete a.Bicicletas; });
caso('aba Proprietários apagada', a => { delete a['Proprietários']; });
caso('aba Anúncios apagada', a => { delete a['Anúncios']; });
caso('aba Posts apagada', a => { delete a.Posts; });
caso('aba Kits apagada', a => { Object.keys(a).filter(n => /kit|anunciar|descri/i.test(n)).forEach(n => { delete a[n]; }); });
// a planilha volta pelo histórico de versões do Google: o aviso some sozinho e a venda volta a tirar do ar
function volta(nome, fn) { total++; try { fn(loja()); if (process.argv[2] === '-v') console.log('  ✓ ' + nome); } catch (e) { falhas++; console.log('  ✗ ' + nome + ': ' + e.message); } }
const avisos = g => { const [c, ...l] = g.abas['Anúncios']; return l.map(x => x[c.indexOf('Aviso')]).join('|'); };
volta('avisa enquanto falta, limpa quando volta, e a venda de depois vale', g => {
  const certa = copia(g.abas['Consignações']); g.abas['Consignações'].length = 1; g.passar(5);
  if ((avisos(g).match(/não está na planilha/g) || []).length !== 2) throw new Error('não avisou: ' + avisos(g));
  g.abas['Consignações'] = certa; g.passar(5); if (/não está/.test(avisos(g))) throw new Error('o aviso ficou: ' + avisos(g));
  g.mudar('Status', 'Vendido'); g.passar(5); const e = estado(g); if (e.site !== 'DRAFT' || e.ml !== 'paused') throw new Error(JSON.stringify(e));
});
volta('com a planilha quebrada, a pessoa ainda consegue tirar do ar', g => { g.abas['Consignações'].length = 1; g.passar(5); g.tirarDoAr('101', 'site'); g.tirarDoAr('101', 'mercadolivre'); const e = estado(g); if (e.site !== 'DRAFT' || e.ml !== 'paused') throw new Error(JSON.stringify(e)); });
// o contrário tem de continuar valendo: vendida de verdade sai de todo lugar
['Vendido', 'Retirado'].forEach(s => caso('bike ' + s, a => { a['Consignações'][1][6] = s; }, { vende: true }));
console.log(falhas ? '\n' + falhas + ' de ' + total + ' falharam' : total + ' desastres ensaiados: nada saiu do ar à toa'); process.exit(falhas ? 1 : 0);
