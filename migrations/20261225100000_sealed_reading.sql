-- Two people read the same page. Neither may see the other's marks until both have handed theirs in,
-- because the estimate of what they both missed only means something if they worked blind.
--
-- Nobody signs in. Each browser makes two random secrets: a page key, shared in the link, and a reader key,
-- which never leaves that browser except as a request header. Only their SHA-256 hashes are stored.

create schema private;

create function private.header_hash(name text) returns text
language sql stable set search_path = '' as $$
  select encode(sha256(convert_to(v, 'UTF8')), 'hex')
  from (select nullif(current_setting('request.headers', true), '')::json ->> name as v) h
  where length(v) >= 32
$$;

create table public.pages (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(title) between 1 and 120),
  body        text not null check (length(body) between 20 and 12000),
  is_demo     boolean not null default false,
  page_hash   text not null,
  owner_hash  text not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '30 days'
);

-- A row here means the reader has handed in. There is no draft state to leak.
create table public.reads (
  id          bigint generated always as identity primary key,
  page_id     uuid not null references public.pages (id) on delete cascade,
  label       text not null check (length(label) between 1 and 60),
  reader_hash text not null,
  hits        int[],          -- sample flyer only: which planted mistakes this reader caught
  seconds     int check (seconds between 0 and 86400),   -- how long it took, so the result can say who skimmed
  sealed_at   timestamptz not null default now(),
  unique (page_id, reader_hash)
);

create table public.marks (
  read_id bigint not null references public.reads (id) on delete cascade,
  word    int not null check (word between 0 and 3000),
  primary key (read_id, word)
);

-- The page's owner says which marks are real mistakes; false alarms must not inflate the estimate.
create table public.verdicts (
  page_id uuid not null references public.pages (id) on delete cascade,
  word    int not null check (word between 0 and 3000),
  is_real boolean not null,
  primary key (page_id, word)
);

-- The sample flyer's planted mistakes. Sealed like the marks: nobody can fetch the key before handing in.
create table public.answers (
  page_id uuid not null references public.pages (id) on delete cascade,
  n       int not null,
  words   int[] not null,
  wrong   text not null,
  fix     text not null,
  why     text not null,
  primary key (page_id, n)
);

alter table public.answers  enable row level security;
alter table public.pages    enable row level security;
alter table public.reads    enable row level security;
alter table public.marks    enable row level security;
alter table public.verdicts enable row level security;

-- Pages this browser may see the marks of: it has handed in its own, or it owns the page and both readers are done.
-- A definer function, because a policy on reads cannot query reads.
create function private.pages_open_to_me() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select r.page_id from public.reads r join public.pages p on p.id = r.page_id
  where r.reader_hash = private.header_hash('x-reader-key') and (p.is_demo or p.expires_at > now())
  union
  select p.id from public.pages p
  where p.owner_hash = private.header_hash('x-owner-key') and not p.is_demo and p.expires_at > now()
    and (select count(*) from public.reads r where r.page_id = p.id) >= 2
$$;

create policy page_by_link on public.pages for select to anon
  using (page_hash = (select private.header_hash('x-page-key')) and (is_demo or expires_at > now()));
create policy reads_after_sealing on public.reads for select to anon
  using (page_id in (select private.pages_open_to_me()));
create policy marks_after_sealing on public.marks for select to anon
  using (exists (select 1 from public.reads r where r.id = read_id));   -- reads is filtered by its own policy
create policy verdicts_after_sealing on public.verdicts for select to anon
  using (page_id in (select private.pages_open_to_me()));
create policy answers_after_sealing on public.answers for select to anon
  using (page_id in (select private.pages_open_to_me()));

grant usage on schema private to anon;
grant execute on function private.header_hash(text), private.pages_open_to_me() to anon;
-- Column grants: the hashes are never served.
grant select (id, title, body, is_demo, created_at, expires_at) on public.pages to anon;
grant select (id, page_id, label, seconds, sealed_at) on public.reads to anon;
grant select on public.marks, public.verdicts, public.answers to anon;

-- Who did what in the last hour, so limits can be per visitor. Only a hash of the network address, deleted after an hour.
create table private.recent (
  client text not null,
  action text not null,
  at     timestamptz not null default now()
);
create index recent_action_idx on private.recent (action, client, at);
alter table private.recent enable row level security;   -- no grants and no policies: only the functions below use it

create function private.client() returns text
language plpgsql stable set search_path = '' as $$
declare v_ip inet;
begin
  -- Set by the CDN in front of the database, "address:port".
  v_ip := regexp_replace(nullif(current_setting('request.headers', true), '')::json ->> 'cloudfront-viewer-address', ':[0-9]+$', '')::inet;
  if v_ip is null then return 'unknown'; end if;
  if family(v_ip) = 6 then v_ip := network(set_masklen(v_ip, 64)); end if;
  return encode(sha256(convert_to(host(v_ip) || current_date, 'UTF8')), 'hex');
exception when invalid_text_representation then return 'unknown';
end $$;

