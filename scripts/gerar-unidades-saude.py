# Gera lib/unidades-saude.json a partir da lista publicada pela Prefeitura do Crato
# (crato.ce.gov.br/unidadesaude.php, atualizada em 01/06/2026; cópia no vault em
# .raw/data/crato-unidades-saude-2026-06.csv) mais os hospitais do CNES (município 230420).
# Coordenada só fica quando é confiável: dentro do Crato e não repetida (a lista oficial
# repete o mesmo ponto para várias unidades e manda uma para São Paulo).
# Uso: python3 scripts/gerar-unidades-saude.py caminho/do.csv
import csv, json, os, re, sys, unicodedata
from collections import Counter

linhas = list(csv.reader(open(sys.argv[1], encoding='utf-8-sig'), delimiter=';'))[1:]
pontos = Counter((l[3], l[4]) for l in linhas)
MIN = {'de', 'da', 'do', 'das', 'dos', 'e', 'a', 'na', 'no', 'em'}
SIGLA = {'CAPS', 'AD', 'III', 'II', 'I', 'IV', 'CEMIC', 'COHAB', 'USF', 'APS'}

def bonito(t):
    t = re.sub(r'\s+', ' ', t.replace('\x96', '-').strip())
    t = re.sub(r'^UNIDADE DE SA[UÚ]DE DA FAM[IÍ]LIA\s*', 'USF ', t, flags=re.I)
    t = re.sub(r'^CENTRO DE ATEN[CÇ][AÃ]O PSICOSSOCIAL DO CRATO\s*-\s*', '', t, flags=re.I)
    out = []
    for i, w in enumerate(t.split(' ')):
        u = w.upper()
        if u in SIGLA: out.append(u)
        elif u in ('DR.', 'DR'): out.append('Dr.')
        elif i > 0 and w.lower() in MIN: out.append(w.lower())
        else: out.append(w[:1].upper() + w[1:].lower())
    return ' '.join(out).replace(' - ', ' · ').replace('( ', '(')

def tipo(nome):
    n = nome.upper()
    if n.startswith('UNIDADE DE SA') or n.startswith('PONTO DE APOIO'): return 'usf'
    if 'CAPS' in n or 'PSICOSSOCIAL' in n: return 'caps'
    if 'ZOONOSES' in n or 'ENDEMIAS' in n: return 'vigilancia'
    if 'FARMÁCIA' in n or 'FARMACIA' in n: return 'farmacia'
    return 'especialidade'

unidades = []
for l in linhas:
    nome, _, bairro, lat, lng = l[:5]
    try:
        la, ln = float(lat), float(lng)
        confiavel = -7.6 < la < -6.9 and -39.8 < ln < -39.1 and pontos[(lat, lng)] == 1
    except ValueError:
        confiavel = False
    unidades.append({
        'id': unicodedata.normalize('NFKD', bonito(nome)).encode('ascii', 'ignore').decode().lower(),
        'nome': bonito(nome),
        'bairro': bonito(bairro),
        'tipo': tipo(nome),
        'esfera': 'municipal',
        'ponto': [round(ln, 5), round(la, 5)] if confiavel else None,
    })

# Hospitais e policlínica (CNES 230420). Sem coordenada conferida: quem relata marca o ponto.
for nome, bairro, esfera in [
    ('Hospital e Maternidade São Francisco de Assis', 'Pimenta', 'hospital'),
    ('Hospital São Raimundo', 'Centro', 'hospital'),
    ('Hospital Regional Manuel de Abreu', 'Recreio', 'hospital'),
    ('Casa de Saúde Santa Tereza', 'Vila Alta', 'hospital'),
    ('Hospital Santé Cariri', 'São Miguel', 'hospital'),
    ('Policlínica Regional do Crato', 'Mirandão', 'estadual'),
]:
    unidades.append({'id': unicodedata.normalize('NFKD', nome).encode('ascii', 'ignore').decode().lower(),
                     'nome': nome, 'bairro': bairro, 'tipo': 'hospital' if esfera == 'hospital' else 'especialidade',
                     'esfera': esfera, 'ponto': None})

slug = lambda t: re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode().lower()).strip('-')
for u in unidades: u['id'] = slug(u['id'])
contagem = Counter(u['id'] for u in unidades)
for u in unidades:  # mesmo nome em bairros diferentes (as equipes multiprofissionais)
    if contagem[u['id']] > 1:  # o nome também: a ficha e os relatos são guardados pelo nome
        u['id'] += '-' + slug(u['bairro'])
        u['nome'] += ' · ' + u['bairro']
assert len({u['id'] for u in unidades}) == len(unidades), 'id repetido'
unidades.sort(key=lambda u: (u['tipo'] != 'usf', u['nome']))
destino = os.path.join(os.path.dirname(__file__), '..', 'lib', 'unidades-saude.json')
json.dump(unidades, open(destino, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(len(unidades), 'unidades;', sum(1 for u in unidades if u['ponto']), 'com ponto')
