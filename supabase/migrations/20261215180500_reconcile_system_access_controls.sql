-- Reconcile missing privileges observed on TOPAC's official database.
-- Apply only after isolated QA verification and approved production rollout.
begin;

alter table public.system_access_controls enable row level security;
revoke all on table public.system_access_controls from anon, authenticated;
-- Unauthenticated login routes need only non-personal module status.
grant select (module_key, label, restricted, updated_at) on public.system_access_controls to anon, authenticated;
grant update (restricted, updated_at, updated_by) on public.system_access_controls to authenticated;

drop policy if exists "system_access_controls_read" on public.system_access_controls;
create policy "system_access_controls_read" on public.system_access_controls
for select to anon, authenticated using (true);

drop policy if exists "system_access_controls_owner_insert" on public.system_access_controls;
drop policy if exists "system_access_controls_owner_update" on public.system_access_controls;
create policy "system_access_controls_owner_update" on public.system_access_controls
for update to authenticated
using ((select auth.uid()) = 'd8a9f8a0-153b-4882-8f98-3c6cfbf51652'::uuid)
with check ((select auth.uid()) = 'd8a9f8a0-153b-4882-8f98-3c6cfbf51652'::uuid and updated_by = (select auth.uid()));

insert into public.system_access_controls (module_key, label, restricted)
values ('global','Todos os acessos',false), ('admin_desktop','Administração no computador',false),
       ('filial','RH / Filiais',false), ('almoxarifado','Almoxarifado',false),
       ('operacional','Operacional',false), ('campo','Campo',false),
       ('mecanico','Aplicativo dos mecânicos',false), ('estoque_interno','Estoque interno / equipe',false)
on conflict (module_key) do nothing;

commit;
