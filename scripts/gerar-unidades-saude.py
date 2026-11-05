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

# bairro da planilha → nome oficial (lib/bairros.ts); sem isso o relato no posto não aparece em "seu bairro"
BAIRRO_OFICIAL = {'Parque Grangeiro': 'Parque Granjeiro', 'Giselia Pinheiro': 'Gisélia Pinheiro', 'Alto da Penha e Mutirão': 'Alto da Penha',
                  'Distrito Santa Rosa': 'Santa Rosa', 'Distrito Campo Alegre': 'Campo Alegre', 'Conjunto Novo Crato': 'Novo Crato',
                  # distritos numa grafia só: "Bela Vista", "Distrito Bela Vista" e "Distrito de Bela Vista" viravam três lugares
                  'Bela Vista': 'Distrito de Bela Vista', 'Distrito Bela Vista': 'Distrito de Bela Vista',
                  'Ponta da Serra': 'Distrito de Ponta da Serra', 'Sítio Quebra · Ponta da Serra': 'Distrito de Ponta da Serra',
                  'Distrito Monte Alverne': 'Distrito de Monte Alverne'}

# Celular de 8 dígitos na planilha ganha o 9 da frente (regra da Anatel): do jeito que veio, não completa a ligação.
def fone(t):
    d = re.sub(r'\D', '', t)
    if len(d) == 10 and d[2] in '6789': d = d[:2] + '9' + d[2:]
    return f'({d[:2]}) {d[2:-4]}-{d[-4:]}' if len(d) in (10, 11) else ''

def hora(t):
    t = re.sub(r'\s+', ' ', t.strip().lower()).replace('terca', 'terça')
    t = re.sub(r'\bás\b', 'às', t)
    t = re.sub(r'(\d{1,2})\s*[:h]\s*(\d{2})(?:\s*hs?\b)?', lambda m: f"{int(m[1])}h{'' if m[2] == '00' else m[2]}", t)
    t = re.sub(r'\. ([a-zà-ú])', lambda m: '. ' + m[1].upper(), t)
    t = t.replace(' - ', ' e ').replace(' / ', '; ').rstrip('.')
    return t[:1].upper() + t[1:]

def endereco(t):
    return re.sub(r'\s+,', ',', bonito(t)).replace('S/n', 's/n')

unidades = []
for l in linhas:
    nome, rua, bairro, lat, lng, horario, telefone = l[:7]
    try:
        la, ln = float(lat), float(lng)
        confiavel = -7.6 < la < -6.9 and -39.8 < ln < -39.1 and pontos[(lat, lng)] == 1
    except ValueError:
        confiavel = False
    unidades.append({
        'id': unicodedata.normalize('NFKD', bonito(nome)).encode('ascii', 'ignore').decode().lower(),
        'nome': bonito(nome),
        'bairro': BAIRRO_OFICIAL.get(bonito(bairro), bonito(bairro)),
        'tipo': tipo(nome),
        'esfera': 'municipal',
        'ponto': [round(ln, 5), round(la, 5)] if confiavel else None,
        **({'endereco': endereco(rua)} if rua.strip() else {}),
        **({'horario': hora(horario)} if horario.strip() else {}),
        **({'telefone': fone(telefone)} if fone(telefone) else {}),
    })

# Hospitais e policlínica (CNES 230420). Sem coordenada conferida: quem relata marca o ponto.
# Fora da lista, desativados: Hospital Regional Manuel de Abreu (2014, Secult) e Casa de Saúde Santa Teresa (2016).
# A Policlínica Aderson Tavares Bezerra é do Consórcio da microrregião; o nome fica o de sempre: os relatos são guardados por ele.
for nome, bairro, esfera in [
    ('Hospital e Maternidade São Francisco de Assis', 'Pimenta', 'hospital'),
    ('Hospital São Raimundo', 'Centro', 'hospital'),
    ('Hospital Santé Cariri', 'São Miguel', 'hospital'),
    ('Policlínica Regional do Crato', 'Mirandão', 'consorcio'),
]:
    unidades.append({'id': unicodedata.normalize('NFKD', nome).encode('ascii', 'ignore').decode().lower(),
                     'nome': nome, 'bairro': bairro, 'tipo': 'hospital' if esfera == 'hospital' else 'especialidade',
                     'esfera': esfera, 'ponto': None})
# Contato da Policlínica no site do Consórcio (cpsmcrato.ce.gov.br/secretaria/6), em 05/11/2026. O 2018-1891 é o do
# transporte de pacientes (/secretaria/7). O site dá o horário sem dizer os dias.
# Hospitais: CNES (apidadosabertos.saude.gov.br, atualizado em 03/09/2025), conferido em 05/11/2026. Ponto só onde o CNES e o
# OpenStreetMap concordam: São Raimundo diverge 390 m, e o Santé só tem a rua no OSM. Os outros do município estão desabilitados no CNES.
HOSPITAIS = {
    'Hospital e Maternidade São Francisco de Assis': {'endereco': 'Rua Coronel Antônio Luiz, 1028', 'telefone': '(88) 3312-4000', 'horario': '24 horas', 'ponto': [-39.41551, -7.23681]},
    'Hospital São Raimundo': {'endereco': 'Av. Teodorico Teles, 99', 'telefone': '(88) 3523-2600', 'horario': '24 horas'},
    'Hospital Santé Cariri': {'endereco': 'Rua José Alves Cavalcante, 103', 'telefone': '(88) 3523-2380', 'horario': '24 horas'},
}
for u in unidades:
    if u['esfera'] == 'consorcio':
        u.update({'endereco': 'Rua Vicente Alencar de Oliveira, s/n, Mirandão', 'telefone': '(88) 2018-1892', 'horario': 'Das 7h às 17h'})
    u.update(HOSPITAIS.get(u['nome'], {}))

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
