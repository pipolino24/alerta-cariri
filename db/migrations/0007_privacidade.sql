-- Pedidos de privacidade (LGPD art. 18) e o prazo de guarda dos dados técnicos.

create table if not exists privacy_requests (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('acesso', 'correcao', 'exclusao', 'portabilidade', 'revogacao', 'outro')),
  email       text not null,
  protocol    text,
  message     text,
  ip          text,
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  answer_note text
);

create index if not exists privacy_requests_abertos_idx
  on privacy_requests (created_at desc) where answered_at is null;

alter table privacy_requests enable row level security;

-- Marca até quando o IP e os dados do aparelho continuam guardados.
-- A política promete 12 meses; o expurgo em /api/manutencao/expurgo cumpre a promessa.
comment on column reports.ip is 'apagado pelo expurgo após 12 meses (ver política de privacidade)';
comment on column reports.device is 'apagado pelo expurgo após 12 meses (ver política de privacidade)';
