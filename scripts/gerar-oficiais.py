# Gera lib/oficiais-crato.json: números oficiais do Crato para COMPARAR com os relatos.
# Nada daqui vira relato nem ponto no mapa: é outra fonte, mostrada ao lado, nunca somada.
#
# Fonte: Sinesp VDE, Ministério da Justiça e Segurança Pública. Os dados do Ceará são
# enviados pela SSPDS-CE. Por município, a base só traz vítimas de mortes violentas e
# tentativas; roubo, furto e estupro aparecem só como total do estado.
#
# Uso (precisa de openpyxl):
#   python3 scripts/gerar-oficiais.py bancovde-2024.xlsx bancovde-2025.xlsx bancovde-2026.xlsx
# Arquivos em https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/dados-nacionais-1/base-de-dados-e-notas-metodologicas-dos-gestores-estaduais-sinesp-vde-2022-e-2023
import datetime, json, os, sys
import openpyxl

INDICADORES = {
    'Homicídio doloso': 'homicidio',
    'Tentativa de homicídio': 'tentativa_homicidio',
    'Feminicídio': 'feminicidio',
    'Tentativa de feminicídio': 'tentativa_feminicidio',
    'Roubo seguido de morte (latrocínio)': 'latrocinio',
}

series = {v: {} for v in INDICADORES.values()}
for caminho in sys.argv[1:]:
    wb = openpyxl.load_workbook(caminho, read_only=True)
    for row in wb.worksheets[0].iter_rows(min_row=2, values_only=True):
        uf, mun, evento, data = row[:4]
        if uf != 'CE' or not mun or mun.upper() != 'CRATO' or evento not in INDICADORES:
            continue
        vitimas = row[10] or 0  # total_vitima: estes indicadores contam vítimas
        mes = data.strftime('%Y-%m')
        s = series[INDICADORES[evento]]
        s[mes] = s.get(mes, 0) + vitimas

meses = sorted({m for s in series.values() for m in s})
saida = {
    'fonte': 'Sinesp VDE (Ministério da Justiça e Segurança Pública), com dados enviados pela SSPDS-CE',
    'url': 'https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/dados-nacionais-1/base-de-dados-e-notas-metodologicas-dos-gestores-estaduais-sinesp-vde-2022-e-2023',
    'baixado_em': datetime.date.today().isoformat(),
    'unidade': 'vítimas',
    'de': meses[0],
    'ate': meses[-1],
    'series': {k: dict(sorted(v.items())) for k, v in series.items()},
}
destino = os.path.join(os.path.dirname(__file__), '..', 'lib', 'oficiais-crato.json')
with open(destino, 'w', encoding='utf-8') as f:
    json.dump(saida, f, ensure_ascii=False, indent=1)
    f.write('\n')
print('oficiais:', saida['de'], 'a', saida['ate'], {k: sum(v.values()) for k, v in series.items()})
