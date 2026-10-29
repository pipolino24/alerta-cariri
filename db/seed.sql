-- DADOS FICTÍCIOS para desenvolvimento. Não representam ocorrências reais.
-- Coordenadas de bairro aproximadas, apenas para espalhar pontos no mapa. Reexecutável.
delete from reports where protocol like 'AC-SEED%';

with cat(idx, category, subtype) as (values
  (1,'patrimonio','Assalto'), (2,'patrimonio','Assalto'), (3,'patrimonio','Assalto'),
  (4,'patrimonio','Furto de celular'), (5,'patrimonio','Furto de celular'),
  (6,'patrimonio','Roubo de veículo'), (7,'patrimonio','Roubo de veículo'),
  (8,'patrimonio','Furto'), (9,'patrimonio','Furto'),
  (10,'patrimonio','Arrombamento'), (11,'patrimonio','Golpe'),
  (12,'transito','Embriaguez ao volante'), (13,'transito','Racha'), (14,'transito','Atropelamento'), (15,'transito','Fuga após acidente'),
  (16,'pessoa','Ameaça'), (17,'pessoa','Ameaça'), (18,'pessoa','Agressão'), (19,'pessoa','Agressão'), (20,'pessoa','Violência doméstica'),
  (21,'discriminacao','Injúria racial'),
  (22,'ambiental','Maus-tratos a animais'), (23,'ambiental','Queimada criminosa'),
  (24,'sexual','Importunação sexual'),
  (25,'outros','Tiros'), (26,'outros','Tiros'), (27,'outros','Tráfico de drogas'), (28,'outros','Perturbação do sossego')
), nb(idx, name, lat, lng) as (values
  (1,'Centro',-7.2335,-39.4097), (2,'Pimenta',-7.2400,-39.4010), (3,'Seminário',-7.2250,-39.4150),
  (4,'Grangeiro',-7.2210,-39.4000), (5,'São Miguel',-7.2280,-39.3960), (6,'Vila Alta',-7.2450,-39.4120),
  (7,'Muriti',-7.2380,-39.3900), (8,'Batateiras',-7.2480,-39.4030), (9,'Lameiro',-7.2520,-39.4250),
  (10,'Gisélia Pinheiro',-7.2180,-39.4080), (11,'Mirandão',-7.2150,-39.4200), (12,'Parque Recreio',-7.2300,-39.4280),
  (13,'Ossian Araripe',-7.2100,-39.3980), (14,'Novo Crato',-7.2050,-39.4050), (15,'Independência',-7.2230,-39.3880),
  (16,'Alto da Penha',-7.2410,-39.4200)
), pick as (
  select i,
    1 + floor(random() * (select count(*) from cat))::int as ci,
    1 + floor(random() * (select count(*) from nb))::int  as ni
  from generate_series(1, 120) i
)
insert into reports (protocol, city, category, subtype, occurred_on, period, neighborhood, lat, lng, description, relation, status, public_summary, moderated_at)
select
  'AC-SEED' || lpad(p.i::text, 4, '0'),
  'crato',
  c.category, c.subtype,
  current_date - (random() * 120)::int,
  (array['madrugada','manha','tarde','noite'])[1 + floor(random() * 4)::int],
  n.name,
  n.lat + (random() - 0.5) * 0.012,
  n.lng + (random() - 0.5) * 0.012,
  'Relato fictício gerado para desenvolvimento.',
  (array['vitima','testemunha','terceiro'])[1 + floor(random() * 3)::int],
  'publicado',
  'Dado fictício de desenvolvimento.',
  now()
from pick p
join cat c on c.idx = p.ci
join nb  n on n.idx = p.ni
on conflict (protocol) do nothing;
