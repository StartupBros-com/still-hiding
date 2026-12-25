-- Two people who both skim find the same easy mistakes, and that agreement looks like proof the page is clean.
-- So each read records how long it took, and the result says when somebody rushed.
alter table public.reads add column seconds int check (seconds between 0 and 86400);
grant select (seconds) on public.reads to anon;

drop function public.seal_marks(uuid, text, int[]);
create function public.seal_marks(p_page uuid, p_label text, p_words int[], p_seconds int) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_reader text := private.header_hash('x-reader-key');
  v_words  int[] := array(select distinct w from unnest(p_words) w where w is not null);
  v_demo   boolean;
  v_read   bigint;
begin
  if v_reader is null then raise exception 'missing_key' using errcode = '22023'; end if;
  if cardinality(v_words) > 300 then raise exception 'too_many_marks' using errcode = '22023'; end if;
  select is_demo into v_demo from public.pages
   where id = p_page and page_hash = private.header_hash('x-page-key') and (is_demo or expires_at > now());
  if not found then raise exception 'no_such_page' using errcode = 'P0002'; end if;
  if not v_demo then
    perform 1 from public.pages where id = p_page for update;   -- one hand-in at a time, so two readers means two
    if (select count(*) from public.reads where page_id = p_page) >= 2 then
      raise exception 'page_full' using errcode = '53400';
    end if;
  end if;
  insert into public.reads (page_id, label, reader_hash, hits, seconds)
  values (p_page, case when v_demo then 'Visitor' else btrim(p_label) end, v_reader,
          case when v_demo and cardinality(v_words) between 1 and 40 then
            array(select n from public.answers a where a.page_id = p_page and a.words && v_words order by n) end,
          least(greatest(p_seconds, 0), 86400))
  returning id into v_read;
  insert into public.marks (read_id, word) select v_read, unnest(v_words);
  if v_demo then   -- keep the newest 5,000 visitors
    delete from public.reads where id in (
      select id from public.reads where page_id = p_page and label = 'Visitor' order by id desc offset 5000);
  end if;
  return v_read;
end $$;
revoke execute on function public.seal_marks(uuid, text, int[], int) from public;
grant execute on function public.seal_marks(uuid, text, int[], int) to anon;

-- For the same reason, the sample no longer pairs a visitor with the visitor before them, who may have tapped three
-- typos and left. Everyone is paired with the same recorded reader.
create or replace function public.sample_partner(p_page uuid) returns table (label text, words int[], sealed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.label, array(select m.word from public.marks m where m.read_id = r.id order by 1), r.sealed_at
  from public.reads r join public.pages p on p.id = r.page_id and p.is_demo
  where r.page_id = p_page and r.label <> 'Visitor' and p_page in (select private.pages_open_to_me())
  order by r.id limit 1
$$;

create or replace function public.sample_pairs(p_page uuid) returns table (found int, shared int, hidden int)
language sql stable security definer set search_path = '' as $$
  with other as (
    select hits from public.reads where page_id = p_page and label <> 'Visitor' order by id limit 1
  ), c as (
    select r.id, cardinality(r.hits) + cardinality(o.hits) as both_lists,
           (select count(distinct x)::int from unnest(r.hits || o.hits) x) as found
    from public.reads r cross join other o
    where r.page_id = p_page and r.label = 'Visitor' and cardinality(r.hits) >= 2
      and p_page in (select private.pages_open_to_me())
    order by r.id desc limit 500
  )
  select c.found, c.both_lists - c.found,
         (select count(*)::int from public.answers a where a.page_id = p_page) - c.found
  from c
$$;
