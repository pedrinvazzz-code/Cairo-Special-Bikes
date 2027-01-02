/**
 * Cairo Special Bikes — anúncios fora do Instagram.
 *
 * As fotos e a descrição de um post servem para todos os lugares. Aqui fica o
 * preço de cada um, o texto de cada um, o que está no ar e onde, e a publicação
 * no site (Shopify) e no Mercado Livre. OLX, Semexe, Marketplace e grupos de
 * WhatsApp não têm API que a loja possa usar hoje: a tela entrega tudo pronto
 * para colar, e a pessoa marca o que anunciou.
 *
 * Configuração — Configurações do projeto → Propriedades do script:
 *
 *   SHOPIFY_LOJA            o começo do endereço xxxx.myshopify.com
 *   SHOPIFY_CLIENT_ID       do app criado em dev.shopify.com, com as permissões
 *   SHOPIFY_CLIENT_SECRET   write_products, write_files, write_inventory, read_locations e write_publications
 *   ML_APP_ID               do app criado em developers.mercadolivre.com.br
 *   ML_SECRET
 *   ML_RETORNO              o endereço deste app, igual ao cadastrado no Mercado Livre
 *
 * Dá para colar pelo app, em Configurações → Contas (ver Contas.gs). O token do Mercado Livre não é colado: é lá também que se entra.
 * O acionador é o mesmo do Instagram (publicarPosts). Para conferir: testarCanais.
 *
 * A CONTA DO PREÇO
 *
 *   A taxa incide sobre o preço já aumentado. Somar 15% não paga uma taxa de 15%:
 *   é preciso dividir por 0,85. Tudo é feito em centavos inteiros, a taxa em
 *   centésimos de por cento, e o arredondamento é sempre a favor da loja.
 *
 * O QUE NÃO PODE ACONTECER, e onde cada coisa é barrada:
 *
 *   a loja receber menos    conta_ confere o resultado e para se não fechar
 *   taxa trocada ou vazia   sem taxa cadastrada não há preço, e 0,15 no lugar de 15 é recusado
 *   preço diferente do que  a tela manda o preço que mostrou; o servidor refaz a conta
 *   a pessoa viu            com a planilha de agora e recusa se mudou
 *   anunciar duas vezes     o anúncio é marcado como "Criando" ANTES de publicar, e a
 *                           segunda tentativa procura o que já existe pelo código da bike
 *   vender duas vezes       bike fechada sai do site e do Mercado Livre sozinha
 *   preço velho no texto    descrição com preço diferente da planilha não é entregue
 *   frete grátis na conta   se o Mercado Livre devolver o anúncio com frete grátis ou com
 *   da loja                 outro preço, ele é pausado na hora
 */

var VERSAO_CANAIS = '5.9.0';            // a mesma em todos os arquivos do app (ver partesVelhas_, em Formulario.gs)

var CANAIS = [
  { id: 'site',         nome: 'Site da loja',            api: true,             titulo: 100 },
  { id: 'mercadolivre', nome: 'Mercado Livre',           api: true, taxa: true, titulo: 60, simples: true, cruas: true },
  { id: 'semexe',       nome: 'Semexe',                             taxa: true, titulo: 80 },
  { id: 'olx',          nome: 'OLX',                                            titulo: 90 },
  { id: 'marketplace',  nome: 'Marketplace do Facebook',                        titulo: 99 },
  { id: 'whatsapp',     nome: 'Grupos de WhatsApp',                             titulo: 100, inteiro: true, arte: true }
];

var ABA_TAXAS = 'Taxas', ABA_KITS = 'Kits', ABA_ANUNCIOS = 'Anúncios';
var COLUNAS_CANAIS = {
  'Taxas':    ['Canal', 'Taxa (%)', 'Valor fixo (R$)', 'Quem', 'Mexido em'],
  'Kits':     ['ID_Consignação', 'Pasta', 'Nome', 'Tamanho', 'Ano', 'Descrição', 'Fotos', 'Arte', 'Quem', 'Mexido em'],
  'Anúncios': ['ID_Consignação', 'Canal', 'Situação', 'Preço', 'Taxa (%)', 'Valor fixo (R$)', 'Valor base', 'ID no canal', 'Link', 'Aviso', 'Quem', 'Mexido em'],
  // as duas do Fichas.gs
  'Fotos':       ['ID_Consignação', 'Foto', 'Mais', 'Origem', 'Conferir', 'Quem', 'Mexido em'],
  'Compradores': ['ID_Consignação', 'Nome', 'Contato', 'Quem', 'Mexido em']
};
var NO_AR = ['Criando', 'Rascunho', 'No ar'];

function canal_(id) {
  for (var i = 0; i < CANAIS.length; i++) if (CANAIS[i].id === id) return CANAIS[i];
  throw new Error('Canal de anúncio desconhecido.');
}


// --------------------------------------------------------------- dinheiro

var TAXA_MAX = 4000;                    // 40%, em centésimos de por cento
var FIXO_MAX = 100000;                  // R$ 1.000, em centavos

/** Reais para centavos inteiros. Recusa fração de centavo em vez de arredondar calado. */
function centavos_(v, rotulo) {
  var n = valorValido_(typeof v === 'number' ? v : numero_(v), rotulo), c = Math.round(n * 100);
  if (Math.abs(n * 100 - c) > 0.001) throw new Error((rotulo || 'O valor') + ' tem fração de centavo. Confira na planilha.');
  return c;
}

/** "15", "12,5", "15%" ou 15 em centésimos de por cento. null se não foi preenchida. */
function taxaBp_(v) {
  var s = String(v === null || v === undefined ? '' : v).replace(/[%\s]/g, '').replace(',', '.');
  if (!s) return null;
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(s)) throw new Error('Taxa inválida. Use apenas números, como 15 ou 12,5.');
  var bp = Math.round(Number(s) * 100);
  if (bp > 0 && bp < 100) throw new Error('Taxa de ' + s.replace('.', ',') + '%? Para 15%, digite 15.');
  if (bp > TAXA_MAX) throw new Error('Taxa acima de ' + TAXA_MAX / 100 + '%. Confira o número.');
  return bp;
}
function fixoC_(v) {
  var s = String(v === null || v === undefined ? '' : v).trim();
  if (!s) return 0;
  if (!/^(R\$)?\s*\d[\d.,]*$/.test(s)) throw new Error('Valor fixo inválido. Use apenas números, como 6,75.');
  var n = numero_(s), c = Math.round(n * 100);
  if (c > FIXO_MAX || Math.abs(n * 100 - c) > 0.001) throw new Error('Valor fixo inválido. O limite é R$ 1.000.');
  return c;
}

/** Quanto o canal desconta. Fração de centavo conta contra a loja, que é o pior caso. */
function cobra_(precoC, bp, fixo) { return Math.ceil(precoC * bp / 10000) + fixo; }

/** O menor preço, em centavos, que deixa pelo menos valorC na mão da loja. */
function precoMinimo_(valorC, bp, fixo) {
  var p = Math.ceil((valorC + fixo) * 10000 / (10000 - bp));
  while (p - cobra_(p, bp, fixo) < valorC) p++;
  while (p > 1 && p - 1 - cobra_(p - 1, bp, fixo) >= valorC) p--;
  return p;
}

/** Sempre para cima: de 100 em 100 reais a partir de 5 mil, de 10 em 10 a partir de 500, de 1 em 1 abaixo. */
function arredondar_(c) {
  var passo = c >= 500000 ? 10000 : c >= 50000 ? 1000 : 100;
  return Math.ceil(c / passo) * passo;
}

/** A conta inteira de um anúncio. Sem taxa, o preço é o da planilha, sem arredondar. */
function conta_(valorC, bp, fixo) {
  var preco = bp || fixo ? arredondar_(precoMinimo_(valorC, bp, fixo)) : valorC;
  return fechar_(valorC, preco, bp, fixo);
}
function fechar_(valorC, precoC, bp, fixo) {
  var cobra = cobra_(precoC, bp, fixo), recebe = precoC - cobra;
  if (!(recebe >= valorC) || !(precoC >= valorC) || precoC > VALOR_MAX * 200) {
    throw new Error('Erro no cálculo do preço para ' + reais_(valorC) + ' com taxa de ' + bp / 100 + '%. Confira a taxa antes de anunciar.');
  }
  return { valor: valorC, preco: precoC, cobra: cobra, recebe: recebe, bp: bp, fixo: fixo };
}

/** Centavos como a loja escreve: R$ 63.500 ou R$ 63.500,50. */
function reais_(c) {
  var s = String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+$)/g, '.'), r = c % 100;
  return 'R$ ' + s + (r ? ',' + ('0' + r).slice(-2) : '');
}
/** Centavos como as APIs esperam: "63500.00". */
function decimal_(c) { return Math.floor(c / 100) + '.' + ('0' + c % 100).slice(-2); }
function porcento_(bp) { return String(bp / 100).replace('.', ',') + '%'; }


// --------------------------------------------------------- as abas do app

function abaCanais_(nome, criar) {
  var ss = SpreadsheetApp.getActive(), aba = ss.getSheetByName(nome);
  if (!aba && criar) {
    aba = ss.insertSheet(nome);
    aba.appendRow(COLUNAS_CANAIS[nome]);
    aba.setFrozenRows(1);
  }
  if (aba) {
    var cols = colunas_(aba), falta = COLUNAS_CANAIS[nome].filter(function (c) { return !cols[c]; });
    if (falta.length) throw new Error('Na aba ' + nome + ' falta a coluna ' + falta.join(', ') + '.');
  }
  return aba;
}

function lerAba_(nome) {
  var aba = abaCanais_(nome);
  if (!aba) return [];
  var cols = colunas_(aba), fuso = fusoPlanilha_();
  return dados_(aba).map(function (l, i) {
    var p = { linha: i + 2 };
    COLUNAS_CANAIS[nome].forEach(function (c) {
      var v = l[cols[c] - 1];
      p[c] = v instanceof Date ? Utilities.formatDate(v, fuso, "yyyy-MM-dd'T'HH:mm") : semAspa_(v).trim();
    });
    return p;
  });
}

/**
 * Cria ou muda uma linha, com a planilha travada. `eh` acha a linha; `so`, se vier,
 * confere a linha de agora e lança erro se a mudança não vale mais.
 */
function gravarNaAba_(nome, eh, novo, so) {
  var trava = travar_();
  try {
    var aba = abaCanais_(nome, true), cols = colunas_(aba), atual = lerAba_(nome).filter(eh)[0] || null;
    if (so) so(atual);
    novo['Quem'] = Session.getActiveUser().getEmail() || (atual && atual['Quem']) || '';
    novo['Mexido em'] = agora_();
    // a linha inteira de uma vez: cortada no meio, ficaria um anúncio sem situação ou uma foto apontando para nada
    var linha = atual ? atual.linha : linhaNova_(aba), todas = COLUNAS_CANAIS[nome], onde = todas.map(function (c) { return cols[c]; });
    var de = Math.min.apply(null, onde), ate = Math.max.apply(null, onde), v = [];
    if (ate - de + 1 === todas.length) {
      todas.forEach(function (c) { v[cols[c] - de] = textoPuro_(novo[c] !== undefined ? novo[c] : atual ? atual[c] : ''); });
      aba.getRange(linha, de, 1, v.length).setNumberFormat('@').setValues([v]);
    } else todas.forEach(function (c) {              // alguém pôs uma coluna no meio: essa não é do app
      if (novo[c] !== undefined) aba.getRange(linha, cols[c]).setNumberFormat('@').setValue(textoPuro_(novo[c]));
    });
    SpreadsheetApp.flush();
    return atual;
  } finally {
    soltar_(trava);
  }
}


// ------------------------------------------------------------------ taxas

/** canal -> { bp, fixo } ou { erro }. bp null: ninguém cadastrou. */
function lerTaxas_() {
  var t = {};
  CANAIS.forEach(function (c) { t[c.id] = { bp: c.taxa ? null : 0, fixo: 0 }; });
  var vistos = {};
  lerAba_(ABA_TAXAS).forEach(function (l) {
    var c = CANAIS.filter(function (x) { return x.id === l['Canal'] || x.nome === l['Canal']; })[0];
    if (!c) return;
    try {
      if (vistos[c.id]) throw new Error('Aparece duas vezes na aba Taxas.');
      vistos[c.id] = true;
      var bp = taxaBp_(l['Taxa (%)']);
      t[c.id] = { bp: bp === null && !c.taxa ? 0 : bp, fixo: fixoC_(l['Valor fixo (R$)']) };
    } catch (e) {
      t[c.id] = { bp: null, fixo: 0, erro: e.message };
    }
  });
  return t;
}

/** A conta de um canal com a taxa cadastrada. Sem taxa, erro: nunca um preço chutado. */
function contaDoCanal_(canal, valorC, taxas) {
  var t = (taxas || lerTaxas_())[canal.id];
  if (t.erro) throw new Error('Taxa de ' + canal.nome + ': ' + t.erro);
  if (t.bp === null) throw new Error('Cadastre a taxa de ' + canal.nome + ' em Configurações.');
  return conta_(valorC, t.bp, t.fixo);
}

function listarTaxas() {
  exigirAcesso_();
  var t = lerTaxas_();
  return CANAIS.map(function (c) {
    var x = t[c.id], r = { canal: c.id, nome: c.nome, exige: !!c.taxa, taxa: x.bp === null ? '' : x.bp / 100, fixo: x.fixo / 100, erro: x.erro || '', modo: modoFotos_(c), soCruas: !!c.cruas };
    if (x.bp || x.fixo) r.exemplo = naTela_(conta_(1000000, x.bp || 0, x.fixo));
    return r;
  });
}

function salvarTaxa(f) {
  exigirAcesso_();
  var c = canal_(f && f.canal), bp = taxaBp_(f.taxa), fixo = fixoC_(f.fixo);
  if (bp === null && c.taxa) throw new Error('Informe a taxa de ' + c.nome + '.');
  if (bp || fixo) conta_(1000000, bp || 0, fixo);
  gravarNaAba_(ABA_TAXAS, function (l) { return l['Canal'] === c.nome || l['Canal'] === c.id; },
    { 'Canal': c.nome, 'Taxa (%)': bp === null ? '' : String(bp / 100).replace('.', ','), 'Valor fixo (R$)': decimal_(fixo).replace('.', ',') });
  return listarTaxas();
}

