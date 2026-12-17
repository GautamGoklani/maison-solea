-- Passwords are hashed here rather than in the API, which has only a few milliseconds of CPU per request.
create extension if not exists pgcrypto;
-- Only demo workspaces ever held an account with the earlier hash.
update bookings b set account=null from accounts a
where b.tenant=a.tenant and b.account=a.id and a.tenant!='main' and a.password not like '$2%';
delete from accounts where tenant!='main' and password not like '$2%';
