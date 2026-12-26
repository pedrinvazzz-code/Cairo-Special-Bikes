/**
 * Cairo Special Bikes — ligar as contas da loja sem abrir o projeto do Google.
 *
 * Em Configurações → Contas, a pessoa cola a chave de cada serviço. O servidor faz
 * uma chamada de verdade com ela e só guarda se funcionar. As chaves continuam nas
 * Propriedades do script, onde os outros arquivos já leem.
 *
 * O QUE NÃO PODE ACONTECER, e onde cada coisa é barrada:
 *
 *   chave voltar para a tela   estadoContas diz só se existe. Nenhuma função devolve o
 *                              valor do que está marcado como segredo
 *   quem só vê mexer           só quem pode editar a planilha liga ou desliga (exigirEdicao_)
 *   chave errada derrubar      a chave nova é provada em memória (PROVA_, em Agente.gs). Se
 *   o que funcionava           falhar, a que estava guardada continua valendo
 *   dois publicadores          se um já rodou nos últimos minutos, não cria outro
 *
 * Dá para fazer tudo pelo editor também: prepararTudo cria as abas, liga o
 * publicador e escreve no registro o que ainda falta.
 */

var VERSAO_CONTAS = '5.2';            // a mesma em todos os arquivos do app (ver partesVelhas_, em Formulario.gs)

