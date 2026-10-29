# Alerta Cariri — MVP "relato → mapa" (design)

Data: 2026-10-29. Fonte: plano de produto em PDF (`docs/plano-alerta-cariri-2026-10.pdf`).
Estado: decisões tomadas de forma autônoma a partir do plano; **aguardam validação do responsável pelo projeto**.
Nome: o PDF usa "Crato Radar"; o responsável definiu **Alerta Cariri** (29/10/2026), com o Crato como única cidade ativa nesta fase.

## Contexto

O plano descreve seis subsistemas (envio e moderação; mapa e indicadores; contas e histórico; segurança e governança; design; piloto). É grande demais para uma única fatia. Este documento cobre o **sub-projeto 1**: um cidadão envia um relato, a moderação aprova por SQL, e o relato aparece no mapa público de forma generalizada. Tudo o mais fica para sub-projetos seguintes.

## Escopo do sub-projeto 1

Entra:
- formulário de relato (categoria, tipo, data, período do dia, bairro, ponto no mapa, descrição, relação com o fato, consentimento);
- API de envio com validação, honeypot e rate limit por IP;
- protocolo para acompanhamento sem conta (`GET /api/reports/:protocolo`);
- tabela privada `reports` + view pública `public_reports` com generalização espacial e temporal;
- mapa MapLibre dark: pontos coloridos por categoria com agrupamento por zoom, mapa de calor, filtros por categoria e período, termômetro (contagem + distribuição por categoria), nota de metodologia;
- seed fictício para desenvolvimento e `db/check.sql` que falha se a view vazar dado privado.

Fica fora (próximos sub-projetos): painel de moderação com autenticação e MFA; contas de usuário e histórico; detecção de duplicidade; comparação temporal; relato de dados oficiais; RIPD, termos e políticas; WAF, auditoria, backups; testes de acessibilidade formais.

## Decisões e premissas