/** Centavos viram reais só aqui, na saída para a tela. */
function naTela_(c) { return { valor: c.valor / 100, preco: c.preco / 100, cobra: c.cobra / 100, recebe: c.recebe / 100, taxa: c.bp / 100, fixo: c.fixo / 100 }; }


// ----------------------------------------------------------- texto e fotos

var PROIBIDO = new RegExp([
  'R\\$\\s*\\d', '\\d\\s*(?:mil\\s*)?reais\\b', '\\d{1,2}\\s*x\\s*(?:de\\b|sem\\s+juros|no\\s+cart|iguais)',     // preço e parcela
  'https?:', 'www\\.', '[a-z0-9]\\.com(?:\\.br|\\/|\\s|$)', '@\\w', 'whats\\s?app', '\\binstagram\\b',              // link e rede
  '\\(\\d{2}\\)\\s*9?\\s?\\d{4}', '\\b(?!(?:19|20)\\d\\d[-.\\s](?:19|20)\\d\\d\\b)9?\\d{4}[-.\\s]\\d{4}\\b'         // telefone, mas não "2021-2022"
].join('|'), 'i');

/**
 * A descrição sem preço, link, contato e hashtag. Onde o preço é outro, "Por: R$ 53.900" no
 * texto derruba a conta inteira; e marketplace nenhum gosta de contato no anúncio.
 */
function textoLimpo_(t, valorC, simples) {
  var valor = String(Math.floor(valorC / 100)), pontos = valor.replace(/\B(?=(\d{3})+$)/g, '[.,\\s]?');
  var doValor = new RegExp('(^|[^\\d.,])' + pontos + '(?![\\d]|[.,]\\d{3})');      // "53.900" sozinho também é preço
  // "Part No. 94924-0058" parece telefone, e levava a linha do quadro junto
  function proibida(l) { return PROIBIDO.test(l.replace(/\b(?:part no|p\/n|sku|ref|c[óo]d(?:igo)?)\.?\s*:?\s*[\w-]*\d[\w-]*/gi, '')) || (valor.length > 4 && doValor.test(l)); }
  var s = String(t || '').replace(/\r/g, '').split('\n').filter(function (l) {
    return !proibida(l) && !/^\W*(promo[çc][ãa]o\b|oferta\b.{0,40}$|black friday|(de|por|pre[çc]o|valor)\s*:|link\b.*(site|parcela))|^\s*(#\S+\s*)+$/i.test(l);
  }).join('\n');
  // o Mercado Livre só aceita texto simples: sem emoji
  if (simples) s = s.replace(/[^\n\x20-\x7e\u00a0-\u00ff\u2013\u2014\u2018-\u201d\u2022\u2026]/g, '');
  return s.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}

/** O que não é o preço da bike: parcela, e quanto ela custou ou custa nova. A tela tem a mesma regra, com o mesmo nome. */
var OUTRO_VALOR = /\d\s*(?:x|vezes|parcelas)\s*(?:sem juros\s*|s\/ juros\s*|iguais\s*)?(?:de\s*)?$|parcelas?\s*(?:de\s*)?$|aquisi|custou|custa nov|nov[ao] custa|tabela|de mercado|desconto|economi|(?:frete|entrada|sinal)\s*(?:de\s*)?:?\s*$/i;

/**
 * Os preços que a descrição diz, fora o antigo da promoção. Se diz algum, um tem que ser o da planilha. "Por: R$ 20.000" tem
 * que ser ele, a não ser que seja uma opção da mesma bike: "R$ 20.000 c/ rodas de alumínio", "R$ 23.000 em 12x".
 */
function conferirPrecoNoTexto_(t, valorC) {
  var ditos = [], por = [], fim = 0, m, re = /R\$\s*(\d(?:[\d.,]*\d)?)/gi;
  t = String(t || '');
  while ((m = re.exec(t))) {
    var antes = t.slice(Math.max(fim, t.lastIndexOf('\n', m.index) + 1), m.index), depois = t.slice(re.lastIndex).split('\n')[0];
    fim = re.lastIndex;
    if (OUTRO_VALOR.test(antes) || (/(^|[^a-zà-ÿ])de\s*:?\s*$/i.test(antes) && !/(partir|acima|abaixo|valor|pre[çc]o|perto|cerca|oferta|proposta)s?\s+de\s*:?\s*$/i.test(antes))) continue;
    var c = Math.round(numero_(m[1].replace(/(\d),(\d{3}),(\d\d)$/, '$1.$2,$3')) * 100);
    ditos.push(c);
    if (/por\s*:?\s*$/i.test(antes) && !/sem as rodas/i.test(antes) && !/^\s*\(?(c\/|com\s|s\/|sem\s|cada\s|[àa] vista|em \d+\s*x|no (pix|cart))/i.test(depois)) por.push(c);
  }
  var errado = por.filter(function (c) { return c !== valorC; })[0] || (ditos.length && ditos.indexOf(valorC) < 0 ? ditos[0] : 0);
  if (errado) throw new Error('A descrição informa ' + reais_(errado) + ' e a planilha, ' + reais_(valorC) + '. Corrija antes de anunciar.');
}

/**
 * O preço do post é o da planilha, e a descrição não fala em outro. O Instagram.gs passa por aqui
 * antes de mandar qualquer coisa: sem isso o post saía com um preço que os outros lugares recusavam.
 */
function conferirAnuncio_(item, preco, descricao) {
  var valorC = centavos_(item.valor, 'O valor da bike'), c = Math.round(Number(preco) * 100) || 0;
  if (c !== valorC) throw new Error('O preço do post é ' + reais_(c) + ' e o da planilha é ' + reais_(valorC) + '. Corrija antes de anunciar.');
  conferirPrecoNoTexto_(descricao, valorC);
}

/** "Bicicleta Cannondale Systemsix Hi-Mod Tam 58 2021", até onde couber, sem cortar palavra. */
function titulo_(k, max) {
  var t = limparLinha_(k['Nome'], 200), tam = k['Tamanho'].replace(/\s*cm$/i, '');
  if (t.length > max) t = t.slice(0, max + 1).replace(/\s+\S*$/, '').slice(0, max);
  [tam && tam !== 'N/A' ? 'Tam ' + tam : '', /^\d{4}$/.test(k['Ano']) ? k['Ano'] : ''].forEach(function (x) {
    if (x && t.length + 1 + x.length <= max && t.indexOf(x) < 0) t += ' ' + x;
  });
  return t;
}

function fotosDoKit_(k) {
  var base = pastaFotos_() + 'public/posts/' + k['Pasta'] + '/', n = Number(k['Fotos']) || 0, r = [];
  for (var i = 1; i <= n; i++) r.push(base + i + '.jpg');
  return { fotos: r, arte: k['Arte'] === 'sim' ? base + (n + 1) + '.jpg' : '' };
}

/**
 * Com que fotos cada lugar sai: só as cruas, ou a arte na frente delas. O Mercado Livre modera
 * anúncio com texto, logo ou moldura na foto: lá são sempre as cruas, não importa o que se escolha.
 */
function fotosEscolhidas_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('FOTOS_LUGARES')) || {}; } catch (e) { return {}; } }
function modoFotos_(c) {
  if (c.cruas) return 'cruas';
  var m = fotosEscolhidas_();
  return m[c.id] === 'arte' || m[c.id] === 'cruas' ? m[c.id] : c.arte ? 'arte' : 'cruas';
}
function fotosDoLugar_(k, c) {
  var f = fotosDoKit_(k);
  if (!f.fotos.length) throw recusa_('As fotos deste anúncio foram excluídas após um mês do fechamento. Salve o anúncio novamente com as fotos.');
  return modoFotos_(c) === 'arte' && f.arte ? [f.arte].concat(f.fotos) : f.fotos;
}
/** Vale para a loja inteira, daqui para a frente. */
function escolherFotosDoLugar(canal, modo) {
  exigirEdicao_();
  var c = canal_(canal), m = fotosEscolhidas_();
  if (modo !== 'arte' && modo !== 'cruas') throw new Error('Selecione com arte ou sem arte.');
  if (c.cruas && modo === 'arte') throw new Error('O ' + c.nome + ' só aceita fotos sem texto, logo ou moldura.');
  m[c.id] = modo; PropertiesService.getScriptProperties().setProperty('FOTOS_LUGARES', JSON.stringify(m));
  return modo;
}

function kitSeTiver_(id) { return lerAba_(ABA_KITS).filter(function (x) { return x['ID_Consignação'] === String(id); })[0]; }
function kitDe_(id) {
  var k = kitSeTiver_(id);
  if (!k) throw new Error('Esta bike não tem fotos e descrição salvas. Crie um novo anúncio.');
  return k;
}

/** Os dois lados de qualquer anúncio: o kit guardado e a consignação de agora. */
function paraAnunciar_(id) {
  var k = kitDe_(id), item = itemDoPost_(id);
  if (!item) throw new Error('Esta bike não está mais na planilha.');
  if (item.status !== 'Em estoque') throw new Error('Esta bike não está mais em estoque.');
  return { kit: k, item: item, valorC: centavos_(item.valor, 'O valor da bike') };
}

/** O que a tela mostrou tem que ser o que vai ser anunciado. */
function conferirVisto_(visto, c) {
  if (Math.round(Number(visto) * 100) !== c.preco) {
    throw new Error('O preço atual é ' + reais_(c.preco) + '. Confira e confirme novamente.');
  }
}

/**
 * Neste lugar ainda estão as fotos ou o texto de antes. Fica no fim do Aviso, junto do que mais houver (preço,
 * venda), e só sai quando alguém troca: nenhum outro aviso pode apagar este.
 */
var MUDOU = 'FOTOS: As fotos ou o texto foram alterados. Atualize este canal.';
function fotosVelhas_(a) { return !!a && a['Aviso'].indexOf(MUDOU) >= 0; }
function semFotos_(a) { return a['Aviso'].replace(MUDOU, '').trim(); }
function comFotos_(a, aviso) { return fotosVelhas_(a) ? (aviso + ' ' + MUDOU).trim() : aviso; }

/**
 * f: { chave, id, nome, tamanho, ano, descricao, preco, fotos, arte, vindas, giradas }. Guarda uma vez, serve para todos os lugares.
 * vindas: de que endereço veio cada foto (da ficha ou do anúncio antigo), ou vazio para a que saiu do aparelho agora.
 * giradas: o endereço da que estava deitada, nas que a pessoa girou: na ficha, a de pé fica no lugar dela.
 */
function salvarKit(f) {
  exigirEdicao_();
  var chave = String((f && f.chave) || '');
  if (!/^[a-z0-9-]{8,60}$/.test(chave)) throw new Error('Recarregue o app e tente novamente.');
  var item = itemDoPost_(f.id), pasta = 'kit-' + String(f.id).replace(/[^\w-]/g, '') + '-' + chave;
  if (!item) throw new Error('Selecione a bike do anúncio.');
  if (item.status !== 'Em estoque') throw new Error('Esta bike não está mais em estoque.');
  conferirAnuncio_(item, f.preco, f.descricao);
  var descricao = conferirLegenda_(f.descricao), fotos = conferirFotos_(f.fotos), eh = function (l) { return l['ID_Consignação'] === item.id; };
  var ja = lerAba_(ABA_KITS).filter(eh)[0];
  if (!ja || ja['Pasta'] !== pasta) {
    var ficha = typeof fotosDaBike_ === 'function' ? fotosDaBike_(item.id).fotos : null, velhas = ja ? fotosDoKit_(ja).fotos : [];
    vigiarPastas_([[pasta, fotos.length + 1]].concat(ja && Number(ja['Fotos']) ? [[ja['Pasta'], Number(ja['Fotos']) + 1]] : []));
    guardarFotos_(pasta, f.arte ? fotos.concat(conferirFotos_([f.arte])) : fotos);
    gravarNaAba_(ABA_KITS, eh, { 'ID_Consignação': item.id, 'Pasta': pasta, 'Nome': limparLinha_(f.nome || item.item, 80), 'Tamanho': limparLinha_(f.tamanho, 20),
                                 'Ano': limparLinha_(f.ano, 10), 'Descrição': descricao, 'Fotos': fotos.length, 'Arte': f.arte ? 'sim' : 'não' });
    if (ficha) fotosDoAnuncioNaFicha_(item.id, ficha, velhas, fotosDoKit_(lerAba_(ABA_KITS).filter(eh)[0]).fotos, f.vindas || [], f.giradas || []);
    if (ja) avisarQueMudou_(item.id);
  }
  return listarAnuncios();
}
/** Das pastas trocadas ontem e das que podiam sobrar (vigiarPastas_, em Instagram.gs), some só a que ninguém usa. */
function apagarVencidas_() {
  if (!abasInteiras_()) return;                        // sem a aba, toda foto parece sem dono: espera ela voltar
  var agora = agora_(), venceram = filaDeApagar_().filter(function (x) { return x[2] < agora; }).slice(0, 5);
  if (!venceram.length) return;
  venceram.forEach(function (x) { if (!pastaEmUso_(x[0])) apagarFotos_(x[0], 1, x[1]); });
  guardarFila_(filaDeApagar_().filter(function (x) { return !venceram.some(function (v) { return v[0] === x[0] && v[2] === x[2]; }); }));
}
/** As abas do app que já existiram continuam na planilha? Apagada sem querer, ela volta pelo histórico de versões do Google. */
function abasInteiras_() {
  var props = PropertiesService.getScriptProperties(), antes = (props.getProperty('ABAS_DO_APP') || '').split(',').filter(Boolean), ss = SpreadsheetApp.getActive();
  var hoje = [ABA_KITS, ABA_ANUNCIOS, 'Posts', 'Fotos'].filter(function (n) { return !!ss.getSheetByName(n); }), falta = antes.filter(function (n) { return hoje.indexOf(n) < 0; });
  if (falta.length) { console.warn('Aba ausente: ' + falta.join(', ')); return false; }
  if (hoje.length > antes.length) props.setProperty('ABAS_DO_APP', hoje.join(','));
  return true;
}
/** O anúncio, um post ou a ficha de alguma bike ainda mostra as fotos dessa pasta? */
function pastaEmUso_(pasta) {
  return lerAba_(ABA_KITS).some(function (k) { return k['Pasta'] === pasta && Number(k['Fotos']) > 0; }) ||
         postsDaAba_().some(function (p) { return p.ID === pasta && p['Situação'] !== 'Cancelado'; }) ||
         (typeof ABA_FOTOS === 'string' ? lerAba_(ABA_FOTOS) : []).some(function (l) { return (l['Foto'] + ' ' + l['Mais']).indexOf('/' + pasta + '/') >= 0; });
}
/** O anúncio como foi guardado, para abrir de novo no formulário. */
function abrirKit(id) {
  exigirAcesso_();
  var k = paraAnunciar_(id).kit;
  var f = fotosDoKit_(k);
  return { fotos: f.fotos, arte: f.arte, texto: k['Descrição'], nome: k['Nome'], tamanho: k['Tamanho'], ano: k['Ano'], crua: k['Arte'] !== 'sim' };
}
/** Guardaram o anúncio de novo: onde ele já existe, as fotos continuam as de antes até alguém trocar. */
function avisarQueMudou_(id) {
  lerAba_(ABA_ANUNCIOS).forEach(function (a) {
    if (a['ID_Consignação'] !== String(id) || fotosVelhas_(a) || !canalDaLinha_(a)) return;
    if (a['Situação'] === 'No ar' || (a['ID no canal'] && /^(Rascunho|Fora do ar)$/.test(a['Situação']))) gravarAnuncio_(id, canalDaLinha_(a).id, { 'Aviso': (a['Aviso'] + ' ' + MUDOU).trim() });
  });
}
/** A pessoa trocou as fotos naquele lugar. */
function jaTroquei(id, canal) {
  exigirAcesso_();
  var a = anuncioDe_(id, canal);
  if (fotosVelhas_(a)) gravarAnuncio_(id, canal, { 'Aviso': semFotos_(a) });
  return listarAnuncios();
}