/** campos: [propriedade, nome na tela, formato, o que dizer se não bater, segredo]. */
var CONTAS = [
  { id: 'fotos', nome: 'Pasta das fotos', site: ['Abrir o Supabase', 'https://supabase.com/dashboard'], serve: 'Guarda as fotos dos posts e dos anúncios.', certo: 'As fotos dos posts são guardadas aqui.',
    campos: [['SUPABASE_URL', 'Endereço do projeto', /^https:\/\/[a-z0-9-]+\.supabase\.co$/, 'O endereço é como https://abcdefgh.supabase.co'],
             ['SUPABASE_ANON_KEY', 'Chave anon', /^[\w.-]{20,}$/, 'A chave anon não parece inteira.', true],
             ['AGENTE_EMAIL', 'E-mail do usuário do app', /^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Confira o e-mail.'],
             ['AGENTE_SENHA', 'Senha desse usuário', /^.{6,}$/, 'A senha tem pelo menos 6 letras.', true]],
    passos: ['São as mesmas chaves do assistente. Se ele já responde, falta só o passo 2.', 'No Supabase, abra SQL Editor, cole o arquivo posts.sql e toque em Run. Uma vez só.'] },
  { id: 'ia', nome: 'Inteligência artificial', site: ['Abrir a Anthropic', 'https://platform.claude.com/'], serve: 'Lê a descrição e as fotos, escolhe a capa e escreve curiosidades.', certo: 'Lê a descrição e as fotos da bike.',
    campos: [['ANTHROPIC_API_KEY', 'Chave da Anthropic', /^sk-ant-[\w-]{20,}$/, 'A chave da Anthropic começa com sk-ant-', true]],
    passos: ['Entre em platform.claude.com e abra API keys.', 'Crie uma chave para o app e copie na hora: ela só aparece uma vez.', 'É paga por uso. Defina lá um limite de gasto por mês.'] },
  { id: 'instagram', nome: 'Instagram', site: ['Abrir a Meta', 'https://developers.facebook.com/apps/'], serve: 'Publica os posts na hora marcada.', certo: 'Os posts saem sozinhos na hora marcada.',
    campos: [['INSTAGRAM_TOKEN', 'Token de acesso', /^[\w.-]{40,}$/, 'O token não parece inteiro. Copie de novo.', true]],
    passos: ['O Instagram da loja precisa ser conta profissional. No login novo da Meta, também precisa estar no portfólio empresarial da loja.', 'Em developers.facebook.com, abra o aplicativo da loja, entre em Instagram e gere o token da conta, com permissão de publicar.',
             'Cole aqui. O token de 60 dias o app renova sozinho. Se a Meta perguntar a validade, escolha a que não vence.'] },
  { id: 'facebook', nome: 'Facebook', site: ['Abrir a Meta', 'https://developers.facebook.com/apps/'], serve: 'Publica os mesmos posts na Página da loja.', certo: 'Os posts saem também na Página.',
    campos: [['FACEBOOK_PAGINA', 'Número da Página', /^\d{5,25}$/, 'O número da Página tem só algarismos.'], ['FACEBOOK_TOKEN', 'Token da Página', /^[\w.-]{40,}$/, 'O token não parece inteiro. Copie de novo.', true]],
    passos: ['Use o mesmo aplicativo da Meta, no modo Ativo. Em modo de desenvolvimento, os posts só aparecem para a equipe do aplicativo.', 'Gere o token da Página com as permissões pages_manage_posts e pages_read_engagement.', 'O número fica na Página, em Sobre, Transparência da Página.'] },
  { id: 'site', nome: 'Site da loja', site: ['Abrir a Shopify', 'https://dev.shopify.com/'], serve: 'Cria a bike na Shopify, como rascunho.', certo: 'O app cria o produto como rascunho.',
    campos: [['SHOPIFY_LOJA', 'Endereço da loja', /^[a-z0-9][a-z0-9-]*$/, 'É o começo do endereço xxxx.myshopify.com'], ['SHOPIFY_CLIENT_ID', 'Client ID', /^[\w-]{16,}$/, 'O Client ID não parece inteiro.'],
             ['SHOPIFY_CLIENT_SECRET', 'Client secret', /^[\w-]{16,}$/, 'O Client secret não parece inteiro.', true]],
    passos: ['Quem cria o aplicativo precisa ser da organização da loja, com a função App developer. Acesso de colaborador não basta.', 'Em dev.shopify.com, crie o aplicativo. Em Versions, marque write_products, write_files, write_inventory, read_locations e write_publications e toque em Release.',
             'Em Install app, instale na loja. Em Settings, copie o Client ID e o Client secret.'] },
  { id: 'mercadolivre', nome: 'Mercado Livre', site: ['Abrir o Mercado Livre', 'https://developers.mercadolivre.com.br/'], serve: 'Consulta a tarifa, publica e pausa anúncios.', certo: 'O app consulta a tarifa, publica e pausa.',
    campos: [['ML_APP_ID', 'ID do aplicativo', /^\d{6,25}$/, 'O ID do aplicativo tem só algarismos.'], ['ML_SECRET', 'Chave secreta', /^\w{16,}$/, 'A chave secreta não parece inteira.', true],
             ['ML_RETORNO', 'Endereço de retorno', /^https:\/\/script\.google\.com\/.+\/exec$/, 'É o endereço deste app, terminado em /exec']],
    passos: ['Entre em developers.mercadolivre.com.br com a conta principal da loja e crie um aplicativo. É um por conta, e ele não muda de dono.', 'Em URL de redirecionamento, cole o endereço de retorno abaixo, igual. Nas permissões, marque leitura e escrita para publicações.',
             'Copie o ID e a chave secreta para cá e guarde. Depois, entre com a conta da loja.'] }
];

function contaPorId_(id) {
  var c = CONTAS.filter(function (x) { return x.id === id; })[0];
  if (!c) throw new Error('Conta desconhecida.');
  return c;
}
/** Regravar o fuso que a planilha já tem não muda nada, e o Google recusa para quem só pode ver. */
function exigirEdicao_() {
  exigirAcesso_();
  try { var ss = SpreadsheetApp.getActive(); ss.setSpreadsheetTimeZone(ss.getSpreadsheetTimeZone()); }
  catch (e) { throw new Error('Só quem pode editar a planilha liga ou desliga contas.'); }
}
function lerJson_(nome) { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(nome)) || {}; } catch (e) { return {}; } }
/** Cada conta tem a sua anotação: duas conferidas ao mesmo tempo não apagam uma à outra. */
function anotarConta_(id, mudancas) {
  var t = lerJson_('CONTA_' + id);
  for (var k in mudancas) t[k] = mudancas[k];
  PropertiesService.getScriptProperties().setProperty('CONTA_' + id, JSON.stringify(t));
}
/** O endereço deste app, para cadastrar no Mercado Livre. O de teste, terminado em /dev, não serve. */
function enderecoDoApp_() {
  try { var u = ScriptApp.getService().getUrl() || ''; return /\/exec$/.test(u) ? u : ''; } catch (e) { return ''; }
}


