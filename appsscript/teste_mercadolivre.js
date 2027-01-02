// As categorias de bike e peça como o Mercado Livre as descreve (categorias_mercadolivre.json, copiado da API pública
// em 29/12/2026) contra o servidor do app inteiro. Uso: node appsscript/teste_mercadolivre.js
const { carregar, KIT } = require('./teste_google.js'), CAT = require('./categorias_mercadolivre.json');
let n = 0, ruins = 0;
const caso = (nome, f) => { n++; try { f(); } catch (e) { ruins++; console.log('  ✗ ' + nome + ': ' + e.message); } };
const igual = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('esperado ' + JSON.stringify(b) + ', veio ' + JSON.stringify(a)); };
const erro = f => { try { f(); return ''; } catch (e) { return e.message; } };
const RESPOSTAS = { WHEEL_SIZE: '700c', BICYCLE_TYPE: 'De rota', SPEEDS_NUMBER: '22 velocidades', IS_FOLDABLE: 'Não', REQUIRES_ASSEMBLY: 'Não', COLOR: 'Preto fosco', SIZE: '54-58', GENDER: 'Sem gênero', BRAND: 'Cervélo', MODEL: 'P5' };

/** O que a categoria não aceitaria. O campo pedido "sob condição" é cobrado como obrigatório: é o pior caso. */
function recusas(cat, d) {
  const c = CAT[cat], r = [], tem = {}, nome = d.title || d.family_name || '';
  if (!nome || nome.length > c.titulo) r.push('título'); if (!d.pictures.length || d.pictures.length > c.fotos) r.push('fotos');
  for (const a of d.attributes) {
    const x = c.campos.find(y => y.id === a.id); tem[a.id] = a.value_name; if (!x) { r.push('campo que não existe: ' + a.id); continue; }
    if (/^(list|boolean)$/.test(x.value_type) && !x.values.some(v => v.name === a.value_name)) r.push(a.id + ' fora da lista: ' + a.value_name);
    if (x.value_type === 'number' && !/^\d+(\.\d+)?$/.test(a.value_name)) r.push(a.id + ' não é número: ' + a.value_name);
    if (a.value_name.length > (x.value_max_length || 255)) r.push(a.id + ' longo');
  }
  for (const x of c.campos) if (x.tags.required && !tem[x.id]) r.push('falta ' + x.id);
  if (c.campos.some(x => x.id === 'EMPTY_GTIN_REASON') && !tem.GTIN && !tem.EMPTY_GTIN_REASON) r.push('falta o código de barras ou o motivo');
  return r;
}
function loja(cat, marca, novoVendedor) {
  const g = carregar(); g.enviado = null; g.abas.Componentes[1][3] = marca; g.abas.Bicicletas[2][3] = marca;
  g.responder = (url, op) => {
    if (/domain_discovery/.test(url)) return [{ category_id: cat, category_name: CAT[cat].nome }];
    if (/\/attributes$/.test(url)) return CAT[cat].campos;
    if (/users\/me/.test(url)) return { id: 9, tags: novoVendedor ? ['user_product_seller'] : [] };
    if (/items\/validate/.test(url)) { g.enviado = JSON.parse(op.payload); const r = recusas(cat, g.enviado); return r.length ? [400, { cause: r.map(message => ({ message })) }] : [204, '']; }
    return null;
  };
  return g;
}
const PECA = { ...KIT, id: '103', nome: 'Rodas Roval CLX 50', tamanho: '', ano: '', descricao: 'Rodas Roval CLX 50\nPor: R$ 5.000', preco: 5000 };
const publicar = (g, id, at) => { const t = g.cotarMercadoLivre(id).tipos[0]; return g.publicarNoMercadoLivre({ id, tipo: t.tipo, preco: t.preco, atributos: at || RESPOSTAS }); };

for (const cat of Object.keys(CAT)) for (const marca of ['Roval', '']) for (const novo of [false, true]) caso(CAT[cat].nome + (marca ? '' : ', sem marca na planilha') + (novo ? ', conta nova' : ''), () => {
  const bike = /Bicicletas/.test(CAT[cat].nome) && !/Rodas/.test(CAT[cat].nome), g = loja(cat, marca, novo); g.salvarKit(bike ? KIT : PECA); publicar(g, bike ? '102' : '103'); igual(Object.keys(g.ml.itens).length, 1);
  igual(g.enviado.attributes.find(a => a.id === 'BRAND').value_name, marca || 'Cervélo');
});
const BIKE = 'MLB180269', pedido = (g, id) => g.cotarMercadoLivre('102').pedidos.find(p => p.id === id);
caso('marca é sugestão: dá para escrever uma que não está na lista', () => { const g = loja(BIKE, ''); g.salvarKit(KIT); const p = pedido(g, 'BRAND'); igual([p.livre, p.valores.includes('Trek'), p.valores.includes('Cervélo')], [true, true, false]); });
caso('tipo de bicicleta é lista fechada: fora dela é recusado antes de sair', () => { const g = loja(BIKE, 'Trek'); g.salvarKit(KIT); igual(pedido(g, 'BICYCLE_TYPE').livre, undefined); const e = erro(() => publicar(g, '102', { ...RESPOSTAS, BICYCLE_TYPE: 'Speed' })); igual([/Tipo de bicicleta/.test(e), g.enviado], [true, null]); });
for (const [v, vai] of [['22', '22'], ['22 velocidades', '22'], ['22v', '22'], [' 11 ', '11'], ['2x11', ''], ['onze', ''], ['2 x 12', '']]) caso('velocidades: ' + v + (vai ? ' vira ' + vai : ' é recusado'), () => {
  const g = loja(BIKE, 'Trek'); g.salvarKit(KIT); const e = erro(() => publicar(g, '102', { ...RESPOSTAS, SPEEDS_NUMBER: v }));
  if (!vai) return igual([/Quantidade de velocidades \(só o número\)/.test(e), g.enviado], [true, null]); igual([e, g.enviado.attributes.find(a => a.id === 'SPEEDS_NUMBER').value_name], ['', vai]);
});
caso('número com unidade: completa com a unidade da categoria', () => { const g = loja(BIKE, 'Trek'), p = { id: 'X', valores: [], livre: true, numero: true, unidade: 'mm' }; igual(['420', '42 cm', '42,5', 'grande'].map(v => g.respostaMl_(p, v)), ['420 mm', '42 cm', '42.5 mm', '']); });

console.log(ruins ? '\n❌ ' + ruins + ' de ' + n + ' falharam' : '\n' + n + ' publicações nas categorias reais do Mercado Livre passaram');
process.exit(ruins ? 1 : 0);
