import re
from datetime import datetime
from zoneinfo import ZoneInfo

import pandas as pd


# as mesmas grafias que o app aceita (situacao_ em Formulario.gs)
STATUS_MAP = {
    'vendido':    'Vendido',
    'vendida':    'Vendido',
    'em estoque': 'Em estoque',
    'retirado':   'Retirado',
    'retirada':   'Retirado',
}

LOJA_MAP = {
    'fisica':   'Física',
    'física':   'Física',
    'online':   'Online',
    'on line':  'Online',
    'on-line':  'Online',
    'retirada': 'Retirada',
}

DIAS_IMPUTACAO_SAIDA = 15


def hoje():
    """O dia na loja. O GitHub roda em UTC, onde o dia vira às 21h daqui."""
    return datetime.now(ZoneInfo('America/Sao_Paulo')).strftime('%Y-%m-%d')


def safe_int(v):
    """Número de linha (ID). "1.234" é mil duzentos e trinta e quatro, e não 1."""
    try:
        s = str(v).strip()
        if re.match(r'^\d{1,3}([.,]\d{3})+$', s):
            s = re.sub(r'[.,]', '', s)
        f = float(s)
        return int(f) if f > 0 and f == int(f) else None
    except (ValueError, OverflowError):
        return None


def fmt_ano(v):
    """Ano de fabricação, na mesma faixa do app (anoValido_). 20023 é erro de digitação."""
    n = safe_int(v)
    return n if n and 1950 <= n <= int(hoje()[:4]) + 2 else None


def avisar(texto):
    """Aparece no resumo da execução no GitHub, sem derrubar a carga."""
    print(f"::warning::{texto}")


# campo do banco -> coluna da planilha, só os de detalhe: sem a coluna, o campo
# não é enviado, e o banco fica com o que já tinha em vez de ser apagado
DETALHES = {
    'proprietarios': {'contato': 'Contato', 'cidade': 'Cidade'},
    'bicicletas':    {'marca': 'Marca', 'modelo': 'Modelo', 'ano': 'Ano', 'categoria': 'Categoria',
                      'tamanho': 'Tamanho', 'material': 'Material'},
    'componentes':   {'marca': 'Marca', 'categoria': 'Categoria'},
    'consignacoes':  {'observacoes': 'Observações'},
}


def sem_colunas_que_faltam(tabela, df, registros):
    for campo, coluna in DETALHES[tabela].items():
        if coluna not in df.columns:
            avisar(f"{tabela}: a planilha não tem a coluna {coluna}; o banco fica com o que já tinha")
            for r in registros:
                r.pop(campo, None)


def numeros_ruins(aba, df, coluna, problemas):
    """Linha preenchida sem número, ou dois itens com o mesmo: algum dos dois some do banco."""
    vistos, repetidos, sem = set(), set(), 0
    nomeadas = [c for c in dict.fromkeys(df.columns) if c]          # anotação solta à direita da tabela não é uma linha
    for _, row in df.iterrows():
        id_ = safe_int(row.get(coluna))
        if id_:
            (repetidos if id_ in vistos else vistos).add(id_)
        elif any(str(row[c]).strip() for c in nomeadas):
            sem += 1
    if repetidos:
        problemas.append(f"{aba}: número repetido em mais de uma linha: {', '.join(map(str, sorted(repetidos)))}")
    if sem:
        problemas.append(f"{aba}: {sem} linha(s) preenchida(s) sem número, fora do banco")


def fmt_val(v):
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return None
    s = str(v).strip()
    return None if s in ('nan', 'None', '') else s


def fmt_status(v):
    val = fmt_val(v)
    if not val:
        return None
    return STATUS_MAP.get(' '.join(val.lower().split()), val)


def fmt_loja(v):
    val = fmt_val(v)
    if not val:
        return None
    return LOJA_MAP.get(' '.join(val.lower().split()), val)


ISO_DATA = re.compile(r'^\d{4}-\d{2}-\d{2}')


def fmt_date(v, id_ref=None, campo=''):
    try:
        s = str(v).strip()
        # dayfirst=True tambem se aplica a yyyy-mm-dd e troca dia e mes
        # ("2026-03-04" virava 3 de abril). ISO tem formato fixo: le direto.
        if ISO_DATA.match(s):
            d = pd.to_datetime(s[:10], format='%Y-%m-%d')
        else:
            d = pd.to_datetime(v, dayfirst=True)
        if pd.isna(d):
            return None
        if d.year > 2030 or d.year < 2020:
            print(f"  ⚠ Data fora da faixa em {campo} (ID {id_ref}): {v}")
            return None
        return d.strftime('%Y-%m-%d')
    except (ValueError, TypeError, OverflowError):
        return None


MILHAR_PONTO = re.compile(r'^\d{1,3}(\.\d{3})+$')    # 12.500 / 1.234.567
MILHAR_VIRGULA = re.compile(r'^\d{1,3}(,\d{3})+$')  # 12,500 / 1,234,567