// ----------------------------------------------------------- o que a tela mostra

/** Rápido e sem rede: o que está guardado e o resultado da última conferência. */
function estadoContas() {
  exigirAcesso_();
  var props = PropertiesService.getScriptProperties();
  return [estadoRelogio_()].concat(CONTAS.map(function (c) {
    var u = lerJson_('CONTA_' + c.id), falta = c.campos.filter(function (f) { return !props.getProperty(f[0]); }), entrou = c.id !== 'mercadolivre' || !!props.getProperty('ML_REFRESH');
    var estado = falta.length ? 'falta' : !entrou ? 'entrar' : u.erro ? 'erro' : 'ligada';
    return {
      id: c.id, nome: c.nome, estado: estado, passos: c.passos, site: c.site, quem: u.quem || '', quando: u.quando || '', conferida: u.conferida || '',
      texto: estado === 'erro' ? u.erro : estado === 'ligada' ? (u.dito || c.certo) : estado === 'entrar' ? 'Falta entrar com a conta da loja.' : falta.length < c.campos.length ? 'Falta: ' + falta.map(function (f) { return f[1].toLowerCase(); }).join(', ') + '.' : c.serve,
      campos: c.campos.map(function (f) {
        var v = props.getProperty(f[0]) || '';
        return { chave: f[0], nome: f[1], segredo: !!f[4], tem: !!v, valor: f[4] ? '' : v || (f[0] === 'ML_RETORNO' ? enderecoDoApp_() : '') };
      })
    };
  }));
}
var CONTA_RELOGIO = 'relogio';
function relogioRodou_(minutos) { return Date.now() - (Number(PropertiesService.getScriptProperties().getProperty('POSTS_RELOGIO')) || 0) < minutos * 60000; }
function estadoRelogio_() {
  var criado = Number(PropertiesService.getScriptProperties().getProperty('RELOGIO_CRIADO')) || 0, anda = relogioRodou_(30), indo = !anda && Date.now() - criado < 15 * 60000;
  return { id: CONTA_RELOGIO, nome: 'Publicador', estado: anda ? 'ligada' : indo ? 'indo' : 'falta', passos: [], campos: [], quem: '', quando: '', conferida: '',
           texto: anda ? 'Confere a agenda a cada 5 minutos.' : indo ? 'Ligado agora. A primeira rodada leva até 5 minutos.' : 'Parado. Sem ele, nenhum post sai na hora marcada.' };
}


// -------------------------------------------------------------- provar uma conta

/** Uma chamada de verdade, que não publica nem gasta nada. Devolve a frase que vai para a tela. */
function provarConta_(id) {
  if (id === 'fotos') { provarPasta_(); return ''; }
  if (id === 'instagram') { provarInstagram_(); return 'Ligado na conta @' + contaIg_().nome + '.'; }
  if (id === 'facebook') return 'Ligado na Página ' + provarFacebook_() + '.';
  if (id === 'site') {
    if (!shopify_('query { locations(first: 1) { nodes { id } } }').locations.nodes.length) throw new Error('A loja não tem um local de estoque na Shopify.');
    return '';
  }
  if (id === 'mercadolivre') return 'Ligado na conta ' + ml_('get', '/users/me').nickname + '.';
  if (id === 'ia') {
    var c = UrlFetchApp.fetch('https://api.anthropic.com/v1/models/' + MODELOS.anthropic, { muteHttpExceptions: true, headers: { 'x-api-key': prop_('ANTHROPIC_API_KEY'), 'anthropic-version': '2026-10-21' } }).getResponseCode();
    if (c === 401) throw new Error('A Anthropic não reconheceu essa chave.');
    if (c === 403 || c === 404) throw new Error('A chave existe, mas não pode usar o modelo ' + MODELOS.anthropic + '.');
    if (c !== 200) throw new Error('A Anthropic não respondeu agora (' + c + '). Tente de novo.');
    return '';
  }
  throw new Error('Conta desconhecida.');
}
/** O que ficou guardado do acesso anterior não pode responder no lugar do novo. */
function esquecerAcesso_(id) {
  CacheService.getScriptCache().removeAll({ fotos: ['token_agente'], instagram: ['conta_ig'], site: ['token_shopify'] }[id] || []);
}
/** "Login do agente respondeu 400: {...}" vira algo que dá para resolver. */
function motivoConta_(e) {
  var t = String((e && e.message) || e);
  if (/Login do agente/.test(t)) return /respondeu 4/.test(t) ? 'O Supabase não aceitou o e-mail, a senha ou a chave anon.' : 'O Supabase não respondeu. Tente de novo.';
  if (/Address unavailable|DNS|Endereço indisponível/i.test(t)) return 'Esse endereço não respondeu. Confira se está certo.';
  return t.slice(0, 220);
}

