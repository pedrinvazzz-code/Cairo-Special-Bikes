"""
O pipeline inteiro contra uma planilha e um banco de mentira (roda com
`python test_pipeline.py`): extrai, transforma, carrega e confere, com a
planilha mexida, a internet caindo e o Google recusando uma aba.

A regra que todos os casos defendem: ou o banco fica igual à planilha, ou a
execução termina em erro. Nunca verde com dado faltando.
"""
import contextlib
import copy
import io
import json
import os
import re
import sys
import urllib.parse
from datetime import date, timedelta

os.environ.update(SUPABASE_URL='http://falso', SUPABASE_KEY='falsa', SHEET_ID='x')

import gspread
import requests

import extract
import load
import transform
import verificar

HOJE = date.fromisoformat(transform.hoje())
CONS = ['ID_Consignação', 'ID_Bike', 'ID_Componente', 'ID_Cliente', 'Tipo', 'Item / Produto', 'Proprietário',
        'Valor (R$)', 'Loja', 'Status', 'Data Entrada', 'Data Saída', 'Observações']


def planilha():
    return {
        'Consignações': [list(CONS),
            ['101', '11', '', '1', 'Bicicleta', 'Tarmac', 'Beatriz', 'R$ 24.900,00', 'Física', 'Vendido', '01/07/2026', '10/09/2026', ''],
            ['102', '12', '', '2', 'Bicicleta', 'Madone', 'Caio', 'R$ 31.500,00', '', 'Em estoque', '05/07/2026', '', 'risco no quadro'],
            ['103', '', '21', '2', 'Componente', 'Rodas Roval', 'Caio', 'R$ 5.000,00', '', 'Em estoque', '05/08/2026', '', '']],
        'Proprietários': [['ID_Cliente', 'Nome', 'Contato', 'Cidade'], ['1', 'Beatriz', '34999990001', 'Uberlândia'], ['2', 'Caio', '', '']],
        'Bicicletas': [['ID_Bike', 'Nome/Descrição', 'Status', 'Marca', 'Modelo', 'Ano', 'Categoria', 'Tamanho', 'Material'],
            ['11', 'Tarmac', 'Vendido', 'Specialized', 'SL7', '2022', 'Speed', '54', 'Carbono'], ['12', 'Madone', 'Em estoque', 'Trek', 'SLR', '2021', 'Speed', '56', 'Carbono']],
        'Componentes': [['ID_Componente', 'Nome/Descrição', 'Status', 'Marca', 'Categoria'], ['21', 'Rodas Roval', 'Em estoque', 'Roval', 'Rodas']],
        'Resumo Mensal': [['', '', '', '', '', '', ''], ['Mês', 'Bikes', 'Comps', 'Total', 'Valor bikes', 'Valor comps', 'Vendas'],
            ['2026-09', '3', '1', '4', 'R$ 24.900,00', 'R$ 0,00', 'R$ 24.900,00']],
    }


class Aba:
    def __init__(self, mundo, nome):
        self.mundo, self.nome = mundo, nome

    def get_all_values(self):
        n = self.mundo.google.get(self.nome, 0)
        if n:
            self.mundo.google[self.nome] = n - 1
            raise requests.exceptions.ConnectionError('o Google não respondeu')
        return copy.deepcopy(self.mundo.abas[self.nome])


