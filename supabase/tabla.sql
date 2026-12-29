-- Una fila por movimiento y una por cada lista (fijos, ingresos, deudas...).
create table public.documentos (
  usuario uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ruta text not null,
  dato jsonb not null,
  cambiado timestamptz not null default now(),
  primary key (usuario, ruta)
);

-- Cada persona ve y cambia solamente lo suyo. Sin entrar con la cuenta, nada.
alter table public.documentos enable row level security;
revoke all on public.documentos from anon, authenticated;
grant select, insert, update, delete on public.documentos to authenticated;

create policy "solo lo propio" on public.documentos
  for all to authenticated
  using ((select auth.uid()) = usuario)
  with check ((select auth.uid()) = usuario);