/** Tem todas as chaves e, no Mercado Livre, alguém já entrou. */
function completa_(c) {
  var props = PropertiesService.getScriptProperties();
  return c.campos.every(function (f) { return !!props.getProperty(f[0]); }) && (c.id !== 'mercadolivre' || !!props.getProperty('ML_REFRESH'));
}
/** Confere uma conta já guardada. Devolve o estado de todas. */
function conferirConta(id) {
  exigirAcesso_();
  if (id !== CONTA_RELOGIO && completa_(contaPorId_(id))) {
    esquecerAcesso_(id);
    try { anotarConta_(id, { dito: provarConta_(id), erro: '', conferida: agora_() }); } catch (e) { anotarConta_(id, { erro: motivoConta_(e), conferida: agora_() }); }
  }
  return estadoContas();
}
/** Uma vez por dia, na carona do publicador: conta que caiu aparece no app antes de um post falhar. */
function vigiarContas_() {
  var props = PropertiesService.getScriptProperties();
  if (Date.now() - (Number(props.getProperty('CONTAS_VISTO')) || 0) < 86400000) return;
  props.setProperty('CONTAS_VISTO', String(Date.now()));
  CONTAS.forEach(function (c) { conferirConta(c.id); });
}
/** Os nomes das que estão com problema, para o aviso da tela inicial. */
function contasRuins_() { return CONTAS.filter(function (c) { return completa_(c) && lerJson_('CONTA_' + c.id).erro; }).map(function (c) { return c.nome; }); }

/** f: { id, valores: { PROPRIEDADE: texto } }. Campo vazio mantém o que estava. Só guarda o que funcionou. */
function salvarConta(f) {
  exigirEdicao_();
  var c = contaPorId_(f && f.id), props = PropertiesService.getScriptProperties(), novos = {}, dito = '';
  c.campos.forEach(function (x) {
    var v = String((f.valores || {})[x[0]] || '').trim();
    if (x[0] !== 'AGENTE_SENHA') v = v.replace(/^["']+|["']+$/g, '');
    if (x[0] === 'SUPABASE_URL') v = v.replace(/\/+$/, '');
    if (x[0] === 'SHOPIFY_LOJA') v = v.toLowerCase().replace(/^https?:\/\//, '').replace(/\.myshopify\.com.*$/, '');
    if (!v) { if (!props.getProperty(x[0])) throw new Error('Falta preencher: ' + x[1] + '.'); return; }
    if (v.length > 2000 || !x[2].test(v)) throw new Error(x[3]);
    if (v !== props.getProperty(x[0])) novos[x[0]] = v;
  });
  var mudou = Object.keys(novos).length > 0;
  if (c.id !== 'mercadolivre' || (!mudou && completa_(c))) {   // chave nova do Mercado Livre quem prova é a pessoa, entrando com a conta
    esquecerAcesso_(c.id); PROVA_ = novos;
    try { dito = provarConta_(c.id); }
    catch (e) { esquecerAcesso_(c.id); throw new Error(motivoConta_(e)); }
    finally { PROVA_ = null; }
  }
  for (var k in novos) props.setProperty(k, novos[k]);
  if (mudou && c.id === 'mercadolivre') { props.deleteProperty('ML_REFRESH'); props.deleteProperty('ML_ACESSO'); }
  if (novos.INSTAGRAM_TOKEN) props.deleteProperty('INSTAGRAM_RENOVADO');
  anotarConta_(c.id, { dito: dito, erro: '', conferida: agora_(), quem: Session.getActiveUser().getEmail() || '', quando: agora_() });
  return estadoContas();
}

/** Apaga as chaves de uma conta. As do Supabase também servem ao assistente: essas não saem por aqui. */
function desligarConta(id) {
  exigirEdicao_();
  var c = contaPorId_(id), props = PropertiesService.getScriptProperties();
  if (id === 'fotos') throw new Error('Essas chaves também são as do assistente. Para trocar, cole as novas por cima.');
  c.campos.forEach(function (f) { props.deleteProperty(f[0]); });
  ({ mercadolivre: ['ML_REFRESH', 'ML_ACESSO'], instagram: ['INSTAGRAM_RENOVADO'] }[id] || []).forEach(function (k) { props.deleteProperty(k); });
  esquecerAcesso_(id);
  anotarConta_(id, { dito: '', erro: '', conferida: '', quem: Session.getActiveUser().getEmail() || '', quando: agora_() });
  return estadoContas();
}


// --------------------------------------------------------------- o publicador

/** O acionador que publica na hora marcada. Fica na conta Google de quem ligou. */
function ligarPublicador() {
  exigirEdicao_();
  var trava = travar_();
  try {
    if (estadoRelogio_().estado === 'falta') {
      ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'publicarPosts') ScriptApp.deleteTrigger(t); });
      ScriptApp.newTrigger('publicarPosts').timeBased().everyMinutes(5).create();
      PropertiesService.getScriptProperties().setProperty('RELOGIO_CRIADO', String(Date.now()));
    }
  } finally { soltar_(trava); }
  return estadoContas();
}


