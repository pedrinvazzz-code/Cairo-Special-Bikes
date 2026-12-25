// O relógio dos testes: as contas de data do Google com fusos de verdade, e três lugares diferentes de
// propósito. Se alguma parte do app usar o fuso errado, o dia ou a hora sai trocado e o teste acusa.
const LOJA = 'America/Sao_Paulo', PLANILHA = 'America/Los_Angeles', PROJETO = 'Asia/Tokyo';
process.env.TZ = PROJETO;                // no Apps Script, new Date(ano, mês, dia) vale no fuso do projeto

const formatos = {};
function partes(d, fuso) {
  formatos[fuso] = formatos[fuso] || new Intl.DateTimeFormat('en-US', { timeZone: fuso, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p = {};
  formatos[fuso].formatToParts(d).forEach(x => { p[x.type] = x.value; });
  return { yyyy: p.year, MM: p.month, dd: p.day, HH: p.hour, mm: p.minute, ss: p.second };
}
function formatDate(d, fuso, formato) {
  if (!fuso) throw new Error('formatDate sem fuso');
  const p = partes(d, fuso);
  return formato.replace(/'([^']*)'|yyyy|MM|dd|HH|mm|ss/g, (t, livre) => livre === undefined ? p[t] : livre);
}
/** Meia-noite daquele dia, naquele fuso. */
function parseDate(texto, fuso, formato) {
  if (formato !== 'yyyy-MM-dd' || !/^\d{4}-\d\d-\d\d$/.test(texto)) throw new Error('Unparseable date: ' + texto);
  const [a, m, d] = texto.split('-').map(Number), alvo = Date.UTC(a, m - 1, d);
  let t = alvo;
  for (let i = 0; i < 2; i++) { const p = partes(new Date(t), fuso); t += alvo - Date.UTC(p.yyyy, p.MM - 1, p.dd, p.HH, p.mm, p.ss); }
  return new Date(t);
}
/** Uma data como a planilha devolve: meia-noite no fuso dela. Mês de 0 a 11, como em new Date. */
const dia = (a, m, d) => parseDate(new Date(Date.UTC(a, m, d)).toISOString().slice(0, 10), PLANILHA, 'yyyy-MM-dd');
/** O que uma célula de data mostra para quem abre a planilha. */
const naCelula = v => formatDate(v, PLANILHA, 'yyyy-MM-dd HH:mm');

module.exports = { LOJA, PLANILHA, PROJETO, formatDate, parseDate, dia, naCelula };
