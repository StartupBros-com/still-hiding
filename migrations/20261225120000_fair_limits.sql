-- A refused call must not use up the allowance everyone shares, so count first and record only what is allowed.
create or replace function private.allowed(p_action text, mine int, everyone int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_client text := private.client();
begin
  delete from private.recent where at < now() - interval '1 hour';
  if v_client <> 'unknown' and (select count(*) from private.recent where action = p_action and client = v_client) >= mine then
    return false;
  end if;
  if (select count(*) from private.recent where action = p_action) >= everyone then return false; end if;
  insert into private.recent (client, action) values (v_client, p_action);
  return true;
end $$;

-- Expired pages are cleared on every hand-in, so finding them has to be cheap.
create index pages_expires_idx on public.pages (expires_at) where not is_demo;

-- The free database holds 1 GB. Stop at 20,000 live pages rather than fill it.
create function private.room_for_pages() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.pages where not is_demo) >= 20000 then raise exception 'too_many_pages'; end if;
  return new;
end $$;
revoke execute on function private.room_for_pages() from public;
create trigger room_for_pages before insert on public.pages
  for each row when (not new.is_demo) execute function private.room_for_pages();
