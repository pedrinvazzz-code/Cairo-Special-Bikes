-- =====================================================================
-- Cairo Special Bikes — fotos dos posts e das bikes
--
-- O Instagram não recebe a imagem: ele vai buscar num endereço público. Esta é
-- a pasta de onde ele busca. Aqui também fica a foto da ficha de cada bike.
-- Só entra foto de item à venda, então ser pública não expõe nada que já não
-- fosse ser publicado.
--
--   qualquer um                        -> abre a foto se tiver o endereço
--   authenticated (usuário do agente)  -> guarda e apaga, só nesta pasta
--
-- Rodar uma vez no SQL Editor do Supabase. É idempotente.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('posts', 'posts', true, 8388608, array['image/jpeg'])
on conflict (id) do update
    set public = excluded.public,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "posts: agente guarda" on storage.objects;
create policy "posts: agente guarda" on storage.objects
    for insert to authenticated with check (bucket_id = 'posts');

-- apagar exige também poder ver a linha
drop policy if exists "posts: agente ve" on storage.objects;
create policy "posts: agente ve" on storage.objects
    for select to authenticated using (bucket_id = 'posts');

drop policy if exists "posts: agente apaga" on storage.objects;
create policy "posts: agente apaga" on storage.objects
    for delete to authenticated using (bucket_id = 'posts');

-- Conferência: uma linha, public = true
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'posts';
