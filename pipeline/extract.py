from dotenv import load_dotenv
from pathlib import Path
load_dotenv(Path(__file__).parent.parent / '.env')

import gspread
import pandas as pd
import os
import time

from sheets import get_client, SCOPES_LEITURA


ABAS = {
    'Consignações':  'consignacoes',
    'Proprietários': 'proprietarios',
    'Bicicletas':    'bicicletas',
    'Componentes':   'componentes',
    'Resumo Mensal': 'resumo_mensal',
}


# Sem uma destas colunas o banco perderia dado que já tem (a coluna iria vazia
# para todas as linhas), então a leitura para antes de gravar qualquer coisa.
ESSENCIAIS = {
    'consignacoes':  ['ID_Consignação', 'ID_Bike', 'ID_Componente', 'ID_Cliente', 'Tipo', 'Item / Produto',
                      'Proprietário', 'Valor (R$)', 'Loja', 'Status', 'Data Entrada', 'Data Saída'],
    'proprietarios': ['ID_Cliente', 'Nome'],
    'bicicletas':    ['ID_Bike', 'Nome/Descrição', 'Status'],
    'componentes':   ['ID_Componente', 'Nome/Descrição', 'Status'],
}

TENTATIVAS = 3


def _ler(planilha, aba_nome):
    """A aba inteira. O Google falha de vez em quando sem motivo: espera e tenta de novo."""
    for tentativa in range(1, TENTATIVAS + 1):
        try:
            return planilha.worksheet(aba_nome).get_all_values()
        except gspread.exceptions.WorksheetNotFound:
            raise RuntimeError(f'a planilha não tem mais a aba "{aba_nome}"')
        except Exception as e:
            if tentativa == TENTATIVAS:
                raise RuntimeError(f'não consegui ler a aba "{aba_nome}": {e}')
            print(f"  … {aba_nome}: {type(e).__name__}, tentando de novo")
            time.sleep(5 * tentativa)


def _linha_cabecalho(valores, marcador, max_linhas=5):
    """Acha a linha real de cabecalho procurando uma celula que bata com o
    marcador (case-insensitive), em vez de assumir que e sempre a linha 0.

    A aba Resumo Mensal tem a primeira linha do Sheets em branco/mesclada, com
    o cabecalho de verdade na linha seguinte — sem isso o pipeline lia o
    cabecalho errado e so funcionava porque o resto do codigo remontava as
    colunas por posicao fixa (que quebra se alguem reordenar uma coluna).
    """
    alvo = marcador.strip().lower()
    for i, linha in enumerate(valores[:max_linhas]):
        if any(str(c).strip().lower() == alvo for c in linha):
            return i
    return 0


def extract():
    """
    Lê as cinco abas. Aba da operação que não abre, ou sem uma coluna essencial,
    derruba a execução: seguir com ela vazia apagava do banco o que dependia dela
    e terminava em verde. O Resumo Mensal não derruba o resto; a verificação no
    fim é que acusa a falta dele.
    """
    client = get_client(SCOPES_LEITURA)
    sheet_id = os.environ['SHEET_ID']
    planilha = client.open_by_key(sheet_id)

    dados = {}
    for aba_nome, chave in ABAS.items():
        try:
            valores = _ler(planilha, aba_nome)
        except RuntimeError as e:
            if chave in ESSENCIAIS:
                raise
            print(f"  ✗ {e}")
            valores = []
        idx = _linha_cabecalho(valores, 'mês') if chave == 'resumo_mensal' else 0
        cabecalho = [str(c).strip() for c in valores[idx]] if valores else []
        faltam = [c for c in ESSENCIAIS.get(chave, []) if c not in cabecalho]
        if faltam:
            raise RuntimeError(f'a aba "{aba_nome}" está sem a coluna {", ".join(faltam)}. Nada foi mexido no banco')
        dados[chave] = pd.DataFrame(valores[idx + 1:], columns=cabecalho) if valores else pd.DataFrame()
        print(f"  ✓ {aba_nome}: {len(dados[chave])} linhas")

    return dados