class Mundo:
    """A planilha, o banco e as falhas pedidas pelo caso."""

    def __init__(self, abas=None, banco=None):
        self.abas = abas or planilha()
        self.banco = banco if banco is not None else {}
        self.google = {}          # aba -> quantas leituras falham antes de dar certo
        self.rede = []            # respostas ruins para os próximos pedidos ao banco
        self.pedidos = 0
        self.sem_prazo = 0

    # gspread
    def open_by_key(self, _):
        return self

    def worksheet(self, nome):
        if nome not in self.abas:
            raise gspread.exceptions.WorksheetNotFound(nome)
        return Aba(self, nome)

    # requests
    def pedir(self, metodo, url, json=None, headers=None, timeout=None):
        self.pedidos += 1
        if not timeout:
            self.sem_prazo += 1
        if self.rede:
            ruim = self.rede.pop(0)
            if ruim == 'queda':
                raise requests.exceptions.ConnectionError('caiu')
            if ruim != 200:
                return self.resposta(ruim, {'message': 'fora do ar'})
        u = urllib.parse.urlparse(url)
        tabela = u.path.rsplit('/', 1)[1]
        q = dict(urllib.parse.parse_qsl(u.query))
        linhas = self.banco.setdefault(tabela, {})
        chave = load.CHAVES.get(tabela, 'mes')
        if metodo == 'post':
            for r in json:
                if tabela == 'proprietarios' and not r.get('nome'):
                    return self.resposta(400, {'code': '23502', 'message': 'null value in column "nome"',
                                               'details': f"Failing row contains ({', '.join(map(str, r.values()))})."})
                for fk, de in (('id_cliente', 'proprietarios'), ('id_bike', 'bicicletas'), ('id_componente', 'componentes')):
                    if tabela == 'consignacoes' and r.get(fk) and r[fk] not in self.banco.get(de, {}):
                        return self.resposta(409, {'code': '23503', 'message': f'fk {fk}', 'details': ''})
            for r in json:
                linhas.setdefault(r[chave], {}).update(r)
            return self.resposta(201, [])
        if metodo == 'delete':
            ids = {int(i) for i in re.search(r'\((.*)\)', q[chave])[1].split(',')}
            if tabela != 'consignacoes' and any(r.get(chave) in ids for r in self.banco.get('consignacoes', {}).values()):
                return self.resposta(409, {'code': '23503', 'message': f'fk {chave}', 'details': ''})
            for i in ids:
                linhas.pop(i, None)
            return self.resposta(204, [])
        achadas = [linhas[k] for k in sorted(linhas)]
        if tabela == 'consignacoes' and q.get('status') == 'eq.Vendido':
            achadas = [r for r in achadas if r['status'] == 'Vendido' and (r['valor'] is None or r['data_saida'] is None)]
        if 'total_vendas_real' in q:
            achadas = [r for r in achadas if r['total_vendas_real'] is not None and r['total_vendas_real'] < 1000]
        de = int(q.get('offset', 0))
        return self.resposta(200, achadas[de:de + min(1000, int(q.get('limit', 1000)))])

    @staticmethod
    def resposta(codigo, corpo):
        r = requests.Response()
        r.status_code = codigo
        r._content = json.dumps(corpo).encode()
        return r


def rodar(m):
    """Roda o pipeline inteiro. Devolve (erro ou '', o que foi impresso)."""
    extract.get_client = lambda *_: m
    for metodo in ('get', 'post', 'delete'):
        setattr(load.requests, metodo, lambda url, _m=metodo, **k: m.pedir(_m, url, **k))
    extract.time.sleep = load.time.sleep = lambda s: None
    saida = io.StringIO()
    with contextlib.redirect_stdout(saida):
        try:
            limpos = transform.transform(extract.extract())
            load.load(limpos)
            verificar.verificar(limpos)
            erro = ''
        except Exception as e:
            erro = f'{type(e).__name__}: {e}'
    return erro, saida.getvalue()


CASOS = []
def caso(f):
    CASOS.append(f)
    return f


def cheio():
    m = Mundo()
    erro, _ = rodar(m)
    assert not erro, erro
    return m


def igual(a, b):
    assert a == b, f'esperado {b!r}, veio {a!r}'


@caso
def banco_igual_a_planilha():
    m = cheio()
    igual(sorted(m.banco['consignacoes']), [101, 102, 103])
    igual(m.banco['consignacoes'][101]['valor'], 24900.0)
    igual(m.banco['consignacoes'][102]['data_entrada'], '2026-07-05')


@caso
def todo_pedido_ao_banco_tem_prazo():
    igual(cheio().sem_prazo, 0)