def fmt_valor(v):
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return None
    try:
        if isinstance(v, (int, float)):
            f = float(v)
            return None if f < 10 else f
        s = str(v).strip().replace('R$', '').replace(' ', '')
        if '.' in s and ',' in s:
            # os dois separadores: o que vem por ultimo e o decimal
            if s.rfind(',') > s.rfind('.'):
                s = s.replace('.', '').replace(',', '.')   # 1.234,56
            else:
                s = s.replace(',', '')                     # 1,234.56
        elif MILHAR_PONTO.match(s) or MILHAR_VIRGULA.match(s):
            # separador so de milhar. "12.500" e doze mil e quinhentos, nao
            # 12,5: nenhum preco da loja tem tres casas decimais. Ler como
            # decimal foi o que ja gravou valor mil vezes menor no banco.
            s = s.replace('.', '').replace(',', '')
        else:
            s = s.replace(',', '.')                        # 1500,50 / 150,00
        f = float(s)
        return None if f < 10 else f
    except (ValueError, TypeError):
        return None


def fmt_rm_valor(v):
    # A aba Resumo Mensal mistura os dois formatos: "R$123.456,00" (pt_BR) nas
    # linhas antigas e "R$98,765.00" (en_US) a partir de fev/2026. Tratar só a
    # vírgula como separador transformava 144.100,00 em 144.1 — mil vezes menor.
    # fmt_valor já distingue os dois formatos, então reaproveitamos.
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return None
    if str(v).strip().lower() in ('a confirmar', 'confirmar', 'nan', 'none', ''):
        return None
    return fmt_valor(v)


