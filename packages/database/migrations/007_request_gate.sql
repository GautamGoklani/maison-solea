-- Counts an attempt against a limit and finds the host session, together.
create or replace function admit(path text, lasts interval, session_hash text,
  out hits int, out tenant text, out email text) language plpgsql as $$
begin
  if path is not null then
    insert into limits as l values(path,1,now()+lasts)
    on conflict(key) do update set
      hits=case when l.expires<now() then 1 else l.hits+1 end,
      expires=case when l.expires<now() then now()+lasts else l.expires end
    returning l.hits into admit.hits;
  end if;
  select s.tenant,s.email into admit.tenant,admit.email from sessions s
  where s.hash=session_hash and s.expires>now();
end $$;