@caso
def google_falha_uma_vez_e_volta():
    m = Mundo(); m.google = {'Componentes': 1}
    igual(rodar(m)[0], '')
    igual(sorted(m.banco['consignacoes']), [101, 102, 103])


def _aba_que_nao_abre(nome):
    m = cheio(); antes = copy.deepcopy(m.banco); m.google = {nome: 99}
    erro, _ = rodar(m)
    assert nome in erro, 'terminou sem dizer que a aba não abriu: ' + (erro or 'verde')
    igual(m.banco, antes)


@caso
def componentes_nao_abre_e_nada_e_apagado(): _aba_que_nao_abre('Componentes')
@caso
def bicicletas_nao_abre_e_nada_e_apagado(): _aba_que_nao_abre('Bicicletas')
@caso
def consignacoes_nao_abre_e_nada_muda(): _aba_que_nao_abre('Consignações')
@caso
def proprietarios_nao_abre_e_nada_muda(): _aba_que_nao_abre('Proprietários')


@caso
def aba_renomeada():
    m = cheio(); antes = copy.deepcopy(m.banco); m.abas['Componentes 2026'] = m.abas.pop('Componentes')
    erro, _ = rodar(m)
    assert 'Componentes' in erro, erro or 'verde'
    igual(m.banco, antes)


@caso
def resumo_mensal_nao_abre_e_o_resto_carrega():
    m = Mundo(); m.google = {'Resumo Mensal': 99}
    erro, _ = rodar(m)
    igual(sorted(m.banco['consignacoes']), [101, 102, 103])
    assert erro, 'terminou verde sem o Resumo Mensal'


def _coluna(aba, coluna):
    m = cheio(); antes = copy.deepcopy(m.banco); cab = m.abas[aba][0]; cab[cab.index(coluna)] = 'Outro nome'
    erro, _ = rodar(m)
    assert coluna in erro, f'{coluna} renomeada: ' + (erro or 'verde')
    igual(m.banco, antes)


@caso
def coluna_status_renomeada_nao_limpa_o_banco(): _coluna('Consignações', 'Status')
@caso
def coluna_valor_sumida_nao_limpa_o_banco(): _coluna('Consignações', 'Valor (R$)')
@caso
def coluna_data_renomeada_nao_limpa_o_banco(): _coluna('Consignações', 'Data Saída')
@caso
def coluna_nome_renomeada_nao_limpa_o_banco(): _coluna('Proprietários', 'Nome')


@caso
def coluna_de_detalhe_renomeada_so_avisa():
    m = cheio(); cab = m.abas['Bicicletas'][0]; cab[cab.index('Material')] = 'Mat.'
    erro, dito = rodar(m)
    igual(erro, ''); assert 'Material' in dito, dito
    igual(m.banco['bicicletas'][11]['material'], 'Carbono')      # o que já estava no banco fica


@caso
def linha_da_bike_apagada_nao_leva_a_venda_junto():
    m = cheio(); m.abas['Bicicletas'].pop(1)
    erro, dito = rodar(m)
    igual(m.banco['consignacoes'][101]['valor'], 24900.0)
    assert erro and '101' in dito.split('  ✗ ')[-1], dito


@caso
def linha_do_dono_apagada_nao_trava_a_consignacao():
    m = cheio(); m.abas['Proprietários'].pop(1); m.abas['Consignações'][1][7] = 'R$ 25.000,00'
    erro, dito = rodar(m)
    igual(m.banco['consignacoes'][101]['valor'], 25000.0); assert 1 not in m.banco['proprietarios'], dito
    assert erro and '101' in dito.split('  ✗ ')[-1], dito


@caso
def dono_sem_nome_nao_leva_a_consignacao_junto():
    m = Mundo(); m.abas['Proprietários'][1][1] = ''
    erro, dito = rodar(m)
    igual(m.banco['consignacoes'][101]['valor'], 24900.0); igual(m.banco['consignacoes'][101]['id_cliente'], None)
    assert erro, dito