// --------------------------------------------------------- o que está no ar

function ehAnuncio_(id, canal) {
  var c = canal_(canal);
  return function (l) { return l['ID_Consignação'] === String(id) && (l['Canal'] === c.nome || l['Canal'] === c.id); };
}
function anuncioDe_(id, canal) { return lerAba_(ABA_ANUNCIOS).filter(ehAnuncio_(id, canal))[0] || null; }

function gravarAnuncio_(id, canal, novo, c, so) {
  novo['ID_Consignação'] = String(id); novo['Canal'] = canal_(canal).nome;
  if (c) { novo['Preço'] = decimal_(c.preco); novo['Taxa (%)'] = decimal_(c.bp); novo['Valor fixo (R$)'] = decimal_(c.fixo); novo['Valor base'] = decimal_(c.valor); }
  return gravarNaAba_(ABA_ANUNCIOS, ehAnuncio_(id, canal), novo, so);
}
/** "63500.00", do jeito que decimal_ gravou, de volta a centavos. NaN se alguém mexeu. */
function lidoC_(t) { return /^\d+[.,]\d{2}$/.test(t) ? Number(t.replace(/[.,]/, '')) : /^\d+$/.test(t) ? Number(t) * 100 : NaN; }

/** Compara o que está anunciado com a conta de agora. */
function situacaoPreco_(a, certo) {
  var no = lidoC_(a['Preço']), bp = lidoC_(a['Taxa (%)']), fixo = lidoC_(a['Valor fixo (R$)']);
  if (isNaN(no) || isNaN(bp) || isNaN(fixo)) return 'ilegivel';
  if (no === certo.preco) return '';
  return no - cobra_(no, Math.max(bp, certo.bp), Math.max(fixo, certo.fixo)) < certo.valor ? 'baixo' : 'mudou';
}

/** Com o anúncio já no Mercado Livre, vale a taxa que ele mesmo informou para aquela categoria. */
function contaDoAnuncio_(canal, valorC, a, taxas) {
  var bp = a && a['ID no canal'] && canal.taxa ? lidoC_(a['Taxa (%)']) : NaN, fixo = a ? lidoC_(a['Valor fixo (R$)']) : NaN;
  return bp > 0 && bp <= TAXA_MAX && fixo >= 0 ? conta_(valorC, bp, fixo) : contaDoCanal_(canal, valorC, taxas);
}

/** Tudo o que a tela mostra. Um canal com problema não derruba os outros. */
function listarAnuncios() {
  exigirAcesso_();
  var props = PropertiesService.getScriptProperties(), taxas = lerTaxas_(), anuncios = lerAba_(ABA_ANUNCIOS), itens = {}, base = (props.getProperty('SUPABASE_URL') || '').replace(/\/+$/, '');
  var aba = aba_('consignacoes'), cols = colunas_(aba);
  dados_(aba).forEach(function (l) { var r = registro_(l, cols); itens[r.id] = r; });
  return {
    ligados: { site: !!props.getProperty('SHOPIFY_CLIENT_SECRET'), mercadolivre: !!props.getProperty('ML_REFRESH'), mlPronto: !!(props.getProperty('ML_APP_ID') && props.getProperty('ML_SECRET') && props.getProperty('ML_RETORNO')) },
    kits: lerAba_(ABA_KITS).reverse().filter(function (k) {
      var i = itens[k['ID_Consignação']];         // bike fechada só aparece enquanto houver anúncio para tirar
      return (i && i.status === 'Em estoque') || anuncios.some(function (a) { return a['ID_Consignação'] === k['ID_Consignação'] && NO_AR.indexOf(a['Situação']) >= 0; });
    }).slice(0, 150).map(function (k) {
      var id = k['ID_Consignação'], item = itens[id], fora = !item || item.status !== 'Em estoque', n = Number(k['Fotos']) || 0;
      var url = base + '/storage/v1/object/public/posts/' + k['Pasta'] + '/';
      return {
        id: id, nome: k['Nome'], temArte: k['Arte'] === 'sim', valor: item ? item.valor : 0, status: item ? item.status : 'Fora da planilha', capa: n ? url + (k['Arte'] === 'sim' ? n + 1 : 1) + '.jpg' : '',
        canais: CANAIS.map(function (c) {
          var a = anuncios.filter(ehAnuncio_(id, c.id))[0], r = { canal: c.id, nome: c.nome, api: !!c.api, modo: modoFotos_(c), soCruas: !!c.cruas, situacao: a ? a['Situação'] : '', aviso: a ? a['Aviso'] : '',
                                                                 link: a && /^https:\/\/[^\s"'<>]+$/.test(a['Link']) ? a['Link'] : '' };
          var noAr = a && NO_AR.indexOf(a['Situação']) >= 0;
          r.cuidado = !!(a && a['ID no canal']);
          if (a) r.anunciado = lidoC_(a['Preço']) / 100 || 0;
          r.tirar = !!(noAr && fora);
          if (fora) return r;
          try {
            var conta = contaDoAnuncio_(c, centavos_(item.valor, 'O valor da bike'), a, taxas), v = naTela_(conta);
            r.preco = v.preco; r.cobra = v.cobra; r.recebe = v.recebe; r.taxa = v.taxa;
            if (noAr) r.problema = situacaoPreco_(a, conta);
          } catch (e) { r.falta = e.message; }
          return r;
        })
      };
    })
  };
}

/** Título, texto, preço e fotos de um lugar, prontos para copiar. */
function kitDoCanal(id, canal) {
  exigirAcesso_();
  var c = canal_(canal), p = paraAnunciar_(id), conta = contaDoAnuncio_(c, p.valorC, anuncioDe_(id, canal)), v = naTela_(conta), f = fotosDoKit_(p.kit);
  v.titulo = titulo_(p.kit, c.titulo);
  if (c.inteiro) conferirPrecoNoTexto_(p.kit['Descrição'], p.valorC);
  v.texto = c.inteiro && conta.preco === p.valorC ? p.kit['Descrição'] : textoLimpo_(p.kit['Descrição'], p.valorC, c.simples);
  v.fotos = f.fotos; v.arte = c.cruas ? '' : f.arte; v.modo = modoFotos_(c); v.soCruas = !!c.cruas;
  return v;
}

/** Nos lugares sem API, a pessoa conta o que fez. f: { id, canal, noAr, preco, link }. */
function marcarAnuncio(f) {
  exigirAcesso_();
  var c = canal_(f && f.canal), a = anuncioDe_(f.id, c.id), link = String(f.link || '').trim();
  if (a && a['ID no canal']) throw new Error('Este anúncio é gerenciado pelo app. Use os botões do canal.');
  if (link && !/^https:\/\/[^\s"'<>]{4,300}$/.test(link)) throw new Error('O link precisa começar com https://');
  if (f.noAr) {
    var p = paraAnunciar_(f.id), conta = contaDoCanal_(c, p.valorC);
    conferirVisto_(f.preco, conta);
    gravarAnuncio_(f.id, c.id, { 'Situação': 'No ar', 'Link': link || (a ? a['Link'] : ''), 'Aviso': '' }, conta);
  } else {
    if (!a) throw new Error('Este anúncio não estava registrado.');
    gravarAnuncio_(f.id, c.id, { 'Situação': 'Fora do ar', 'Aviso': '' });
  }
  return listarAnuncios();
}

var ESPERA = 7;                        // minutos; o Apps Script corta qualquer execução em 6

/**
 * Marca "Criando" antes de publicar. Se a resposta se perder, a linha fica assim e a
 * próxima tentativa sabe que precisa procurar antes de criar outro.
 */
function reservar_(id, canal, c) {
  return gravarAnuncio_(id, canal, { 'Situação': 'Criando', 'Aviso': '' }, c, function (a) {
    if (!a) return;
    if (a['Situação'] === 'No ar' || a['Situação'] === 'Rascunho') throw new Error('Esta bike já tem anúncio neste canal.');
    if (a['Situação'] === 'Criando' && a['Mexido em'] > agora_(-ESPERA)) throw new Error('Este anúncio está sendo criado. Aguarde ' + ESPERA + ' minutos e verifique antes de tentar novamente.');
    if (a['Situação'] === 'Fora do ar' && a['ID no canal']) throw new Error('Este anúncio já existe. Use Publicar novamente.');
  });
}
/**
 * Apagado na Shopify ou encerrado no Mercado Livre: esse não volta mais. O app esquece o código, e o lugar
 * fica livre para anunciar de novo. Sem isto ele tentava tirar do ar para sempre o que já não existe.
 */
function esquecerCodigo_(id, canal) { gravarAnuncio_(id, canal, { 'Situação': 'Fora do ar', 'ID no canal': '', 'Link': '', 'Aviso': '' }); }
function sumiu_(a, canal) {
  esquecerCodigo_(a['ID_Consignação'], canal);
  throw new Error(canal === 'site' ? 'Este produto foi excluído na Shopify. Crie novamente.' : 'Este anúncio foi encerrado no Mercado Livre. Publique novamente.');
}
/** Erro com resposta clara do canal: nada foi criado. Sem resposta: não dá para saber, e fica "Criando". */
function recusa_(msg) { var e = new Error(msg); e.recusado = true; return e; }
function anotarFalha_(id, canal, e) {
  if (e.recusado) gravarAnuncio_(id, canal, { 'Situação': 'Falhou', 'Aviso': e.message.slice(0, 300) });
  else gravarAnuncio_(id, canal, { 'Aviso': 'Sem resposta do servidor. Tente novamente em ' + ESPERA + ' minutos.' });
}
function codigo_(id) { return 'CAIRO-' + String(id).replace(/[^\w-]/g, ''); }


// ------------------------------------------------------- o site, na Shopify

var SHOPIFY_VERSAO = '2026-10';

function lojaShopify_() {
  var l = prop_('SHOPIFY_LOJA').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\.myshopify\.com.*$/, '');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(l)) throw new Error('O endereço da loja precisa ser o começo de xxxx.myshopify.com.');
  return 'https://' + l + '.myshopify.com/admin/';
}
function tokenShopify_(novo) {
  var cache = CacheService.getScriptCache(), t = !novo && cache.get('token_shopify');
  if (t) return t;
  var r = UrlFetchApp.fetch(lojaShopify_() + 'oauth/access_token', { method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'client_credentials', client_id: prop_('SHOPIFY_CLIENT_ID').trim(), client_secret: prop_('SHOPIFY_CLIENT_SECRET').trim() } });
  var d = json_(r), motivo = r.getContentText();
  if (r.getResponseCode() !== 200 || !d.access_token) {
    if (r.getResponseCode() >= 500 || r.getResponseCode() === 429) throw new Error('A Shopify não respondeu (' + r.getResponseCode() + ').');
    throw recusa_(/shop_not_permitted/.test(motivo) ? 'O app da Shopify precisa ser da mesma organização da loja.'
      : /app_not_installed/.test(motivo) ? 'O aplicativo ainda não está instalado na loja. Em dev.shopify.com, abra o aplicativo, toque em Install app e escolha a loja.'
      : /application_cannot_be_found/.test(motivo) ? 'A Shopify não encontrou esse Client ID. Copie em Settings, no aplicativo em dev.shopify.com. Não é o número que aparece no endereço da página.'
      : r.getResponseCode() === 404 ? 'A Shopify não encontrou essa loja. Confira o endereço dela.'
      : 'A Shopify recusou o acesso. Confira o endereço da loja, o Client ID e o Client secret.');
  }
  cache.put('token_shopify', d.access_token, 21600);
  return d.access_token;
}
function json_(r) { try { return JSON.parse(r.getContentText()) || {}; } catch (e) { return {}; } }

/** Uma consulta. Repete só quando a Shopify diz que nem começou: token velho ou fila cheia. */
function shopify_(consulta, variaveis, tentativa) {
  var r = UrlFetchApp.fetch(lojaShopify_() + 'api/' + SHOPIFY_VERSAO + '/graphql.json', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'X-Shopify-Access-Token': tokenShopify_(tentativa === 1) }, payload: JSON.stringify({ query: consulta, variables: variaveis || {} }) });
  var c = r.getResponseCode(), d = json_(r), erros = Array.isArray(d.errors) ? d.errors : d.errors ? [{ message: String(d.errors) }] : [];
  var cheia = c === 429 || erros.some(function (e) { return e.extensions && e.extensions.code === 'THROTTLED'; });
  if ((c === 401 || cheia) && !tentativa) { if (cheia) Utilities.sleep(2000); return shopify_(consulta, variaveis, 1); }
  if (c >= 500 || (c === 200 && !d.data && !erros.length)) throw new Error('A Shopify não respondeu (' + c + ').');
  if (erros.length || c !== 200) {
    var m = erros.map(function (e) { return e.message; }).join(' ').slice(0, 200);
    throw recusa_(/access denied|scope/i.test(m) ? 'Falta uma permissão no app da Shopify: ' + m : 'A Shopify recusou: ' + (m || c));
  }
  for (var k in d.data) {
    var u = d.data[k] && d.data[k].userErrors;
    if (u && u.length) throw recusa_('A Shopify recusou: ' + u.map(function (e) { return e.message; }).join(' ').slice(0, 200));
  }
  return d.data;
}