-- True while this visitor is under `mine` and everyone together is under `everyone`, counting this call.
create function private.allowed(p_action text, mine int, everyone int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_client text := private.client();
begin
  delete from private.recent where at < now() - interval '1 hour';
  insert into private.recent (client, action) values (v_client, p_action);
  return (v_client = 'unknown' or (select count(*) from private.recent where action = p_action and client = v_client) <= mine)
     and (select count(*) from private.recent where action = p_action) <= everyone;
end $$;
revoke execute on function private.client(), private.allowed(text, int, int) from public;

create function public.create_page(p_title text, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_page  text := private.header_hash('x-page-key');
  v_owner text := private.header_hash('x-owner-key');
  v_id    uuid;
begin
  if v_page is null or v_owner is null then
    raise exception 'missing_key' using errcode = '22023';
  end if;
  delete from public.pages where expires_at < now() and not is_demo;
  -- A refused call rolls back, so it does not use up anyone's allowance.
  if not private.allowed('page', 40, 1000) then
    raise exception 'too_many_pages';
  end if;
  insert into public.pages (title, body, page_hash, owner_hash)
  values (btrim(p_title), btrim(p_body, E' \t\r\n'), v_page, v_owner) returning id into v_id;
  return v_id;
end $$;

-- Handing in is one step: the marks and the seal are written together or not at all.
-- A second hand-in returns the first, so a reader whose reply got lost can simply try again.
create function public.seal_marks(p_page uuid, p_label text, p_words int[], p_seconds int) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_reader  text := private.header_hash('x-reader-key');
  v_words   int[] := array(select distinct w from unnest(p_words) w where w is not null);
  v_demo    boolean;
  v_counted boolean := false;
  v_read    bigint;
begin
  if v_reader is null then raise exception 'missing_key' using errcode = '22023'; end if;
  if cardinality(v_words) > 300 then raise exception 'too_many_marks' using errcode = '22023'; end if;
  delete from public.pages where expires_at < now() and not is_demo;
  select is_demo into v_demo from public.pages
   where id = p_page and page_hash = private.header_hash('x-page-key');
  if not found then raise exception 'no_such_page' using errcode = 'P0002'; end if;
  if not v_demo then
    perform 1 from public.pages where id = p_page for update;   -- one hand-in at a time, so two readers means two
  end if;

  select id into v_read from public.reads where page_id = p_page and reader_hash = v_reader;
  if found then return v_read; end if;   -- already in: the first marks stand

  if v_demo then
    -- Past the limit a visitor still sees their result, but it no longer counts in the sample's running score.
    v_counted := cardinality(v_words) between 1 and 40 and private.allowed('sample', 60, 5000);
  elsif (select count(*) from public.reads where page_id = p_page) >= 2 then
    raise exception 'page_full';
  end if;

  insert into public.reads (page_id, label, reader_hash, hits, seconds)
  values (p_page, case when v_demo then 'Visitor' else btrim(p_label) end, v_reader,
          case when v_counted then
            array(select n from public.answers a where a.page_id = p_page and a.words && v_words order by n) end,
          least(greatest(p_seconds, 0), 86400))
  on conflict (page_id, reader_hash) do nothing
  returning id into v_read;
  if v_read is null then   -- the same visitor's other tap got there first
    return (select id from public.reads where page_id = p_page and reader_hash = v_reader);
  end if;
  insert into public.marks (read_id, word) select v_read, unnest(v_words);
  if v_demo then   -- keep the newest 5,000 that count, and the newest 1,000 that do not
    delete from public.reads where id in (
      select id from public.reads where page_id = p_page and label = 'Visitor' and hits is not null order by id desc offset 5000);
    delete from public.reads where id in (
      select id from public.reads where page_id = p_page and label = 'Visitor' and hits is null order by id desc offset 1000);
  end if;
  return v_read;
end $$;

create function public.judge_mark(p_page uuid, p_word int, p_real boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.pages where id = p_page and not is_demo
                 and owner_hash = private.header_hash('x-owner-key')) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  insert into public.verdicts values (p_page, p_word, p_real)
  on conflict (page_id, word) do update set is_real = excluded.is_real;
end $$;

create function public.delete_page(p_page uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.pages where id = p_page and not is_demo and owner_hash = private.header_hash('x-owner-key');
  if not found then raise exception 'not_owner' using errcode = '42501'; end if;
end $$;

-- How many have handed in: says nothing about what they marked.
create function public.sealed_count(p_page uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.reads r join public.pages p on p.id = r.page_id
  where p.id = p_page and p.page_hash = private.header_hash('x-page-key')
$$;

-- Two people who both skim agree on the easy mistakes, and that looks like proof. So the sample does not pair visitors with
-- each other: everyone is paired with the same recorded, careful reader.
create function public.sample_partner(p_page uuid) returns table (label text, words int[], sealed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.label, array(select m.word from public.marks m where m.read_id = r.id order by 1), r.sealed_at
  from public.reads r join public.pages p on p.id = r.page_id and p.is_demo
  where r.page_id = p_page and r.label <> 'Visitor' and p_page in (select private.pages_open_to_me())
  order by r.id limit 1
$$;

-- How the estimate has done on the sample so far: each visitor paired with the recorded reader.
create function public.sample_pairs(p_page uuid) returns table (found int, shared int, hidden int)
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

-- What share of visitors caught each planted mistake.
create function public.sample_tally(p_page uuid) returns table (n int, readers bigint, total bigint)
language sql stable security definer set search_path = '' as $$
  with e as (select hits from public.reads
             where page_id = p_page and label = 'Visitor' and cardinality(hits) >= 2
               and p_page in (select private.pages_open_to_me()))
  select a.n, count(*) filter (where a.n = any (e.hits)), count(*)
  from public.answers a cross join e where a.page_id = p_page group by a.n
$$;

revoke execute on function public.create_page(text, text), public.seal_marks(uuid, text, int[], int),
  public.judge_mark(uuid, int, boolean), public.delete_page(uuid), public.sealed_count(uuid),
  public.sample_partner(uuid), public.sample_pairs(uuid), public.sample_tally(uuid) from public;
grant execute on function public.create_page(text, text), public.seal_marks(uuid, text, int[], int),
  public.judge_mark(uuid, int, boolean), public.delete_page(uuid), public.sealed_count(uuid),
  public.sample_partner(uuid), public.sample_pairs(uuid), public.sample_tally(uuid) to anon;