@caso
def numero_repetido_termina_em_erro():
    m = Mundo(); m.abas['Consignações'].append(['102', '11', '', '1', 'Bicicleta', 'Tarmac', 'Beatriz', 'R$ 20.000,00', 'Física', 'Vendido', '01/10/2026', '10/11/2026', ''])
    erro, dito = rodar(m)
    assert erro and '102' in dito.split('  ✗ ')[-1], dito


@caso
def linha_sem_numero_termina_em_erro():
    m = Mundo(); m.abas['Consignações'].append(['', '11', '', '1', 'Bicicleta', 'Tarmac', 'Beatriz', 'R$ 20.000,00', 'Física', 'Vendido', '01/10/2026', '10/11/2026', ''])
    erro, dito = rodar(m)
    assert erro and 'sem número' in dito.split('  ✗ ')[-1], dito


@caso
def linha_em_branco_no_fim_nao_e_problema():
    m = Mundo(); m.abas['Consignações'].append([''] * 13)
    igual(rodar(m)[0], '')


@caso
def vendida_escrita_a_mao_conta_como_venda():
    for escrito in ('Vendida', ' vendida', 'VENDIDO '):
        m = Mundo(); m.abas['Consignações'][1][9] = escrito
        igual(rodar(m)[0], ''); igual(m.banco['consignacoes'][101]['status'], 'Vendido')


@caso
def situacao_desconhecida_avisa_qual():
    m = Mundo(); m.abas['Consignações'][2][9] = 'Reservada'
    erro, dito = rodar(m)
    igual(erro, ''); assert re.search(r'::warning::.*102', dito), dito


@caso
def venda_sem_data_nao_vai_para_o_futuro():
    m = Mundo(); linha = m.abas['Consignações'][1]
    linha[10], linha[11] = (HOJE - timedelta(days=2)).strftime('%d/%m/%Y'), ''
    rodar(m)
    igual(m.banco['consignacoes'][101]['data_saida'], HOJE.isoformat())


@caso
def numero_com_ponto_de_milhar():
    m = Mundo(); m.abas['Consignações'][2][0] = '1.102'
    igual(rodar(m)[0], ''); igual(sorted(m.banco['consignacoes']), [101, 103, 1102])


@caso
def banco_fora_do_ar_por_um_instante():
    for ruim in (503, 429, 'queda'):
        m = Mundo(); m.rede = [200, ruim]
        igual(rodar(m)[0], ''); igual(sorted(m.banco['consignacoes']), [101, 102, 103])


@caso
def ano_digitado_errado_nao_vai_para_a_vitrine():
    m = Mundo(); m.abas['Bicicletas'][1][5] = '20023'
    igual(rodar(m)[0], ''); igual([b['ano'] for b in m.banco['bicicletas'].values()], [None, 2021])


@caso
def banco_fora_do_ar_de_vez():
    m = Mundo(); m.rede = [503] * 500
    assert rodar(m)[0], 'verde sem gravar nada'


@caso
def contato_do_cliente_nao_sai_no_registro():
    m = Mundo(); m.abas['Proprietários'].append(['3', '', '34988887777', 'Araguari'])
    erro, dito = rodar(m)
    assert erro and '34988887777' not in dito + erro and 'Araguari' not in dito + erro, dito


@caso
def apagar_muita_coisa_e_recusado():
    m = cheio()
    for i in range(200, 260):
        m.banco['consignacoes'][i] = {**m.banco['consignacoes'][102], 'id_consignacao': i}
    assert rodar(m)[0], 'apagou 60 linhas'
    igual(len(m.banco['consignacoes']), 63)


def main():
    falhas = 0
    for f in CASOS:
        try:
            f()
        except Exception as e:
            falhas += 1
            print(f"  ✗ {f.__name__.replace('_', ' ')}: {type(e).__name__}: {str(e)[:300]}")
    if falhas:
        print(f"\n❌ {falhas}/{len(CASOS)} casos do pipeline falharam")
        sys.exit(1)
    print(f"✅ {len(CASOS)}/{len(CASOS)} casos do pipeline passaram")


if __name__ == '__main__':
    main()