def transform(dados):
    """
    Devolve os registros por tabela e, em '_problemas', o que a planilha tem de
    errado e só uma pessoa resolve. A carga entra do mesmo jeito; quem termina a
    execução em erro é a verificação, no fim.
    """
    resultado, problemas = {}, []
    for tabela, coluna in (('proprietarios', 'ID_Cliente'), ('bicicletas', 'ID_Bike'),
                           ('componentes', 'ID_Componente'), ('consignacoes', 'ID_Consignação')):
        numeros_ruins(tabela, dados[tabela], coluna, problemas)

    for k in dados:
        if isinstance(dados[k], pd.DataFrame) and not dados[k].empty:
            dados[k].columns = [str(c).strip() for c in dados[k].columns]

    # Proprietários
    df = dados['proprietarios'].copy()
    resultado['proprietarios'] = []
    for _, row in df.iterrows():
        id_ = safe_int(row.get('ID_Cliente'))
        if not id_:
            continue
        resultado['proprietarios'].append({
            'id_cliente': id_,
            'nome':       fmt_val(row.get('Nome')),
            'contato':    fmt_val(row.get('Contato')),
            'cidade':     fmt_val(row.get('Cidade')),
        })
    sem_colunas_que_faltam('proprietarios', df, resultado['proprietarios'])

    # Bicicletas
    df = dados['bicicletas'].copy()
    resultado['bicicletas'] = []
    for _, row in df.iterrows():
        id_ = safe_int(row.get('ID_Bike'))
        if not id_:
            continue
        resultado['bicicletas'].append({
            'id_bike':        id_,
            'nome_descricao': fmt_val(row.get('Nome/Descrição')),
            'marca':          fmt_val(row.get('Marca')),
            'modelo':         fmt_val(row.get('Modelo')),
            'ano':            fmt_ano(row.get('Ano')),
            'categoria':      fmt_val(row.get('Categoria')),
            'tamanho':        fmt_val(row.get('Tamanho')),
            'material':       fmt_val(row.get('Material')),
            'status':         fmt_status(row.get('Status')),
        })
    sem_colunas_que_faltam('bicicletas', df, resultado['bicicletas'])

    # Componentes
    df = dados['componentes'].copy()
    resultado['componentes'] = []
    for _, row in df.iterrows():
        id_ = safe_int(row.get('ID_Componente'))
        if not id_:
            continue
        resultado['componentes'].append({
            'id_componente':  id_,
            'nome_descricao': fmt_val(row.get('Nome/Descrição')),
            'marca':          fmt_val(row.get('Marca')),
            'categoria':      fmt_val(row.get('Categoria')),
            'status':         fmt_status(row.get('Status')),
        })
    sem_colunas_que_faltam('componentes', df, resultado['componentes'])

    # Consignações
    df = dados['consignacoes'].copy()
    existe = {
        'ID_Bike':       {r['id_bike'] for r in resultado['bicicletas']},
        'ID_Componente': {r['id_componente'] for r in resultado['componentes']},
        # dono sem nome é recusado pelo banco, e levaria a consignação junto
        'ID_Cliente':    {r['id_cliente'] for r in resultado['proprietarios'] if r['nome']},
    }
    resultado['consignacoes'] = []
    soltas, estranhas = {}, []
    imputadas = 0
    for _, row in df.iterrows():
        id_ = safe_int(row.get('ID_Consignação'))
        if not id_:
            continue
        # Aponta para uma linha que não existe mais: a venda entra sem o vínculo.
        # Antes ela era ignorada aqui e, em seguida, apagada do banco com o valor junto.
        liga = {}
        for coluna, ids in existe.items():
            liga[coluna] = safe_int(row.get(coluna))
            if liga[coluna] and liga[coluna] not in ids:
                soltas.setdefault(coluna, []).append(id_)
                liga[coluna] = None

        status = fmt_status(row.get('Status'))
        if status not in STATUS_MAP.values():
            estranhas.append(id_)
        data_entrada = fmt_date(row.get('Data Entrada'), id_, 'Data Entrada')
        data_saida = fmt_date(row.get('Data Saída'), id_, 'Data Saída')

        # Vendido sem data de saída: imputa entrada + 15 dias (regra do relatório)
        if status == 'Vendido' and data_saida is None and data_entrada:
            data_saida = (pd.to_datetime(data_entrada) + pd.Timedelta(days=DIAS_IMPUTACAO_SAIDA)).strftime('%Y-%m-%d')
            data_saida = max(data_entrada, min(data_saida, hoje()))      # venda não acontece no futuro
            imputadas += 1

        # Saída antes ou igual à entrada: só avisa, não altera
        if data_entrada and data_saida and data_saida <= data_entrada:
            print(f"  ⚠ Saída <= entrada (ID {id_}): {data_entrada} -> {data_saida}")

        resultado['consignacoes'].append({
            'id_consignacao': id_,
            'id_bike':        liga['ID_Bike'],
            'id_componente':  liga['ID_Componente'],
            'id_cliente':     liga['ID_Cliente'],
            'tipo':           fmt_val(row.get('Tipo')),
            'item_produto':   fmt_val(row.get('Item / Produto')),
            'proprietario':   fmt_val(row.get('Proprietário')),
            'valor':          fmt_valor(row.get('Valor (R$)')),
            'loja':           fmt_loja(row.get('Loja')),
            'status':         status,
            'data_entrada':   data_entrada,
            'data_saida':     data_saida,
            'observacoes':    fmt_val(row.get('Observações')),
        })
    sem_colunas_que_faltam('consignacoes', df, resultado['consignacoes'])
    for coluna, ids in soltas.items():
        problemas.append(f"consignação {', '.join(map(str, ids))}: o {coluna} dela não existe na outra aba (entrou no banco sem o vínculo)")
    if estranhas:
        avisar(f"Situação que não é Em estoque, Vendido nem Retirado: consignação {', '.join(map(str, estranhas))}. Não conta no estoque nem nas vendas.")
    if imputadas:
        print(f"  ℹ {imputadas} vendidos sem Data Saída receberam entrada + {DIAS_IMPUTACAO_SAIDA} dias")

    # Resumo Mensal
    df = dados['resumo_mensal'].copy()
    resultado['resumo_mensal'] = []
    if df.empty:
        print("  ⚠ Resumo Mensal vazio, pulando")
        df = df.iloc[0:0]
    else:
        # Ancora pelo nome real da coluna "Mês" em vez de assumir que ela é
        # sempre a coluna 0 — protege contra reordenação de colunas na aba.
        cols = list(df.columns)
        idx_mes = next((i for i, c in enumerate(cols) if str(c).strip().lower() in ('mês', 'mes')), None)
        if idx_mes is None or idx_mes + 6 >= len(cols):
            print("  ⚠ Resumo Mensal: coluna 'Mês' não encontrada ou faltam colunas depois dela, pulando")
            df = df.iloc[0:0]
        else:
            df = df[cols[idx_mes:idx_mes + 7]].copy()
            df.columns = ['Mes', 'Bikes', 'Comps', 'Total_Entradas', 'Val_Bikes', 'Val_Comps', 'Total_Vendas']
            df = df[df['Mes'].astype(str).str.match(r'\d{4}-\d{2}')]
    for _, row in df.iterrows():
        mes = str(row.get('Mes', '')).strip()[:7]
        if not mes or mes == 'nan':
            continue
        try:
            bikes = int(float(row.get('Bikes', 0))) if row.get('Bikes') else None
            comps = int(float(row.get('Comps', 0))) if row.get('Comps') else None
            total = int(float(row.get('Total_Entradas', 0))) if row.get('Total_Entradas') else None
        except:
            bikes = comps = total = None
        resultado['resumo_mensal'].append({
            'mes':                  mes + '-01',
            'bikes_entrada':        bikes,
            'comps_entrada':        comps,
            'total_entradas':       total,
            'valor_vendido_bikes':  fmt_rm_valor(row.get('Val_Bikes')),
            'valor_vendido_comps':  fmt_rm_valor(row.get('Val_Comps')),
            'total_vendas_real':    fmt_rm_valor(row.get('Total_Vendas')),
        })

    # Sumário
    for tabela, registros in resultado.items():
        print(f"  ✓ {tabela}: {len(registros)} registros válidos")

    resultado['_problemas'] = problemas
    return resultado