| Tema | Decisão | Motivo |
|---|---|---|
| Banco | PostgreSQL 14 local, **sem PostGIS por ora**; `lat`/`lng` em `double precision` | PostGIS não está disponível no Postgres local; nenhuma consulta espacial é necessária nesta fatia. Migração para `geography(Point,4326)` anotada no schema. |
| Generalização | arredondar a 3 casas (~110 m); sensíveis a 2 casas (~1,1 km) + só mês + sem período | Regra do plano: casos graves/sensíveis não publicados com localização e data precisas. |
| Sensível | `category = 'sexual'` ou subtipo em {Feminicídio, Violência doméstica} | Conjunto mínimo evidente; ampliar com orientação jurídica. |
| Limiar de agregados | mapa de calor só com ≥ 5 relatos no filtro | Plano pede limiar mínimo para agregados; 5 é chute inicial. |
| Texto público | só `public_summary` escrito pela moderação; descrição original nunca sai da tabela | Evita vazar nomes/placas sem revisão. |
| IP | não armazenado; só usado em memória para rate limit | Plano trata IP como dado pessoal; guarda de 6 meses (Marco Civil art. 15) precisa de análise jurídica antes. |
| Moderação | via SQL, documentada no README | Painel exige autenticação e MFA (sub-projeto próprio). |
| Mapa base | OpenFreeMap estilo `dark`, sem chave | Gratuito, vetorial, combina com a paleta. |
| Identidade | Paleta do brand board (#0B0E12, #1A2229, #F2F4F6, #8A939C, #FF5A3D, #E4AF61) e Montserrat; marca pino + ondas em SVG | Enviada pelo responsável em 29/10/2026. |
| Cidades | `lib/cities.ts` lista o Cariri com centro e caixa; só `crato` ativo; coluna `city` em `reports`; o formulário envia `city` (zod aceita só ativas) e a API pública filtra por `?city=` | Produto regional, lançamento só no Crato; o responsável pediu a escolha da cidade dentro do formulário. |
| Interface | Estilo Apple em modo escuro: pílulas, vidro, cantos amplos, tipografia grande; **mapa em tela cheia como primeira tela**, controles flutuantes, botão Relatar no cabeçalho; números e "como funciona" abaixo | Pedido explícito do responsável em 29/10/2026 após rejeitar a versão editorial (sidebar + mapa). Substitui a diretriz do PDF contra glassmorphism/cantos arredondados. |
| Categorias | Sete categorias (sem "Digitais": o mapa é de fatos locais) com tipos em linguagem popular (assalto, furto de celular, arrombamento, golpe, tiros…); filtro por tipo no mapa e ranking de tipos nos números | Pedido do responsável em 29/10/2026. Fonte única em `lib/categories.ts`. |
| Acabamento (29/10, 2ª rodada) | Gestos cooperativos nos mapas (Ctrl + rolagem, dois dedos), limites do Cariri, um popup por vez com estilo escuro, botão recentrar, brilho nos pontos, voo de entrada; validação zod em pt-BR e inline por campo; formulário em 4 etapas com bairro em lista, geolocalização e marcador arrastável; página de protocolo; faixa de contexto na primeira visita; menu com estado ativo e versão celular; número que sobe, barras que crescem, cartões com elevação, shimmer de carregamento, transição entre páginas; cabeçalho e barra de filtros alinhados à borda (20 px) | Lista de bugs e melhorias levantada em análise com o responsável. |
| Localização no relato | Três caminhos na etapa Onde: localização do aparelho (Geolocation API; só em https), CEP via `/api/geocode` (BrasilAPI para endereço + Nominatim para a rua, com fallback bairro/cidade e checagem de cidade ativa) e toque no mapa | Pedido do responsável em 29/10/2026. A BrasilAPI devolve só o centro da cidade, por isso o Nominatim. |
| CEP obrigatório | Todo relato leva `cep`; o servidor consulta o CEP (BrasilAPI) e recusa se a cidade não for a ativa (Crato). Coluna `cep` em `reports`. | Decisão do responsável em 29/10/2026: "restringir registros ao CEP do Crato". Fricção conhecida: quem não sabe o CEP usa o da rua mais próxima e ajusta o ponto no mapa. |
| Barra de filtros | Duas linhas com papéis fixos: período, tipo e Pontos/Calor em cima; "Categorias" com pílulas embaixo | Versão anterior misturava os grupos e quebrava linha de forma confusa. |
| Publicação direta (v3) | Sem revisão prévia: filtro automático bloqueia PII/ofensas e retém casos em dúvida; botão Reportar com auto-ocultação em 3 denúncias; painel admin com log de decisões | Decisão do responsável em 29/10/2026 ("não precisa de moderação para criação"). Mitigação do risco de expor pessoas: bloqueio + retenção + remoção rápida. |
| Contas e IP (v3) | Supabase Auth para pessoas e admins; `profiles` (nome, nascimento, telefone opcionais); `reports.user_id`, `reports.ip`; painel busca por e-mail/IP, edita/censura, exclui | Pedido do responsável. IP é dado pessoal: definir retenção e finalidade na política de privacidade. |
| Aviso permanente | Faixa não dispensável abaixo do cabeçalho em todas as páginas: fase beta, só Crato, relato público que não substitui boletim de ocorrência, comunicar à PM (190) e à Polícia Civil. O Explorer mede a altura real do cabeçalho e guarda em `--chrome`, para o mapa ocupar o resto da tela | Pedido do responsável em 29/10/2026, depois de uma análise de segurança. |
| Serviços externos | `/api/geocode` com limite por IP, cache de acertos e de CEPs inexistentes, e intervalo mínimo entre chamadas ao Nominatim (política de 1 req/s) | Sem isso o servidor vira ponte para abusar das APIs externas e leva bloqueio. |
| Cabeçalhos | CSP restrita às origens usadas (próprio site, tiles.openfreemap.org, Supabase), frame-ancestors none, nosniff, Referrer-Policy, Permissions-Policy com geolocalização só para o próprio site | `script-src` ainda usa 'unsafe-inline' por causa dos scripts embutidos do Next; trocar por nonce quando houver middleware. |
| Worker do mapa | `postinstall` copia `maplibre-gl-worker.mjs` para `public/maplibre/` e os componentes chamam `setWorkerUrl` | O Turbopack entrega HTML na URL do module worker do MapLibre 6. |

## Arquitetura

```
app/page.tsx ─► components/Explorer.tsx (client) ─► fetch /api/reports ─► components/MapView.tsx (MapLibre)
app/relatar/page.tsx ─► components/ReportForm.tsx ─► PickMap.tsx ; POST /api/reports
app/api/reports/route.ts ─► lib/report-schema.ts (zod) ─► lib/db.ts (postgres.js) ─► reports / public_reports
lib/categories.ts: fonte única de categorias, subtipos, períodos, relações e cores
```

## Modelo de dados

`reports` (privada): id, protocol, created_at, category, subtype, occurred_on, period, neighborhood, lat, lng, description, relation, status (pendente|aprovado|rejeitado), public_summary, moderation_note, moderated_at.

`public_reports` (view): id, category, subtype, neighborhood, public_summary, occurred_on*, period*, lat*, lng* — (*) generalizados conforme acima.

## Erros e limites

- Entrada inválida → 400 com lista de `issues`; mais de 5 envios/hora por IP → 429.
- Falha de rede no mapa → aviso visível, sem quebrar a página.
- Rate limit é em memória (uma instância). Trocar por WAF/Redis antes de escalar.

## Testes

- `db/check.sql`: asserts em transação (nada não-aprovado vaza; precisão ≤ 3 casas; sensíveis ≤ 2 casas, só mês, sem período; colunas privadas ausentes da view).
- Verificação manual no navegador: mapa com seed, filtros, calor, envio de relato → protocolo → aprovação por SQL → aparece no mapa.

## Próximos sub-projetos (ordem sugerida)

1. Painel de moderação com autenticação (e MFA) e registro de decisões.
2. Governança: RIPD, termos, política de privacidade e retenção; decisão sobre guarda de IP.
3. Contas opcionais e histórico; solicitação de revisão/exclusão.
4. Indicadores: comparação temporal, séries por bairro com limiar; separação visual de dados oficiais.
5. Infra: PostGIS, backups criptografados, WAF, auditoria, testes de invasão.