// ------------------------------------------------------------------ pelo editor

/** Rodar uma vez depois de colar os arquivos: autoriza o app, cria as abas, liga o publicador e diz o que falta. Não publica nada. */
function prepararTudo() {
  exigirEdicao_();
  abaPosts_(true);
  if (typeof abaCanais_ === 'function') [ABA_TAXAS, ABA_KITS, ABA_ANUNCIOS].forEach(function (n) { abaCanais_(n, true); });
  if (typeof fotosDaLoja_ === 'function') {
    abaCanais_(ABA_FOTOS, true); abaCanais_(ABA_COMPRADORES, true);
    try { var achou = buscarFotosNoSite(); Logger.log('OK    fotos do site: %s novas, %s para conferir', achou.achadas, achou.conferir); } catch (e) { Logger.log('AVISO fotos do site: %s', e.message); }
    if (MailApp.getRemainingDailyQuota() < 1) Logger.log('AVISO o Google não deixa mandar mais e-mails hoje');
  }
  Logger.log('OK    abas da planilha');
  ligarPublicador();
  CONTAS.forEach(function (c) { conferirConta(c.id); });
  var bom = true, velhas = typeof partesVelhas_ === 'function' ? partesVelhas_() : ['Formulário.gs'], tela = typeof paginaDoApp_ === 'function' && paginaDoApp_([]);
  if (tela && tela.getContent().indexOf("VERSAO_TELA = '" + VERSAO + "'") < 0) velhas.push('Formulário_visual');
  velhas.forEach(function (n) { bom = false; Logger.log('FALTA colar de novo o arquivo %s: ele ficou numa versão antiga', n); });
  estadoContas().forEach(function (c) {
    var ok = c.estado === 'ligada' || c.estado === 'indo'; if (!ok) bom = false;
    Logger.log('%s %s: %s', ok ? 'OK   ' : c.estado === 'erro' ? 'ERRO ' : 'FALTA', c.nome, c.texto);
  });
  if (typeof lerTaxas_ === 'function') {
    var ts = lerTaxas_(); CANAIS.forEach(function (c) { if (c.taxa && (ts[c.id].erro || ts[c.id].bp === null)) { bom = false; Logger.log('FALTA taxa do %s: cadastre em Configurações, Lugares', c.nome); } });
  }
  Logger.log(bom ? 'Tudo pronto.' : velhas.length ? 'Cole primeiro os arquivos que ficaram para trás e rode de novo.' : 'O que está em FALTA se resolve no app, em Configurações, Contas.');
  return bom;
}