function textoDoSite_(p) {
  return textoLimpo_(p.kit['Descrição'], p.valorC).split(/\n{2,}/).map(function (b) {
    return '<p>' + b.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>') + '</p>';
  }).join('\n');
}
function fotoDoSite_(k, i) { return k['Nome'] + ', foto ' + (i + 1); }

function enderecoNoSite_(nome, id) { return semAcento_(nome).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) + '-' + codigo_(id).toLowerCase(); }
function produtoPeloEndereco_(endereco) { return shopify_('query pelo($identifier: ProductIdentifierInput!) { productByIdentifier(identifier: $identifier) { id handle } }', { identifier: { handle: endereco } }).productByIdentifier; }

/** Rascunho no site, para alguém olhar antes. f: { id, preco, mesmoAssim }. */
function criarNoSite(f) {
  exigirEdicao_(); pedido_(f);
  var p = paraAnunciar_(f.id), c = contaDoCanal_(canal_('site'), p.valorC), k = p.kit, fotos = fotosDoLugar_(k, canal_('site'));
  conferirVisto_(f.preco, c);
  var achado = !f.mesmoAssim && !anuncioDe_(f.id, 'site') && jaNoSite_(p);
  if (achado) return { jaTem: achado };

  var lugar = shopify_('query { locations(first: 1) { nodes { id } } }').locations.nodes[0];
  if (!lugar) throw new Error('A loja não tem um local de estoque na Shopify.');
  var cod = codigo_(f.id), endereco = enderecoNoSite_(k['Nome'], f.id);
  reservar_(f.id, 'site', c);
  try {
    // pelo endereço: repetir a chamada atualiza o mesmo produto em vez de criar outro
    var d = shopify_('mutation criar($input: ProductSetInput!, $identifier: ProductSetIdentifiers) { productSet(synchronous: true, input: $input, identifier: $identifier) { ' +
                     'product { id handle status variants(first: 1) { nodes { id price } } } userErrors { field message } } }', {
      identifier: { handle: endereco },
      input: {
        title: titulo_(k, 100), handle: endereco, descriptionHtml: textoDoSite_(p), status: 'DRAFT', productType: p.item.tipo || 'Bicicleta', vendor: marcaDe_(p.item) || 'Cairo Special Bikes', tags: ['app-cairo'],
        files: fotos.map(function (u, i) { return { originalSource: u, contentType: 'IMAGE', alt: fotoDoSite_(k, i) }; }),
        productOptions: [{ name: 'Title', values: [{ name: 'Default Title' }] }],
        variants: [{ optionValues: [{ optionName: 'Title', name: 'Default Title' }], price: decimal_(c.preco), sku: cod, inventoryPolicy: 'DENY', inventoryItem: { tracked: true },
                     inventoryQuantities: [{ locationId: lugar.id, name: 'available', quantity: 1 }] }]
      }
    }).productSet.product;
    var v = d.variants.nodes[0];
    if (Math.round(Number(v.price) * 100) !== c.preco) throw recusa_('A Shopify gravou outro preço (R$ ' + v.price + '). Confira o rascunho na Shopify.');
    gravarAnuncio_(f.id, 'site', { 'Situação': 'Rascunho', 'ID no canal': d.id, 'Link': SITE + '/products/' + d.handle, 'Aviso': '' });
  } catch (e) { anotarFalha_(f.id, 'site', e); throw e; }
  return listarAnuncios();
}

/**
 * A página desta bike que alguém já fez no site: a do link que está na descrição ou, sem ele, a que tem o mesmo nome e preço.
 * A que já é de outra bike do app não serve: a loja pode ter duas iguais.
 */
function jaNoSite_(p) {
  var m = LINK_DA_LOJA.exec(p.kit['Descrição']), pg = m && paginaNoSite_(m[1]);
  var link = pg && pg.aberta && pg.venda && pg.precoC === p.valorC ? SITE + '/products/' + m[1] : linkDoSite_(p.kit['Nome'], p.item);
  return link && !lerAba_(ABA_ANUNCIOS).some(function (a) { return a['Link'] === link && a['ID_Consignação'] !== p.item.id && NO_AR.indexOf(a['Situação']) >= 0; }) ? link : '';
}

var LINK_DA_LOJA = /cairospecialbikes\.com\.br\/(?:[\w%-]+\/)*products\/([\w%-]+)/i;
/** A página como o cliente a abre. { aberta, precoC, venda }, ou null se o site não quis responder: aí não se sabe, e não é prova de que está fechada. */
function paginaNoSite_(nome) {
  try {
    var r = UrlFetchApp.fetch(SITE + '/products/' + nome + '.js?t=' + Date.now(), { muteHttpExceptions: true }), n = r.getResponseCode(), d;
    if (n === 429 || n === 403 || n === 430 || n >= 500) return null;
    d = n === 200 ? json_(r) : {};
    return { aberta: Number(d.price) > 0, precoC: Number(d.price), venda: d.available === true };       // o preço já vem em centavos
  } catch (e) { console.warn('Página do site: ' + e.message); return null; }
}
/**
 * O site vem antes do post: confere se a página da bike abre, põe o endereço dela na descrição e guarda o texto. A tela manda a
 * descrição com [[LINK]] no lugar do endereço. Enquanto a página não abre, dá erro, e o post não é agendado.
 */
function conferirNoSite(id, descricao) {
  exigirEdicao_();
  var p = paraAnunciar_(id), a = anuncioDe_(id, 'site'), link, pg = null, i, texto;
  if (!a || a['Situação'] !== 'No ar') throw new Error('Esta bike ainda não está publicada no site.');
  link = a['Link'];
  if (a['ID no canal']) {
    var la = shopify_('query publico($id: ID!) { product(id: $id) { id onlineStoreUrl } }', { id: a['ID no canal'] }).product;
    if (!la) sumiu_(a, 'site');
    if (!la.onlineStoreUrl) throw new Error('O produto não está visível na loja. Na Shopify, marque Loja virtual nos canais de venda dele e tente novamente.');
  }
  var m = LINK_DA_LOJA.exec(link);
  if (!m) throw new Error('O anúncio do site está sem o link. Abra a bike em Anúncios, toque em Site da loja e informe o link.');
  for (i = 0; i < 4; i++) {                             // recém-publicada, a página leva alguns segundos
    if (i) Utilities.sleep(3000);
    pg = paginaNoSite_(m[1]);
    if (!pg || pg.aberta) break;
  }
  if (pg && !pg.aberta) throw new Error('A página da bike ainda não abriu no site. Tente novamente em um minuto.');
  if (!pg && !a['ID no canal']) throw new Error('O site não respondeu. Tente novamente em um minuto.');
  if (pg && pg.precoC !== lidoC_(a['Preço'])) throw new Error('A página da bike no site está com ' + reais_(pg.precoC) + ', e o preço certo é ' + reais_(lidoC_(a['Preço'])) + '. Corrija o preço no site.');
  if (pg && !pg.venda) throw new Error('A bike está sem estoque no site. Altere o estoque para 1 na Shopify e tente novamente.');
  texto = conferirLegenda_(String(descricao || '').split('[[LINK]]').join(link));
  conferirPrecoNoTexto_(texto, p.valorC);
  if (texto !== p.kit['Descrição']) gravarNaAba_(ABA_KITS, function (l) { return l['ID_Consignação'] === p.item.id; }, { 'ID_Consignação': p.item.id, 'Descrição': texto });
  return { link: link, legenda: texto };
}

/** O produto que já existia no site passa a ser o anúncio dessa bike. O app não mexe nele. */
function adotarDoSite(id, link) {
  exigirAcesso_();
  var p = paraAnunciar_(id), c = contaDoCanal_(canal_('site'), p.valorC);
  if (String(link).indexOf(SITE + '/products/') !== 0 || jaNoSite_(p) !== link) throw new Error('Este link é de outra bike.');
  gravarAnuncio_(id, 'site', { 'Situação': 'No ar', 'Link': link, 'Aviso': '' }, c);
  return listarAnuncios();
}

/** As fotos e o texto de agora no produto que o app criou no site, sem mexer em preço, estoque nem situação. */
function trocarNoSite(id) {
  exigirEdicao_();
  var a = anuncioDe_(id, 'site'), p = paraAnunciar_(id);
  if (!a || !a['ID no canal']) throw new Error('O anúncio desta bike não foi criado pelo app. Atualize pela Shopify.');
  if (!noSiteAinda_(a['ID no canal'])) sumiu_(a, 'site');
  fotosNoSite_(a['ID no canal'], p);
  gravarAnuncio_(id, 'site', { 'Aviso': semFotos_(a) });
  return listarAnuncios();
}
/** O que o aplicativo da loja precisa poder fazer na Shopify. */
var SHOPIFY_PRECISA = ['write_products', 'write_files', 'write_inventory', 'read_locations', 'write_publications'];
/** Confere com um acesso novo, porque o guardado pode ser de antes de a permissão entrar. */
function exigirPermissoes_(quais) {
  CacheService.getScriptCache().remove('token_shopify');
  var tem = shopify_('query { currentAppInstallation { accessScopes { handle } } }').currentAppInstallation.accessScopes.map(function (s) { return s.handle; });
  var falta = quais.filter(function (q) { return tem.indexOf(q) < 0; });
  if (falta.length) throw recusa_('O aplicativo da Shopify está sem ' + falta.join(', ').replace(/, ([^,]*)$/, ' e $1') + '. Em dev.shopify.com, marque em Versions, toque em Release, aprove na loja e tente novamente.');
}
/** Acesso, permissões e local de estoque. Não cria nem muda nada. */
function provarSite_() {
  exigirPermissoes_(SHOPIFY_PRECISA);
  if (!shopify_('query { locations(first: 1) { nodes { id } } }').locations.nodes.length) throw new Error('A loja não tem um local de estoque na Shopify.');
}
/**
 * Entram as novas e só depois saem as antigas: se cair no meio sobra foto, e a próxima tentativa limpa o que sobrou.
 * Sem poder tirar, nem começa: cada tentativa deixaria o produto com mais fotos repetidas.
 */
function fotosNoSite_(produto, p) {
  var k = p.kit, la = shopify_('query fotos($id: ID!) { product(id: $id) { media(first: 100) { nodes { id status } } } }', { id: produto }).product;
  if (!la) throw recusa_('O produto não existe mais na Shopify.');
  var antigas = la.media.nodes.filter(function (m) { return m.status !== 'FAILED'; });       // a que falhou não aparece no site, e a Shopify não deixa mexer nela
  if (antigas.some(function (m) { return /^(PROCESSING|UPLOADED)$/.test(m.status); })) throw new Error('A Shopify ainda está processando as fotos anteriores. Tente novamente em um minuto.');
  if (antigas.length) exigirPermissoes_(['write_files']);
  shopify_('mutation novas($product: ProductUpdateInput!, $media: [CreateMediaInput!]) { productUpdate(product: $product, media: $media) { product { id } userErrors { field message } } }', {
    product: { id: produto, title: titulo_(k, 100), descriptionHtml: textoDoSite_(p) },
    media: fotosDoLugar_(k, canal_('site')).map(function (u, i) { return { originalSource: u, mediaContentType: 'IMAGE', alt: fotoDoSite_(k, i) }; })
  });
  if (!antigas.length) return;
  try {
    shopify_('mutation velhas($files: [FileUpdateInput!]!) { fileUpdate(files: $files) { files { id } userErrors { field message } } }',
             { files: antigas.map(function (m) { return { id: m.id, referencesToRemove: [produto] }; }) });
  } catch (e) { throw new Error('As fotos novas foram adicionadas, mas as antigas não foram removidas. Tente novamente em um minuto. ' + e.message); }
}

function noSiteAinda_(produto) { return shopify_('query ainda($id: ID!) { product(id: $id) { id totalInventory tracksInventory } }', { id: produto }).product; }
/** Vendida por lá. Sem o controle de estoque, a Shopify conta zero mesmo com a bike à venda. */
function zerou_(produto) { return produto.tracksInventory !== false && produto.totalInventory < 1; }
function statusNoSite_(produto, status) {
  var d = shopify_('mutation mudar($product: ProductUpdateInput!) { productUpdate(product: $product) { product { id status } userErrors { field message } } }', { product: { id: produto, status: status } });
  if (d.productUpdate.product.status !== status) throw new Error('A Shopify não atualizou o status do produto.');
}
/** Põe o produto na Loja virtual. Sem a permissão, o produto fica ativo e alguém marca o canal lá. */
function naLojaVirtual_(produto) {
  try {
    var pub = shopify_('query { publications(first: 20) { nodes { id name } } }').publications.nodes.filter(function (x) { return /online store|loja (virtual|online)/i.test(x.name); })[0];
    if (!pub) return 'Marque Loja virtual nos canais de venda do produto, na Shopify.';
    shopify_('mutation por($id: ID!, $input: [PublicationInput!]!) { publishablePublish(id: $id, input: $input) { userErrors { field message } } }', { id: produto, input: [{ publicationId: pub.id }] });
    return '';
  } catch (e) { console.warn(e.message); return 'Marque Loja virtual nos canais de venda do produto, na Shopify.'; }
}
function precoNoSite_(produto, precoC) {
  var v = shopify_('query um($id: ID!) { product(id: $id) { variants(first: 2) { nodes { id } } } }', { id: produto }).product;
  if (!v || v.variants.nodes.length !== 1) throw recusa_('O produto foi alterado na Shopify. Corrija o preço na Shopify.');
  var d = shopify_('mutation preco($productId: ID!, $variants: [ProductVariantsBulkInput!]!) { productVariantsBulkUpdate(productId: $productId, variants: $variants) { productVariants { id price } userErrors { field message } } }',
                   { productId: produto, variants: [{ id: v.variants.nodes[0].id, price: decimal_(precoC) }] }).productVariantsBulkUpdate.productVariants[0];
  if (Math.round(Number(d.price) * 100) !== precoC) throw new Error('A Shopify gravou outro preço (R$ ' + d.price + ').');
}


