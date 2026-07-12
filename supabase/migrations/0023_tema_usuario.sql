alter table public.profiles add column tema text not null default 'claro' check (tema in ('claro', 'oscuro'));