// ----------------------------------------------------------- Mercado Livre

var ML_API = 'https://api.mercadolibre.com';
var ML_PARADO = { paused: 'pausado', under_review: 'em revisão', inactive: 'inativo', payment_required: 'esperando um pagamento' };
var ML_TIPOS = { gold_pro: 'Premium', gold_special: 'Clássico' };

/** O endereço onde o dono da conta autoriza o app. O código de volta só vale com o mesmo `state`. */
function linkMercadoLivre() {
  exigirEdicao_();
  var estado = Utilities.getUuid(), app = prop_('ML_APP_ID').trim(), volta = prop_('ML_RETORNO').trim();
  prop_('ML_SECRET');
  CacheService.getScriptCache().put('ml_estado', estado, 1800);
  return 'https://auth.mercadolivre.com.br/authorization?response_type=code&client_id=' + encodeURIComponent(app) + '&redirect_uri=' + encodeURIComponent(volta) + '&state=' + estado;
}
/** Chamado pelo doGet quando o Mercado Livre manda a pessoa de volta com o código. */
function receberMercadoLivre_(p) {
  var msg, quem = '', cache = CacheService.getScriptCache();
  try {
    exigirAcesso_();
    if (p.error) throw new Error(/operator/.test(p.error + ' ' + p.error_description) ? ML_COLABORADOR : 'O login no Mercado Livre não foi concluído. Volte ao app e toque em Entrar no Mercado Livre.');
    if (!p.state || p.state !== cache.get('ml_estado')) throw new Error('Este link expirou ou já foi usado. Volte ao app e conecte novamente.');
    cache.remove('ml_estado');
    trocarToken_({ grant_type: 'authorization_code', code: String(p.code), redirect_uri: prop_('ML_RETORNO').trim() });
    if (typeof conferirConta === 'function') try { quem = (conferirConta('mercadolivre').filter(function (c) { return c.id === 'mercadolivre' && c.estado === 'ligada'; })[0] || {}).texto || ''; } catch (e) { console.warn(e.message); }
    quem = (/^Conectado à conta (.+)\.$/.exec(quem) || [])[1];
    msg = quem ? 'Mercado Livre conectado à conta ' + quem + '. Se for a conta da loja, feche esta página e volte ao app. Se não for, desconecte no app e entre com a conta certa.' : 'Mercado Livre conectado. Feche esta página e volte ao app.';
  } catch (e) { msg = e.message; }
  return HtmlService.createHtmlOutput('<div style="font:18px/1.5 system-ui,sans-serif;color:#171a20;max-width:420px;margin:0 auto;padding:18vh 24px"><p style="margin:0 0 8px;font-size:14px;color:#5c5e62">Cairo Special Bikes</p><p style="margin:0">' + msg.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</p></div>')
    .setTitle('Cairo Special Bikes').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
var ML_COLABORADOR = 'Este usuário é colaborador da conta. Entre com o usuário principal do Mercado Livre da loja.';
function trocarToken_(corpo) {
  var props = PropertiesService.getScriptProperties();
  corpo.client_id = prop_('ML_APP_ID').trim(); corpo.client_secret = prop_('ML_SECRET').trim();
  var r = UrlFetchApp.fetch(ML_API + '/oauth/token', { method: 'post', muteHttpExceptions: true, headers: { Accept: 'application/json' }, payload: corpo }), d = json_(r), c = r.getResponseCode();
  if (c !== 200 || !d.access_token || !d.refresh_token) {
    if (/operator/.test(d.error + ' ' + d.message)) throw recusa_(ML_COLABORADOR);
    if (d.error === 'invalid_client') throw recusa_('O Mercado Livre não reconheceu o ID ou a chave secreta do aplicativo. Confira os dois em Configurações, Contas.');
    if (d.error === 'invalid_grant' && corpo.grant_type === 'authorization_code') throw recusa_('O Mercado Livre recusou o login. Confira se o endereço de retorno cadastrado no aplicativo é igual ao do app e entre novamente.');
    if (c === 400 && d.error === 'invalid_grant') { props.deleteProperty('ML_REFRESH'); throw recusa_('O Mercado Livre foi desconectado. Conecte novamente em Configurações.'); }
    throw new Error(c >= 500 ? 'O Mercado Livre não respondeu (' + c + '). Tente novamente em alguns minutos.' : 'O Mercado Livre não autorizou o acesso (' + c + ').');
  }
  // cada token de renovação vale uma vez só: o novo é guardado antes de qualquer outra coisa
  props.setProperty('ML_REFRESH', d.refresh_token);
  props.setProperty('ML_ACESSO', JSON.stringify({ t: d.access_token, ate: Date.now() + (Number(d.expires_in) || 21600) * 1000 - 600000 }));
  return d.access_token;
}
function tokenMl_(velho) {
  var props = PropertiesService.getScriptProperties();
  function valido() { var a = null; try { a = JSON.parse(props.getProperty('ML_ACESSO')); } catch (e) { /* renova */ } return a && a.ate > Date.now() && a.t !== velho ? a.t : ''; }
  var t = valido();
  if (t) return t;
  var trava = LockService.getScriptLock();
  if (!trava.tryLock(20000)) throw new Error('Mercado Livre indisponível. Tente novamente.');
  try {
    t = valido();                       // outro celular pode ter renovado enquanto este esperava
    if (t) return t;
    var r = props.getProperty('ML_REFRESH');
    if (!r) throw recusa_('Mercado Livre não conectado. Conecte em Configurações.');
    return trocarToken_({ grant_type: 'refresh_token', refresh_token: r });
  } finally { trava.releaseLock(); }
}

/** Uma chamada. Só repete com token recusado: nada foi feito do lado de lá. */
function ml_(metodo, caminho, dados, repetida) {
  var token = tokenMl_(repetida), op = { method: metodo, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } };
  if (dados) { op.contentType = 'application/json'; op.payload = JSON.stringify(dados); }
  var r = UrlFetchApp.fetch(ML_API + caminho, op), c = r.getResponseCode(), d = json_(r);
  if (c === 401 && !repetida) return ml_(metodo, caminho, dados, token);
  if (c >= 500) throw new Error('O Mercado Livre não respondeu (' + c + ').');
  if (c >= 400) { var e = recusa_('O Mercado Livre recusou: ' + motivoMl_(d, c)); e.sumiu = c === 404; throw e; }
  return d;
}
/** O anúncio como está lá, ou null se foi encerrado ou apagado. */
function anuncioMl_(codigo) {
  try { var x = ml_('get', '/items/' + codigo); return x.status === 'closed' ? null : x; }
  catch (e) { if (e.sumiu) return null; throw e; }
}
function motivoMl_(d, c) {
  var causas = (Array.isArray(d.cause) ? d.cause : []).filter(function (x) { return x && x.type !== 'warning'; }).map(function (x) { return x.message || x.code; }).filter(Boolean);
  return String(causas.length ? causas.join(' ') : d.message || d.error || c).slice(0, 300);
}

/** Quanto o Mercado Livre cobra NESTE preço, nesta categoria e neste tipo de anúncio. */
function tarifaMl_(precoC, categoria, tipo) {
  var d = ml_('get', '/sites/MLB/listing_prices?price=' + decimal_(precoC) + '&category_id=' + categoria + '&listing_type_id=' + tipo);
  var x = (Array.isArray(d) ? d : [d]).filter(function (t) { return t && t.listing_type_id === tipo; })[0], total = x && Number(x.sale_fee_amount), s = (x && x.sale_fee_details) || {};
  if (!x || x.currency_id !== 'BRL' || !(total > 0) || !(total * 100 < precoC)) throw new Error('O Mercado Livre não informou a tarifa. Tente novamente mais tarde.');
  var cobra = Math.ceil(total * 100 - 0.001), bp = Math.round(Number(s.percentage_fee) * 100), fixo = Math.round(Number(s.fixed_fee || 0) * 100);
  // o detalhe só vale se explica o total; senão, a tarifa vira porcentagem do próprio total
  if (!(bp > 0) || !(fixo >= 0) || Math.abs(cobra_(precoC, bp, fixo) - cobra) > 2) { bp = Math.ceil(cobra * 10000 / precoC); fixo = 0; }
  if (bp > TAXA_MAX) throw new Error('A tarifa informada passa de ' + TAXA_MAX / 100 + '%. Confira no Mercado Livre.');
  return { cobra: cobra, bp: bp, fixo: fixo };
}
/** Acha o preço que fecha com a tarifa consultada no próprio preço final, e não num parecido. */
function contaMl_(valorC, categoria, tipo) {
  var t = tarifaMl_(valorC, categoria, tipo), serve = null;
  for (var i = 0; i < 6; i++) {
    var c = conta_(valorC, t.bp, t.fixo), n = tarifaMl_(c.preco, categoria, tipo);
    if (n.cobra <= c.cobra && c.preco - n.cobra >= valorC) {
      if (c.cobra - n.cobra <= 100) return c;
      if (!serve || c.preco < serve.preco) serve = c;    // fecha, mas talvez dê para cobrar menos
    }
    t = n;
  }
  if (!serve) throw new Error('A tarifa não corresponde ao preço calculado. Anuncie pelo site do Mercado Livre.');
  return serve;
}
/**
 * A mesma conta para um anúncio que já existe, com a categoria e o tipo que ele tem lá.
 * A tarifa de agora fica anotada: é ela que a tela passa a mostrar.
 */
function contaDoItemMl_(valorC, a) {
  var x = anuncioMl_(a['ID no canal']) || sumiu_(a, 'mercadolivre'), c = contaMl_(valorC, x.category_id, x.listing_type_id);
  anotarTarifa_(a, c);
  return c;
}
function anotarTarifa_(a, c) {
  if (lidoC_(a['Taxa (%)']) === c.bp && lidoC_(a['Valor fixo (R$)']) === c.fixo) return;
  gravarAnuncio_(a['ID_Consignação'], 'mercadolivre', { 'Taxa (%)': decimal_(c.bp), 'Valor fixo (R$)': decimal_(c.fixo) });
}

function categoriaMl_(nome) {
  var x = ml_('get', '/sites/MLB/domain_discovery/search?limit=1&q=' + encodeURIComponent(nome))[0];
  if (!x || !/^MLB\d+$/.test(x.category_id)) throw recusa_('O Mercado Livre não reconheceu a categoria dessa bike.');
  return { id: x.category_id, nome: String(x.category_name || '') };
}
function marcaDe_(item) {
  var bike = !!item.idBike, b = itens_(bike ? 'bicicletas' : 'componentes', { id: bike ? 'ID_Bike' : 'ID_Componente', marca: 'Marca' }).filter(function (x) { return x.id && x.id === (bike ? item.idBike : item.idComp); })[0];
  return b ? b.marca : '';
}
/** O que o app sabe preencher. O resto que a categoria exigir, a pessoa responde. */
function atributosMl_(p) {
  var marca = marcaDe_(p.item), modelo = limparLinha_(p.kit['Nome'].replace(/^(bicicleta|bike)\s+/i, '').replace(marca, ''), 60);
  return { BRAND: marca, MODEL: modelo, SELLER_SKU: codigo_(p.item.id) };
}
/** Lista fechada só em "list" e "boolean". No resto, os valores que o Mercado Livre manda são sugestões: há 48 marcas de bike lá, e a Cervélo não é uma delas. */
function pedidosMl_(lista, tem) {
  return lista.filter(function (a) { return a.tags && a.tags.required && !tem[a.id] && a.id !== 'ITEM_CONDITION'; }).map(function (a) {
    var livre = !!a.value_type && !/^(list|boolean)$/.test(a.value_type), p = { id: a.id, nome: a.name, valores: (a.values || []).slice(0, livre ? 60 : 500).map(function (v) { return v.name; }) };
    if (livre) p.livre = true;
    if (/^number/.test(a.value_type)) p.numero = true;
    if (a.value_type === 'number_unit' && a.default_unit) p.unidade = a.default_unit;
    return p;
  });
}
function camposMl_(categoria) { return ml_('get', '/categories/' + categoria + '/attributes'); }
/** O que a pessoa respondeu, do jeito que o Mercado Livre aceita. '' quando não serve. */
function respostaMl_(a, v) {
  v = limparLinha_(v, 80);
  if (a.numero) { var n = v.replace(',', '.').match(/^\D*(\d+(?:\.\d+)?)([^\d]*)$/); v = n ? n[1] + (a.unidade ? ' ' + (n[2].trim() || a.unidade) : '') : ''; }
  return !a.livre && a.valores.length && a.valores.indexOf(v) < 0 ? '' : v;
}
/** Usada, sem a caixa: a loja não tem o código de barras, e a categoria pede o motivo. */
function semCodigoDeBarras_(lista) {
  var a = lista.filter(function (x) { return x.id === 'EMPTY_GTIN_REASON'; })[0], v = a && (a.values || []).filter(function (x) { return /outro motivo/i.test(x.name); })[0];
  return v ? v.name : '';
}

/** A revisão antes de publicar: categoria, o que falta responder e a conta de cada tipo de anúncio. */
function cotarMercadoLivre(id) {
  exigirAcesso_();
  var p = paraAnunciar_(id), cat = categoriaMl_(p.kit['Nome']);
  return {
    categoria: cat.nome, pedidos: pedidosMl_(camposMl_(cat.id), atributosMl_(p)),
    tipos: Object.keys(ML_TIPOS).map(function (t) { var v = naTela_(contaMl_(p.valorC, cat.id, t)); v.tipo = t; v.nome = ML_TIPOS[t]; return v; })
  };
}

/** f: { id, tipo, preco, atributos: { ID: valor } }. Só com alguém confirmando o preço na tela. */
function publicarNoMercadoLivre(f) {
  exigirEdicao_();
  if (!ML_TIPOS[f && f.tipo]) throw new Error('Escolha Clássico ou Premium.');
  var p = paraAnunciar_(f.id), k = p.kit, cat = categoriaMl_(k['Nome']), c = contaMl_(p.valorC, cat.id, f.tipo);
  conferirVisto_(f.preco, c);
  var tem = atributosMl_(p), falta = [], lista = camposMl_(cat.id);
  pedidosMl_(lista, tem).forEach(function (a) {
    var v = respostaMl_(a, (f.atributos || {})[a.id]);
    if (!v) falta.push(a.nome + (a.numero ? ' (só o número)' : '')); else tem[a.id] = v;
  });
  tem.EMPTY_GTIN_REASON = semCodigoDeBarras_(lista);
  if (falta.length) throw new Error('O Mercado Livre pede: ' + falta.join(', ') + '.');

  var eu = ml_('get', '/users/me'), titulo = titulo_(k, canal_('mercadolivre').titulo), texto = textoLimpo_(k['Descrição'], p.valorC, true);
  var anuncio = {
    site_id: 'MLB', category_id: cat.id, price: c.preco / 100, currency_id: 'BRL', available_quantity: 1, buying_mode: 'buy_it_now', condition: 'used', listing_type_id: f.tipo,
    pictures: fotosDoLugar_(k, canal_('mercadolivre')).map(function (u) { return { source: u }; }), seller_custom_field: tem.SELLER_SKU,
    attributes: Object.keys(tem).filter(function (a) { return tem[a]; }).map(function (a) { return { id: a, value_name: tem[a] }; }),
    shipping: { mode: 'not_specified', local_pick_up: true, free_shipping: false }
  };
  anuncio[(eu.tags || []).indexOf('user_product_seller') >= 0 ? 'family_name' : 'title'] = titulo;

  var antes = reservar_(f.id, 'mercadolivre', c), item, aviso = '';
  try {
    item = procurarMl_(eu.id, tem.SELLER_SKU);          // uma tentativa anterior pode ter dado certo sem a resposta chegar
    if (item && antes && k['Mexido em'] > antes['Mexido em']) aviso = MUDOU;      // e com as fotos que valiam naquela hora
    if (!item) {
      ml_('post', '/items/validate', anuncio);
      item = ml_('post', '/items', anuncio);
    } else if (item.status === 'paused' || Math.round(Number(item.price) * 100) !== c.preco) {
      item = ml_('put', '/items/' + item.id, { price: c.preco / 100, status: 'active' });
    }
    if (!/^MLB\d+$/.test(item.id)) throw new Error('O Mercado Livre não devolveu o código do anúncio.');
  } catch (e) { anotarFalha_(f.id, 'mercadolivre', e); throw e; }

  gravarAnuncio_(f.id, 'mercadolivre', { 'Situação': 'No ar', 'ID no canal': item.id, 'Link': item.permalink || '', 'Aviso': aviso });
  var ruim = Math.round(Number(item.price) * 100) !== c.preco || item.currency_id !== 'BRL' ? 'O Mercado Livre publicou com outro preço (R$ ' + item.price + ').'
           : item.shipping && item.shipping.free_shipping ? 'O Mercado Livre ativou frete grátis, com custo para a loja.' : '';
  if (ruim) {
    try { ml_('put', '/items/' + item.id, { status: 'paused' }); ruim += ' O anúncio foi pausado.'; } catch (e) { ruim += ' ' + PAUSE_JA; }
    gravarAnuncio_(f.id, 'mercadolivre', { 'Situação': 'Falhou', 'Aviso': ruim });
    throw new Error(ruim);
  }
  try { ml_('post', '/items/' + item.id + '/description', { plain_text: texto }); }
  catch (e) { gravarAnuncio_(f.id, 'mercadolivre', { 'Aviso': 'Publicado sem descrição. Adicione pelo Mercado Livre.' }); }
  return listarAnuncios();
}
function procurarMl_(vendedor, sku) {
  var ids = {};
  ['seller_sku', 'sku'].forEach(function (q) { (ml_('get', '/users/' + vendedor + '/items/search?' + q + '=' + encodeURIComponent(sku)).results || []).forEach(function (i) { ids[i] = 1; }); });
  var vivos = Object.keys(ids).map(function (i) { return ml_('get', '/items/' + i); }).filter(function (i) { return /^(active|paused|under_review|payment_required)$/.test(i.status); });
  if (vivos.length > 1) throw recusa_('Já existem ' + vivos.length + ' anúncios desta bike no Mercado Livre. Exclua os repetidos no Mercado Livre.');
  return vivos[0] || null;
}


// ------------------------------------------- mudar preço, tirar e devolver

/** Leva para o canal o preço certo de agora. f: { id, canal, preco }. */
function acertarPreco(f) {
  exigirEdicao_();
  var canal = canal_(f && f.canal), a = anuncioDe_(f.id, canal.id), p = paraAnunciar_(f.id);
  if (!a || NO_AR.indexOf(a['Situação']) < 0) throw new Error('Este anúncio não está no ar.');
  var c = contaDoAnuncio_(canal, p.valorC, a), codigo = a['ID no canal'];
  if (codigo && canal.id === 'mercadolivre') {
    c = contaDoItemMl_(p.valorC, a);
    conferirVisto_(f.preco, c);
    var d = ml_('put', '/items/' + codigo, { price: c.preco / 100 });
    if (Math.round(Number(d.price) * 100) !== c.preco) throw new Error('O Mercado Livre recusou o novo preço. Confira no Mercado Livre.');
  } else {
    conferirVisto_(f.preco, c);
    if (codigo && !noSiteAinda_(codigo)) sumiu_(a, 'site');
    if (codigo) precoNoSite_(codigo, c.preco);
  }
  gravarAnuncio_(f.id, canal.id, { 'Aviso': comFotos_(a, '') }, c);
  return listarAnuncios();
}

// ------------------------------------------- o preço num lugar só

/** O preço de antes vira o novo, escrito do mesmo jeito: 53900, 53.900 ou 53.900,00. Parcela e o que custou não são mexidos. */
function trocarPrecoNoTexto_(t, antesC, depoisC) {
  return String(t || '').replace(/R\$\s*\d(?:[\d.,]*\d)?/gi, function (v, onde, todo) {
    var antes = todo.slice(todo.lastIndexOf('\n', onde) + 1, onde), n = v.replace(/^R\$\s*/i, ''), c = Math.round(numero_(n.replace(/(\d),(\d{3}),(\d\d)$/, '$1.$2,$3')) * 100);
    if (c !== antesC || OUTRO_VALOR.test(antes)) return v;
    var inteiro = String(Math.floor(depoisC / 100)), cent = ('0' + depoisC % 100).slice(-2);
    if (/[.,]\d{3}(?!\d)/.test(n)) inteiro = inteiro.replace(/\B(?=(\d{3})+$)/g, '.');
    return v.slice(0, v.length - n.length) + inteiro + (cent !== '00' || /[.,]\d\d$/.test(n) ? ',' + cent : '');
  });
}
/** { texto } com o preço novo, ou { motivo } quando só uma pessoa resolve. Aí o texto fica como estava. */
function textoComPreco_(t, antesC, depoisC) {
  var novo = trocarPrecoNoTexto_(t, antesC, depoisC), promo = /(?:^|\n)\s*de\s*:?\s*R\$\s*\d/i.test(novo);
  if (promo && novo !== t) return { motivo: 'A arte de promoção mostra o preço antigo. Gere a arte novamente.' };
  if (/(?:\d\s*(?:x|vezes|parcelas)|parcelas?)\s*(?:sem juros\s*|s\/ juros\s*|iguais\s*)?(?:de\s*)?R\$/i.test(novo)) return { motivo: 'A descrição informa o valor da parcela.' };
  try { conferirPrecoNoTexto_(novo, depoisC); } catch (e) { return { motivo: 'A descrição informa outro preço.' }; }
  return { texto: novo };
}
function lugaresNoAr_(id) {
  return lerAba_(ABA_ANUNCIOS).filter(function (a) { return a['ID_Consignação'] === String(id) && NO_AR.indexOf(a['Situação']) >= 0 && a['Situação'] !== 'Criando' && canalDaLinha_(a); }).map(function (a) { var c = canalDaLinha_(a); return { canal: c, a: a, sozinho: !!c.api && !!a['ID no canal'] }; });
}
function agendadosDaBike_(id) { return postsDaAba_().filter(function (p) { return p['ID_Consignação'] === String(id) && p['Situação'] === 'Agendado' && p.Tipo !== VENDIDA; }); }
function emEstoque_(id) {
  var item = itemDoPost_(id);
  if (!item) throw new Error('Esta bike não está mais na planilha.');
  if (item.status !== 'Em estoque') throw new Error('Esta bike não está mais em estoque.');
  return item;
}
/** O que vai mudar, antes de mudar: a pessoa confirma vendo o preço de cada lugar. Não altera nada. era: o preço de antes, quando a planilha já foi corrigida. */
function preverPreco(id, valor, era) {
  exigirEdicao_();
  var item = emEstoque_(id), novo = valorValido_(valor), novoC = centavos_(novo, 'O valor da bike'), antesC = Math.round((era === undefined ? item.valor : Number(era)) * 100) || 0, k = kitSeTiver_(item.id);
  if (novoC === antesC) throw new Error('A bike já está com este preço.');
  return {
    id: item.id, antes: antesC / 100, valor: novo,
    lugares: lugaresNoAr_(item.id).map(function (l) {
      var r = { canal: l.canal.id, nome: l.canal.nome, sozinho: l.sozinho };
      try { r.preco = (l.sozinho && l.canal.id === 'mercadolivre' ? contaDoItemMl_(novoC, l.a) : contaDoAnuncio_(l.canal, novoC, l.a)).preco / 100; } catch (e) { r.erro = e.message; }
      return r;
    }),
    posts: agendadosDaBike_(item.id).map(function (p) { return { id: p.ID, quando: p.Quando, rede: REDES[redeDe_(p)].nome, motivo: textoComPreco_(p.Legenda, antesC, novoC).motivo || '' }; }),
    descricao: k && k['Descrição'] ? textoComPreco_(k['Descrição'], antesC, novoC).motivo || 'troca' : ''
  };
}
/**
 * f: { id, antes, depois, vistos }. vistos: o preço que a tela mostrou para cada lugar. A planilha vai primeiro, e é ela que
 * vale; o que falhar depois não desfaz o resto e volta na lista. Tocar de novo termina o que faltou.
 */
function mudarPreco(f) {
  exigirEdicao_(); pedido_(f);
  var item = emEstoque_(f.id), novo = valorValido_(f.depois), novoC = centavos_(novo, 'O valor da bike'), antesC = Math.round(Number(f.antes) * 100) || 0, vistos = f.vistos || {}, r = { id: item.id, valor: novo, posts: 0, parados: [], descricao: '', lugares: [] }, k;
  if (item.valor !== novo) corrigirRegistro({ id: item.id, antes: { valor: f.antes }, depois: { valor: String(novo) } });
  k = kitSeTiver_(item.id);
  if (k && k['Descrição']) {
    var x = textoComPreco_(k['Descrição'], antesC, novoC);
    if (x.motivo) r.descricao = x.motivo;
    else if (x.texto !== k['Descrição']) {
      try { gravarNaAba_(ABA_KITS, function (l) { return l['ID_Consignação'] === item.id; }, { 'ID_Consignação': item.id, 'Descrição': x.texto }); } catch (e) { r.descricao = e.message; }
    }
  }
  agendadosDaBike_(item.id).forEach(function (p) {
    var y = textoComPreco_(p.Legenda, antesC, novoC), motivo = y.motivo;
    if (!motivo && y.texto === p.Legenda && p.Valor === String(novo)) { r.posts++; return; }
    if (!motivo) try {
      if (p['Contêiner']) conferirSeSaiu_(p);                 // e o contêiner guarda a legenda velha
      mudarPost_(p.ID, { 'Legenda': y.texto, 'Valor': String(novo), 'Contêiner': '' }, ['Agendado']); r.posts++;
    } catch (e) { motivo = e.message; }
    // com o preço antigo ele não sai: a publicação confere com a planilha e para
    if (motivo) r.parados.push({ id: p.ID, quando: p.Quando, rede: REDES[redeDe_(p)].nome, motivo: motivo });
  });
  lugaresNoAr_(item.id).forEach(function (l) {
    var y = { canal: l.canal.id, nome: l.canal.nome, sozinho: l.sozinho, preco: vistos[l.canal.id] || 0, erro: '' };
    if (l.sozinho) try { acertarPreco({ id: item.id, canal: l.canal.id, preco: vistos[l.canal.id] }); } catch (e) { y.erro = e.message; }
    r.lugares.push(y);
  });
  r.anuncios = listarAnuncios();
  return r;
}

/** O endereço da bike no site da loja, para mandar a um cliente. { link }, ou { outro } quando ela está lá com outro preço. */
function linkNoSite(id) {
  exigirAcesso_();
  var item = emEstoque_(id), valorC = Math.round(item.valor * 100) || 0, a = anuncioDe_(item.id, 'site');
  if (a && a['Situação'] === 'No ar' && LINK_DA_LOJA.test(a['Link'])) return lidoC_(a['Preço']) === valorC ? { link: a['Link'], outro: 0 } : { link: '', outro: lidoC_(a['Preço']) / 100 || 0 };
  var nome = palavrasDoNome_(item.item), xs = produtosDoSite_().filter(function (p) { return p.aVenda && /^[\w%-]+$/.test(p.endereco) && mesmoNome_(nome, p.palavras); });
  var certos = xs.filter(function (p) { return p.precos.indexOf(valorC) >= 0; });
  // link de outra bike é pior que nenhum: só vale se for uma só
  if (certos.length) return { link: certos.length === 1 ? SITE + '/products/' + certos[0].endereco : '', outro: 0 };
  return { link: '', outro: xs.length === 1 && xs[0].precos.length === 1 ? xs[0].precos[0] / 100 : 0 };
}

/** Tira de um canal com API. Pausa em vez de encerrar: se a venda cair, dá para voltar. false: já não existia mais por lá. */
function pausar_(a, canal) {
  if (canal === 'mercadolivre') {
    var x = anuncioMl_(a['ID no canal']);
    if (x && x.status !== 'paused') {
      x = ml_('put', '/items/' + a['ID no canal'], { status: 'paused' });
      if (x.status !== 'paused' && x.status !== 'closed') throw new Error('O Mercado Livre não pausou o anúncio.');
    }
    return !!x;
  }
  if (!noSiteAinda_(a['ID no canal'])) return false;
  statusNoSite_(a['ID no canal'], 'DRAFT');
  return true;
}
function canalDaLinha_(l) { return CANAIS.filter(function (c) { return c.nome === l['Canal'] || c.id === l['Canal']; })[0]; }

function tirarDoAr(id, canal) {
  exigirEdicao_();
  tirar_(id, canal);
  return listarAnuncios();
}
var NAO_SAIU = 'Não foi possível tirar do ar: ';
/** Devolve o que ainda depende de alguém. Um canal fora do ar não impede os outros. */
function tirar_(id, so) {
  var sobrou = [];
  lerAba_(ABA_ANUNCIOS).forEach(function (a) {
    var c = canalDaLinha_(a);
    if (!c || a['ID_Consignação'] !== String(id) || NO_AR.indexOf(a['Situação']) < 0 || (so && c.id !== so)) return;
    if (!a['ID no canal'] && !adotado_(a)) { sobrou.push(c.nome); return; }
    try {
      if (!a['ID no canal']) a['ID no canal'] = acharAdotado_(a);
      if (pausar_(a, c.id)) gravarAnuncio_(id, c.id, { 'Situação': 'Fora do ar', 'Aviso': comFotos_(a, '') }); else esquecerCodigo_(id, c.id);
    }
    catch (e) {
      sobrou.push(c.nome);
      var aviso = comFotos_(a, NAO_SAIU + e.message.slice(0, 200));
      if (aviso !== a['Aviso']) gravarAnuncio_(id, c.id, { 'Aviso': aviso });        // o horário da linha diz desde quando: é ele que decide o e-mail
    }
  });
  return sobrou;
}

/** Produto que já estava no site e a pessoa disse que é dessa bike: só o endereço está anotado. */
function adotado_(a) {
  var c = canalDaLinha_(a);
  return !!c && c.id === 'site' && !a['ID no canal'] && a['Link'].indexOf(SITE + '/products/') === 0 && !!PropertiesService.getScriptProperties().getProperty('SHOPIFY_CLIENT_SECRET');
}
/** O código fica anotado, para dar para pôr de volta se a venda cair. */
function acharAdotado_(a) {
  var p = produtoPeloEndereco_(decodeURIComponent(a['Link'].slice((SITE + '/products/').length).split(/[?#\/]/)[0]));
  if (!p) throw new Error('produto não encontrado na Shopify.');
  gravarAnuncio_(a['ID_Consignação'], 'site', { 'ID no canal': p.id });
  return p.id;
}

/** Rascunho para o ar, ou de volta depois de tirado. O preço é acertado antes de aparecer, e no site as fotos também. */
/**
 * Anota "No ar" ANTES de ativar. Se a resposta se perder, o app cuida do anúncio como se ele estivesse no ar: tira
 * quando a bike sair e confere na próxima rodada. Do outro jeito, um anúncio ativo ficaria como "Fora do ar", e
 * ninguém o tiraria. Só uma recusa clara devolve a linha ao que era.
 */
function ativar_(a, canal, c, fazer) {
  var id = a['ID_Consignação'];
  gravarAnuncio_(id, canal.id, { 'Situação': 'No ar' }, c);
  try { fazer(); }
  catch (e) {
    var era = {};
    if (e.recusado) ['Situação', 'Preço', 'Taxa (%)', 'Valor fixo (R$)', 'Valor base', 'Aviso'].forEach(function (x) { era[x] = a[x]; });
    else {
      era['Aviso'] = comFotos_(a, 'PREÇO: sem resposta do servidor. A publicação será verificada em alguns minutos.');
      PropertiesService.getScriptProperties().deleteProperty('CANAIS_VISTO');
    }
    gravarAnuncio_(id, canal.id, era);
    throw e;
  }
}
function porNoAr(f) {
  exigirEdicao_();
  var canal = canal_(f && f.canal), a = anuncioDe_(f.id, canal.id), p = paraAnunciar_(f.id), aviso = '';
  if (!a || !a['ID no canal']) throw new Error('Este anúncio ainda não foi criado.');
  var c = canal.id === 'mercadolivre' ? contaDoItemMl_(p.valorC, a) : contaDoAnuncio_(canal, p.valorC, a);
  conferirVisto_(f.preco, c);
  if (canal.id === 'mercadolivre') {
    ativar_(a, canal, c, function () {
      var d = ml_('put', '/items/' + a['ID no canal'], { price: c.preco / 100, status: 'active' });
      if (Math.round(Number(d.price) * 100) !== c.preco) { ml_('put', '/items/' + a['ID no canal'], { status: 'paused' }); throw recusa_('O Mercado Livre não aceitou o preço. O anúncio continua pausado.'); }
    });
    aviso = comFotos_(a, '');
  } else {
    var la = noSiteAinda_(a['ID no canal']);
    if (!la) sumiu_(a, 'site');
    // vendida por lá e a venda não foi adiante: no ar com estoque zero, ninguém compra
    if (a['Situação'] === 'Fora do ar' && zerou_(la)) throw new Error('Esta bike está sem estoque na Shopify porque foi vendida pelo site. Se a venda foi cancelada, altere o estoque para 1 na Shopify e tente novamente.');
    if (fotosVelhas_(a)) fotosNoSite_(a['ID no canal'], p);
    precoNoSite_(a['ID no canal'], c.preco);
    aviso = naLojaVirtual_(a['ID no canal']);
    ativar_(a, canal, c, function () { statusNoSite_(a['ID no canal'], 'ACTIVE'); });
  }
  gravarAnuncio_(f.id, canal.id, { 'Situação': 'No ar', 'Aviso': aviso }, c);
  return listarAnuncios();
}


// ------------------------------------- vendeu: os anúncios feitos fora do app
//
// O app procura, mostra e só tira o que a pessoa marcar. Pelo nome dá para achar, mas não dá para ter
// certeza: a loja pode ter duas bikes iguais. E tirar é pausar ou voltar a rascunho, nunca apagar.

var FORA_POR_LUGAR = 6, FORA_GUARDA = 40;
var FALA_DE_BIKE = /\b(bicicletas?|bikes?)\b/, FALA_DE_PECA = /\b(quadros?|framesets?|rodas?|selim|guidao|canote|grupo|garfo|suspensao|pedivela|cassete|capacetes?|sapatilhas?|pedal|pedais|pneus?|relogio|medidor|caramanhola)\b/;

/** O título é desse item? O nome da planilha cabe nele (ou ele no nome), ou tem a marca e o modelo do cadastro. "System Six" e "SystemSix" valem igual. */
function falaDe_(item, titulo) {
  var t = palavrasDoNome_(titulo), junto = t.join(''), nome = palavrasDoNome_(item.item), cad = palavrasDoNome_(item.marca + ' ' + item.modelo);
  function cabe(ps) { return ps.length >= 2 && ps.every(function (p) { return t.indexOf(p) >= 0 || (p.length > 2 && junto.indexOf(p) >= 0); }); }
  return cabe(nome) || mesmoNome_(nome, t) || (!!item.modelo && cabe(cad));
}
/** Todos os itens, com a marca e o modelo do cadastro. */
function itensComCadastro_() {
  if (typeof palavrasDoNome_ !== 'function') throw new Error('Arquivo Fichas.gs ausente no projeto do Google.');
  var aba = aba_('consignacoes'), cols = colunas_(aba), cad = {};
  itens_('bicicletas', { id: 'ID_Bike', marca: 'Marca', modelo: 'Modelo' }).forEach(function (b) { if (b.id) cad[b.id] = b; });
  return dados_(aba).map(function (l) { var r = registro_(l, cols), b = cad[r.idBike] || {}; r.marca = b.marca || ''; r.modelo = b.modelo || ''; return r; }).filter(function (r) { return r.id; });
}
function acharItem_(itens, id) {
  var i = itens.filter(function (r) { return r.id === String(id); })[0];
  if (!i) throw new Error('Esta bike não está mais na planilha.');
  return i;
}

/** O que está à venda na loja virtual, pela lista que qualquer visitante vê. Só dá para tirar com a Shopify ligada. */
function anunciosDoSite_(ligada) {
  return produtosDoSite_().filter(function (p) { return p.aVenda && p.endereco; }).map(function (p) {
    return { canal: 'site', codigo: ligada && p.id ? 'gid://shopify/Product/' + p.id : '', titulo: p.titulo, precos: p.precos, link: SITE + '/products/' + p.endereco, foto: p.fotos[0] || '' };
  });
}
/** A lista pública demora a mudar: com a Shopify ligada, vale o que ela diz agora. */
function soAtivos_(xs) {
  var ids = xs.map(function (x) { return x.codigo; }).filter(Boolean), vivos = {};
  if (!ids.length) return xs;
  shopify_('query quais($ids: [ID!]!) { nodes(ids: $ids) { id ... on Product { status } } }', { ids: ids }).nodes.forEach(function (n) { if (n && n.status === 'ACTIVE') vivos[n.id] = true; });
  return xs.filter(function (x) { return !x.codigo || vivos[x.codigo]; });
}
/** Os anúncios ativos da conta, menos os que o app já cuida. */
function anunciosDoMl_(cuidados) {
  var eu = ml_('get', '/users/me').id, ids = [], fim = Date.now() + 90000, p, r, xs = [];
  for (p = 0; p < 1000; p += 50) {
    r = ml_('get', '/users/' + eu + '/items/search?status=active&limit=50&offset=' + p).results || [];
    r.forEach(function (i) { if (!cuidados[i] && ids.indexOf(i) < 0) ids.push(i); });
    if (r.length < 50) break;
  }
  for (p = 0; p < ids.length; p += 20) {
    if (Date.now() > fim) throw new Error('Muitos anúncios. Nem todos foram verificados.');
    xs = xs.concat(itensMl_(ids.slice(p, p + 20)));
  }
  return xs.filter(function (x) { return !x.status || x.status === 'active'; }).map(function (x) {
    return { canal: 'mercadolivre', codigo: String(x.id), titulo: String(x.title), precos: [Math.round(Number(x.price) * 100) || 0], link: String(x.permalink || ''), foto: String(x.secure_thumbnail || x.thumbnail || '').replace(/^http:/, 'https:') };
  });
}
/** Vários de uma vez. Se o Mercado Livre recusar o pedido em lote, vai um por um. */
function itensMl_(ids) {
  var l = null;
  try { l = ml_('get', '/items?ids=' + ids.join(',') + '&attributes=id,title,price,permalink,secure_thumbnail,thumbnail,status'); } catch (e) { if (!e.recusado) throw e; }
  if (!Array.isArray(l)) l = ids.map(anuncioMl_);
  return l.map(function (x) { return x && x.body ? x.body : x; }).filter(function (x) { return x && x.id && x.title; });
}

/**
 * Bike fechada: onde ela ainda parece estar à venda. antes: o preço que estava na planilha até a venda.
 * certo: já vem marcado na tela. Só quando nenhuma outra bike do estoque cabe no título, ele não fala de peça e o preço bate.
 * No Mercado Livre o preço leva a taxa dentro, então basta ser parecido.
 */
function procurarFora(id, antes) {
  exigirAcesso_();
  var itens = itensComCadastro_(), item = acharItem_(itens, id), props = PropertiesService.getScriptProperties(), cuidados = {}, saida = { id: item.id, item: item.item, achados: [], viu: [], falhou: [] };
  if (item.status === 'Em estoque') throw new Error('Esta bike está em estoque.');
  lerAba_(ABA_ANUNCIOS).forEach(function (a) { if (a['ID no canal']) cuidados[a['ID no canal']] = true; if (a['Link'] && NO_AR.indexOf(a['Situação']) >= 0) cuidados[a['Link']] = true; });
  var valores = [antes, item.valor].filter(function (v) { return typeof v === 'number' && v > 0; }).map(function (v) { return Math.round(v * 100); }), bike = item.tipo === 'Bicicleta';
  function ver(canal, buscar) {
    var xs;
    try { xs = buscar().filter(function (x) { return !cuidados[x.codigo] && !cuidados[x.link] && falaDe_(item, x.titulo); }); if (canal === 'site') xs = soAtivos_(xs); saida.viu.push(canal); }
    catch (e) { console.warn(canal_(canal).nome + ': ' + e.message); saida.falhou.push({ nome: canal_(canal).nome, motivo: e.message.slice(0, 200) }); return; }
    xs.forEach(function (x) {
      var t = semAcento_(x.titulo).toLowerCase(), outra = itens.filter(function (r) { return r.status === 'Em estoque' && falaDe_(r, x.titulo); })[0];
      var estranho = bike ? FALA_DE_PECA.test(t) && !FALA_DE_BIKE.test(t) : FALA_DE_BIKE.test(t);
      var bate = valores.some(function (v) { return canal === 'site' ? x.precos.indexOf(v) >= 0 : x.precos[0] >= v * .9 && x.precos[0] <= v * 1.5; });
      x.bate = bate; x.pode = !!x.codigo; x.outra = outra ? outra.item + ', #' + outra.id : ''; x.certo = x.pode && !outra && !estranho && bate;
    });
    xs.sort(function (a, b) { return b.certo - a.certo || b.bate - a.bate; });
    xs.slice(0, FORA_POR_LUGAR).forEach(function (x) {
      saida.achados.push({ canal: x.canal, nome: canal_(x.canal).nome, codigo: x.codigo, titulo: limparLinha_(x.titulo, 120), preco: x.precos[0] / 100, link: enderecoBom_(x.link) ? x.link : '', foto: enderecoBom_(x.foto) ? x.foto : '', pode: x.pode, certo: x.certo, outra: x.outra });
    });
  }
  ver('site', function () { return anunciosDoSite_(!!props.getProperty('SHOPIFY_CLIENT_SECRET')); });
  if (props.getProperty('ML_REFRESH')) ver('mercadolivre', function () { return anunciosDoMl_(cuidados); });
  return saida;
}

/** Os que a pessoa marcou. lista: [{ canal, codigo }]. O nome é conferido de novo aqui, no anúncio como está agora. */
function tirarDeFora(id, lista) {
  exigirEdicao_();
  if (!Array.isArray(lista) || !lista.length || lista.length > 2 * FORA_POR_LUGAR) throw new Error('Selecione os anúncios desta bike.');
  var item = acharItem_(itensComCadastro_(), id), saida = { tirados: [], falhou: [] };
  if (item.status === 'Em estoque') throw new Error('Esta bike voltou ao estoque. O anúncio continua no ar.');
  lista.forEach(function (x) {
    var canal = x && x.canal, codigo = x && typeof x.codigo === 'string' ? x.codigo : '', la, titulo = '';
    if (!(canal === 'site' ? /^gid:\/\/shopify\/Product\/\d+$/ : canal === 'mercadolivre' ? /^MLB\d+$/ : /^$.^/).test(codigo)) throw new Error('Um dos anúncios não foi reconhecido. Busque novamente.');
    try {
      la = canal === 'site' ? shopify_('query um($id: ID!) { product(id: $id) { id title status } }', { id: codigo }).product : anuncioMl_(codigo);
      if (!la) return;                                                       // já não existe mais: é o que se queria
      titulo = String(la.title);
      if (!falaDe_(item, titulo)) throw new Error('o título foi alterado e não corresponde a esta bike.');
      pausar_({ 'ID no canal': codigo }, canal);
      saida.tirados.push({ canal: canal, codigo: codigo, titulo: limparLinha_(titulo, 70) });
    } catch (e) { saida.falhou.push({ nome: canal_(canal).nome, titulo: limparLinha_(titulo, 70), motivo: e.message.slice(0, 200) }); }
  });
  lembrarFora_(item.id, saida.tirados);
  return saida;
}

/** O que saiu do ar assim fica lembrado: se a venda cair, a ficha oferece pôr de volta. Só os mais recentes. */
function foraLembrados_() { try { var xs = JSON.parse(PropertiesService.getScriptProperties().getProperty('TIRADOS_FORA')); return Array.isArray(xs) ? xs : []; } catch (e) { return []; } }
function foraDaBike_(id) { return foraLembrados_().filter(function (x) { return x.id === String(id); }); }
function lembrarFora_(id, novos, saem) {
  var trava = travar_();
  try {
    var xs = foraLembrados_().filter(function (x) { return !(saem || novos).some(function (n) { return n.codigo === x.codigo; }); });
    novos.forEach(function (n) { xs.push({ id: String(id), canal: n.canal, codigo: n.codigo, titulo: n.titulo }); });
    PropertiesService.getScriptProperties().setProperty('TIRADOS_FORA', JSON.stringify(xs.slice(-FORA_GUARDA)));
  } finally { soltar_(trava); }
}
/** A venda caiu: os que saíram com ela voltam como estavam, com o preço de antes. */
function devolverDeFora(id) {
  exigirEdicao_();
  var item = itemDoPost_(id), saida = { voltaram: [], falhou: [] }, prontos = [];
  if (!item || item.status !== 'Em estoque') throw new Error('Só é possível publicar novamente com a bike em estoque.');
  foraDaBike_(id).forEach(function (x) {
    try {
      if (x.canal === 'site') {
        var la = noSiteAinda_(x.codigo);
        if (!la) { prontos.push(x); throw new Error('produto excluído na Shopify.'); }
        if (zerou_(la)) throw new Error('sem estoque na Shopify. Altere para 1 e tente novamente.');
        statusNoSite_(x.codigo, 'ACTIVE');
      } else {
        if (!anuncioMl_(x.codigo)) { prontos.push(x); throw new Error('anúncio encerrado no Mercado Livre.'); }
        if (ml_('put', '/items/' + x.codigo, { status: 'active' }).status !== 'active') throw new Error('o Mercado Livre não reativou o anúncio.');
      }
      prontos.push(x); saida.voltaram.push({ nome: canal_(x.canal).nome, titulo: x.titulo });
    } catch (e) { saida.falhou.push({ nome: canal_(x.canal).nome, titulo: x.titulo, motivo: e.message.slice(0, 200) }); }
  });
  if (prontos.length) lembrarFora_(id, [], prontos);
  return saida;
}


// ------------------------------------------------- o que roda sem ninguém

var PAUSE_JA = 'Falha ao pausar. Pause manualmente agora.';
var SEM_LINHA = 'PREÇO: esta bike não está na planilha, ou está sem situação. O anúncio continua no ar. Corrija a planilha ou tire do ar.';
/**
 * A criação ficou sem resposta e ninguém tentou de novo. No Mercado Livre o anúncio pode ter nascido no ar: o app
 * procura pelo código da bike e passa a cuidar dele. Na Shopify ele nasce rascunho, achado pelo endereço.
 */
function acharCriado_(a, item) {
  var id = a['ID_Consignação'], c = canalDaLinha_(a), aberta = !saiuDoEstoque_(item), x = null;
  if (!c || !c.api) return;
  if (c.id === 'mercadolivre') x = procurarMl_(ml_('get', '/users/me').id, codigo_(id));
  var k = lerAba_(ABA_KITS).filter(function (l) { return l['ID_Consignação'] === id; })[0], mudou = k && k['Mexido em'] > a['Mexido em'];      // saiu com as fotos que valiam naquela hora
  if (c.id === 'site' && k) x = produtoPeloEndereco_(enderecoNoSite_(k['Nome'], id));
  gravarAnuncio_(id, c.id, x ? { 'Situação': c.id === 'site' ? 'Rascunho' : 'No ar', 'ID no canal': x.id, 'Link': c.id === 'site' ? SITE + '/products/' + x.handle : x.permalink || '', 'Aviso': mudou ? MUDOU : '' }
                            : aberta ? { 'Situação': 'Falhou', 'Aviso': 'Sem resposta do servidor. O anúncio não foi criado. Tente novamente.' } : { 'Situação': 'Fora do ar', 'Aviso': '' }, null, function (agora) {
    if (!agora || agora['Situação'] !== 'Criando' || agora['Mexido em'] !== a['Mexido em']) throw new Error('outra tentativa em andamento.');
  });
}

/** Chamado pelo acionador do Instagram, a cada 5 minutos. */
function cuidarAnuncios_() {
  try { apagarVencidas_(); } catch (e) { console.warn('Fila de fotos: ' + e.message); }
  var kits = lerAba_(ABA_KITS);
  if (!kits.length && !lerAba_(ABA_ANUNCIOS).length) return;
  var props = PropertiesService.getScriptProperties(), itens = {}, aba = aba_('consignacoes'), cols = colunas_(aba), feitas = {}, fim = Date.now() + 90000;
  dados_(aba).forEach(function (l) { var r = registro_(l, cols); itens[r.id] = r; });
  lerAba_(ABA_ANUNCIOS).forEach(function (a) {
    try {
      if (a['Situação'] === 'Criando' && !a['ID no canal'] && a['Mexido em'] <= agora_(-ESPERA)) acharCriado_(a, itens[a['ID_Consignação']]);
      else if (a['Situação'] === 'Falhou' && a['ID no canal'] && a['Aviso'].indexOf(PAUSE_JA) >= 0) {
        pausar_(a, canalDaLinha_(a).id);
        gravarAnuncio_(a['ID_Consignação'], canalDaLinha_(a).id, { 'Aviso': a['Aviso'].replace(PAUSE_JA, 'O anúncio foi pausado.') });
      }
    } catch (e) { console.warn(a['Canal'] + ': ' + e.message); }
  });
  // bike fechada: sai do ar já, para ninguém comprar o que não existe mais
  var abertos = lerAba_(ABA_ANUNCIOS).filter(function (a) { return NO_AR.indexOf(a['Situação']) >= 0 && (a['ID no canal'] || adotado_(a)); }).filter(function (a) {
    var id = a['ID_Consignação'], i = itens[id];
    if (i && i.status === 'Em estoque') {
      if (semFotos_(a) === SEM_LINHA) { a['Aviso'] = comFotos_(a, ''); gravarAnuncio_(id, canalDaLinha_(a).id, { 'Aviso': a['Aviso'] }); }
      return !!a['ID no canal'];
    }
    // só sai do ar por venda ou retirada escrita na planilha. Linha apagada ou coluna renomeada derrubaria a loja inteira
    if (!saiuDoEstoque_(i)) {
      if (semFotos_(a) !== SEM_LINHA && Date.now() < fim) gravarAnuncio_(id, canalDaLinha_(a).id, { 'Aviso': comFotos_(a, SEM_LINHA) });
      return false;
    }
    if (!feitas[id] && Date.now() < fim) { feitas[id] = true; tirar_(id); }
    return false;
  });
  // e o contrário, uma vez por hora: vendeu lá e ninguém fechou aqui
  if (Date.now() - (Number(props.getProperty('CANAIS_VISTO')) || 0) < 3600000) return;
  props.setProperty('CANAIS_VISTO', String(Date.now()));
  abertos.forEach(function (a) {
    if (Date.now() > fim) return;
    var c = canalDaLinha_(a), id = a['ID_Consignação'], no = lidoC_(a['Preço']), aviso = '';
    try {
      if (c.id === 'mercadolivre') {
        var x, agora;
        try { x = ml_('get', '/items/' + a['ID no canal']); } catch (e) { if (!e.sumiu) throw e; x = { status: 'closed' }; }
        agora = Math.round(Number(x.price) * 100);
        if (Number(x.sold_quantity) > 0) aviso = 'VENDEU no Mercado Livre. Feche a bike no app e remova dos outros canais.';
        else if (x.status === 'closed') aviso = 'PREÇO: anúncio encerrado no Mercado Livre. Toque em Tirar do ar para publicar novamente.';
        else if (ML_PARADO[x.status]) aviso = 'PREÇO: anúncio ' + ML_PARADO[x.status] + ' no Mercado Livre. Reative no Mercado Livre ou tire do ar.';
        else if (agora !== no) aviso = 'PREÇO: no Mercado Livre está ' + reais_(agora) + ', diferente do que o app publicou.';
        else {
          var tarifa = tarifaMl_(agora, x.category_id, x.listing_type_id), recebe = agora - tarifa.cobra;
          anotarTarifa_(a, tarifa);
          if (recebe < Math.round(itens[id].valor * 100)) aviso = 'PREÇO: a tarifa do Mercado Livre subiu, e a loja receberia ' + reais_(recebe) + '. Atualize o preço.';
        }
      } else {
        var s = shopify_('query um($id: ID!) { product(id: $id) { status totalInventory tracksInventory variants(first: 1) { nodes { price } } media(first: 30) { nodes { status } } } }', { id: a['ID no canal'] }).product;
        if (!s && a['Situação'] === 'Rascunho') { esquecerCodigo_(id, 'site'); return; }        // nunca foi ao ar: é só criar de novo
        if (!s) aviso = 'PREÇO: produto excluído na Shopify. Toque em Tirar do ar para criar novamente.';
        else if (s.status !== 'ACTIVE' && a['Situação'] === 'No ar') aviso = zerou_(s) ? 'VENDEU no site. Feche a bike no app e remova dos outros canais.' : 'PREÇO: produto inativo na Shopify. Ative na Shopify ou tire do ar.';
        else if (s.status === 'ACTIVE') {
          var la = Math.round(Number(s.variants.nodes[0].price) * 100);
          if (a['Situação'] === 'Rascunho') gravarAnuncio_(id, 'site', { 'Situação': 'No ar' });
          if (zerou_(s)) aviso = 'VENDEU no site. Feche a bike no app e remova dos outros canais.';
          else if (la !== no) aviso = 'PREÇO: no site está ' + reais_(la) + ', diferente do que o app publicou.';
          else if (s.media && s.media.nodes.some(function (m) { return m.status === 'FAILED'; })) aviso = 'PREÇO: a Shopify não carregou todas as fotos deste anúncio. Exclua as que falharam e adicione novamente na Shopify.';
        }
      }
      if (aviso !== semFotos_(a) && (aviso || /^(VENDEU|PREÇO)/.test(a['Aviso']))) gravarAnuncio_(id, c.id, { 'Aviso': comFotos_(a, aviso) });
    } catch (e) { console.warn(c.nome + ': ' + e.message); }
  });
  // fotos de bike que saiu há mais de um mês não servem para mais nada
  var velha = agora_(-43200).slice(0, 10);
  kits.filter(function (k) { var i = itens[k['ID_Consignação']]; return Number(k['Fotos']) > 0 && i && i.status !== 'Em estoque' && i.saida && i.saida < velha; }).slice(0, 3).forEach(function (k) {
    var id = k['ID_Consignação'], ficha = typeof fotosDaBike_ === 'function' ? fotosDaBike_(id).fotos : null;
    if (ficha && !fotosDoAnuncioNaFicha_(id, ficha, fotosDoKit_(k).fotos, [], [])) return;        // a ficha ainda aponta para elas: fica para a próxima rodada
    vigiarPastas_([[k['Pasta'], Number(k['Fotos']) + 1]]);
    gravarNaAba_(ABA_KITS, function (l) { return l['ID_Consignação'] === id; }, { 'Fotos': 0, 'Arte': 'não' });
    apagarFotos_(k['Pasta'], 1, Number(k['Fotos']) + 1);
  });
}


// ------------------------------------------------------------- conferência

/** Rodar pelo editor depois de colar as chaves. Não publica nem muda nada. */
function testarCanais() {
  exigirEdicao_();
  function diz(nome, f) { try { Logger.log('ok   ' + nome + ': ' + f()); return true; } catch (e) { Logger.log('ERRO ' + nome + ': ' + e.message); return false; } }
  var bom = diz('conta', function () { var c = conta_(5390000, 1500, 0); if (c.preco !== 6350000 || c.recebe !== 5397500) throw new Error('a conta de exemplo não bateu'); return 'R$ 53.900 com 15% sai por R$ 63.500 e a loja recebe R$ 53.975'; });
  CANAIS.forEach(function (c) { if (c.taxa) bom = diz('taxa de ' + c.nome, function () { var t = lerTaxas_()[c.id]; if (t.erro || t.bp === null) throw new Error(t.erro || 'não cadastrada'); return porcento_(t.bp); }) && bom; });
  bom = diz('Shopify', function () { provarSite_(); return 'acesso, permissões e estoque'; }) && bom;
  bom = diz('Mercado Livre', function () { var t = tarifaMl_(1000000, categoriaMl_('Bicicleta Speed').id, 'gold_pro'); return 'tarifa Premium de ' + porcento_(t.bp) + ' em R$ 10.000'; }) && bom;
  Logger.log(bom ? 'Tudo certo.' : 'Falta resolver o que está como ERRO.');
  return bom;
}
