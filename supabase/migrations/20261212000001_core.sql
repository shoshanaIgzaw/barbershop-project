-- Barber Academy, stage 1: users, roles, invite-only signup, parental consent, audit log.
-- Spec: 3 (roles), 5.9 (minors), 6 (data model), 16.1 and 16.12 (signup, login).
-- Pattern: reads go through row-level security; writes go only through the functions below,
-- which check permission and write the audit log. Names starting with "_" are internal.

create extension if not exists pgcrypto;

create type public.user_role as enum ('student', 'barber', 'admin', 'support');
create type public.account_status as enum ('pending_parent', 'consent_revoked', 'active', 'suspended', 'removed');

-- ---------------------------------------------------------------- tables
create table public.app_settings (
  key   text primary key,
  value text not null
);
insert into public.app_settings values ('require_mfa', 'on');

-- The only person who may sign up without an invite. Set once from the SQL Editor:
--   insert into public.admin_bootstrap values ('you@example.com');
create table public.admin_bootstrap (
  email text primary key check (email = lower(email))
);

create table public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  full_name         text not null check (char_length(full_name) between 2 and 120),
  email             text not null,
  role              public.user_role not null,
  status            public.account_status not null default 'active',
  status_reason     text,
  locale            text not null default 'he' check (locale in ('he', 'en')),
  birth_date        date,
  terms_accepted_at timestamptz,
  created_at        timestamptz not null default now(),
  check (role <> 'student' or birth_date is not null)
);

create table public.invites (
  id         uuid primary key default gen_random_uuid(),
  token      text not null unique default encode(gen_random_bytes(18), 'hex'),
  created_by uuid not null references public.profiles (id) on delete cascade,
  role       public.user_role not null check (role <> 'admin'),
  label      text check (char_length(label) <= 120),
  max_uses   int check (max_uses > 0), -- null = unlimited
  use_count  int not null default 0,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index invites_created_by_idx on public.invites (created_by);

create table public.barber_students (
  barber_id  uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (barber_id, student_id)
);
create index barber_students_student_idx on public.barber_students (student_id);

create table public.parental_consents (
  id            uuid primary key default gen_random_uuid(),
  student_id    uuid not null references public.profiles (id) on delete cascade,
  parent_email  text not null,
  token_hash    text unique,         -- only a hash is kept; the link exists only in the parent's email
  token_expires timestamptz,
  sent_at       timestamptz,
  parent_name   text,
  signature     text,                -- PNG data URL of the drawn signature
  signed_at     timestamptz,
  revoked_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index parental_consents_student_idx on public.parental_consents (student_id);

-- Who, what, when, on which entity. No foreign key, so entries outlive deleted accounts.
create table public.audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  action      text not null,
  entity_type text not null,
  entity_id   text,
  data        jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);
create index audit_log_action_idx on public.audit_log (action, created_at desc);

create function public._audit_is_append_only() returns trigger language plpgsql as $$
begin raise exception 'audit_log_is_append_only'; end $$;
create trigger audit_log_no_change before update or delete on public.audit_log
for each row execute function public._audit_is_append_only();
create trigger audit_log_no_truncate before truncate on public.audit_log
for each statement execute function public._audit_is_append_only();

-- ---------------------------------------------------------------- helpers
create function public._fail(p_code text) returns void language plpgsql as $$
begin raise exception '%', p_code using errcode = 'P0001'; end $$;

create function public._audit(p_actor uuid, p_action text, p_type text, p_id text, p_data jsonb default '{}') returns void
language sql security definer set search_path = public as $$
  insert into public.audit_log (actor_id, action, entity_type, entity_id, data) values (p_actor, p_action, p_type, p_id, p_data);
$$;

create function public.age_on(p_birth date, p_day date default current_date) returns int
language sql stable as $$ select extract(year from age(p_day, p_birth))::int $$;

-- Staff need a second factor (16.12); its presence is read from the signed session token.
create function public.has_second_factor() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or exists (select 1 from public.app_settings where key = 'require_mfa' and value = 'off');
$$;

-- Active account with this role. Frozen accounts match nothing.
create function public.has_role(p_role public.user_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'active' and role = p_role)
     and (p_role = 'student' or public.has_second_factor());
$$;

create function public.is_linked(p_barber uuid, p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.barber_students where barber_id = p_barber and student_id = p_student)
     and auth.uid() in (p_barber, p_student);
$$;

create function public._has_consent(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.parental_consents
                 where student_id = p_student and signed_at is not null and revoked_at is null);
$$;

-- ---------------------------------------------------------------- signup (16.1, 5.9)
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta     jsonb := coalesce(new.raw_user_meta_data, '{}');
  v_token  text := nullif(meta ->> 'invite_token', '');
  v_name   text := coalesce(nullif(trim(meta ->> 'full_name'), ''), 'Admin');
  v_locale text := case when meta ->> 'locale' = 'en' then 'en' else 'he' end;
  v_parent text := nullif(lower(trim(meta ->> 'parent_email')), '');
  v_status public.account_status := 'active';
  v_birth  date;
  i        public.invites%rowtype;
begin
  if v_token is null then
    delete from public.admin_bootstrap where email = lower(new.email);
    if not found or exists (select 1 from public.profiles where role = 'admin') then
      perform public._fail('invite_required');
    end if;
    insert into public.profiles (id, full_name, email, role, locale) values (new.id, v_name, new.email, 'admin', v_locale);
    perform public._audit(new.id, 'user.first_admin', 'profile', new.id::text);
    return new;
  end if;

  select * into i from public.invites where token = v_token for update;
  if not found or i.revoked_at is not null
     or not exists (select 1 from public.profiles where id = i.created_by and status = 'active') then
    perform public._fail('invite_invalid');
  end if;
  if i.expires_at < now() then perform public._fail('invite_expired'); end if;
  if i.use_count >= i.max_uses then perform public._fail('invite_used'); end if;
  if meta ->> 'terms_accepted' is distinct from 'true' then perform public._fail('terms_required'); end if;

  if i.role = 'student' then
    begin
      v_birth := (meta ->> 'birth_date')::date;
    exception when others then
      v_birth := null;
    end;
    if v_birth is null or v_birth > current_date or v_birth < current_date - interval '120 years' then
      perform public._fail('birth_date_required');
    end if;
    if public.age_on(v_birth) < 18 then
      if v_parent is null or v_parent = lower(new.email) then perform public._fail('parent_email_required'); end if;
      v_status := 'pending_parent';
    end if;
  end if;

  insert into public.profiles (id, full_name, email, role, status, locale, birth_date, terms_accepted_at)
  values (new.id, v_name, new.email, i.role, v_status, v_locale, v_birth, now());
  update public.invites set use_count = use_count + 1 where id = i.id;
  if i.role = 'student' then
    insert into public.barber_students (barber_id, student_id) values (i.created_by, new.id);
  end if;
  if v_status = 'pending_parent' then
    insert into public.parental_consents (student_id, parent_email) values (new.id, v_parent);
  end if;
  perform public._audit(new.id, 'user.registered', 'profile', new.id::text,
    jsonb_build_object('invite_id', i.id, 'role', i.role, 'minor', v_status = 'pending_parent'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- invites
create function public.get_invite(p_token text)
returns table (inviter text, role public.user_role, label text, expires_at timestamptz, revoked boolean, max_uses int, use_count int)
language sql stable security definer set search_path = public as $$
  select p.full_name, i.role, i.label, i.expires_at, i.revoked_at is not null, i.max_uses, i.use_count
  from public.invites i join public.profiles p on p.id = i.created_by
  where i.token = p_token and p.status = 'active';
$$;

-- Barbers invite students; admins invite barbers and support.
create function public.create_invite(p_role public.user_role, p_label text, p_max_uses int, p_expires_at timestamptz) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not ((p_role = 'student' and public.has_role('barber'))
       or (p_role in ('barber', 'support') and public.has_role('admin'))) then
    perform public._fail('forbidden');
  end if;
  insert into public.invites (created_by, role, label, max_uses, expires_at)
  values (auth.uid(), p_role, nullif(trim(p_label), ''), p_max_uses, p_expires_at) returning id into v;
  perform public._audit(auth.uid(), 'invite.created', 'invite', v::text,
    jsonb_build_object('role', p_role, 'max_uses', p_max_uses, 'expires_at', p_expires_at));
  return v;
end $$;

create function public.revoke_invite(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.invites set revoked_at = now()
   where id = p_id and revoked_at is null and created_by = auth.uid()
     and (public.has_role('barber') or public.has_role('admin'));
  if not found then perform public._fail('forbidden'); end if;
  perform public._audit(auth.uid(), 'invite.revoked', 'invite', p_id::text);
end $$;

-- ---------------------------------------------------------------- parental consent (5.9)
create function public._hash(p_token text) returns text
language sql immutable as $$ select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex') $$;

-- Server only. Creates the link for the parent's email; a new link replaces the previous one.
create function public.issue_consent_link(p_student uuid)
returns table (token text, parent_email text, student_name text, locale text)
language plpgsql security definer set search_path = public as $$
declare
  c public.parental_consents%rowtype;
  v text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  select pc.* into c from public.parental_consents pc join public.profiles p on p.id = pc.student_id
   where pc.student_id = p_student and p.status = 'pending_parent' and pc.signed_at is null and pc.revoked_at is null
   order by pc.created_at desc limit 1 for update of pc;
  if not found then perform public._fail('consent_not_found'); end if;
  if c.sent_at > now() - interval '5 minutes' then perform public._fail('wait_before_resend'); end if;
  update public.parental_consents set token_hash = public._hash(v), token_expires = now() + interval '14 days', sent_at = now() where id = c.id;
  return query select v, c.parent_email, split_part(p.full_name, ' ', 1), p.locale from public.profiles p where p.id = p_student;
end $$;

create function public.get_consent(p_token text)
returns table (student_name text, signed boolean, revoked boolean, expired boolean)
language sql stable security definer set search_path = public as $$
  select split_part(p.full_name, ' ', 1), c.signed_at is not null, c.revoked_at is not null, c.signed_at is null and c.token_expires < now()
  from public.parental_consents c join public.profiles p on p.id = c.student_id
  where c.token_hash = public._hash(p_token);
$$;

create function public.sign_consent(p_token text, p_name text, p_signature text) returns void
language plpgsql security definer set search_path = public as $$
declare c public.parental_consents%rowtype;
begin
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 120 then perform public._fail('parent_name_required'); end if;
  if coalesce(p_signature, '') not like 'data:image/png;base64,%' or char_length(p_signature) > 400000 then
    perform public._fail('signature_required');
  end if;
  select * into c from public.parental_consents where token_hash = public._hash(p_token) for update;
  if not found then perform public._fail('consent_not_found'); end if;
  if c.revoked_at is not null then perform public._fail('consent_revoked'); end if;
  if c.signed_at is not null then return; end if;
  if c.token_expires < now() then perform public._fail('consent_expired'); end if;
  update public.parental_consents set parent_name = trim(p_name), signature = p_signature, signed_at = now() where id = c.id;
  update public.profiles set status = 'active', status_reason = null where id = c.student_id and status = 'pending_parent';
  perform public._audit(null, 'consent.signed', 'profile', c.student_id::text, jsonb_build_object('consent_id', c.id));
end $$;

create function public.revoke_consent(p_token text) returns void
language plpgsql security definer set search_path = public as $$
declare c public.parental_consents%rowtype;
begin
  select * into c from public.parental_consents where token_hash = public._hash(p_token) for update;
  if not found then perform public._fail('consent_not_found'); end if;
  if c.revoked_at is not null then return; end if;
  update public.parental_consents set revoked_at = now() where id = c.id;
  update public.profiles set status = 'consent_revoked' where id = c.student_id and status in ('active', 'pending_parent');
  perform public._audit(null, 'consent.revoked', 'profile', c.student_id::text, jsonb_build_object('consent_id', c.id));
end $$;

-- ---------------------------------------------------------------- admin (4.4). Personal details need a logged reason (section 3).
create function public.admin_list_users()
returns table (id uuid, full_name text, role public.user_role, status public.account_status, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role('admin') then perform public._fail('forbidden'); end if;
  return query select p.id, p.full_name, p.role, p.status, p.created_at from public.profiles p order by p.created_at desc;
end $$;

create function public.admin_view_user(p_user uuid, p_reason text)
returns table (email text, birth_date date, parent_email text, consent_signed_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('admin') then perform public._fail('forbidden'); end if;
  if char_length(trim(coalesce(p_reason, ''))) < 3 then perform public._fail('reason_required'); end if;
  perform public._audit(auth.uid(), 'user.details_viewed', 'profile', p_user::text, jsonb_build_object('reason', trim(p_reason)));
  return query select p.email, p.birth_date, c.parent_email, c.signed_at from public.profiles p
    left join lateral (select pc.parent_email, pc.signed_at from public.parental_consents pc
                       where pc.student_id = p.id order by pc.created_at desc limit 1) c on true
    where p.id = p_user;
end $$;

-- Returns the resulting status. A minor without valid consent goes back to waiting for the parent, never straight to active.
create function public.admin_set_status(p_user uuid, p_status public.account_status, p_reason text) returns public.account_status
language plpgsql security definer set search_path = public as $$
declare
  u     public.profiles%rowtype;
  v_new public.account_status := p_status;
begin
  if not public.has_role('admin') then perform public._fail('forbidden'); end if;
  if char_length(trim(coalesce(p_reason, ''))) < 3 then perform public._fail('reason_required'); end if;
  if p_user = auth.uid() then perform public._fail('cannot_change_self'); end if;
  if p_status not in ('active', 'suspended', 'removed') then perform public._fail('forbidden'); end if;
  select * into u from public.profiles where id = p_user for update;
  if not found then perform public._fail('not_found'); end if;

  if p_status = 'active' and u.role = 'student' and public.age_on(u.birth_date) < 18 and not public._has_consent(p_user) then
    v_new := 'pending_parent';
    if not exists (select 1 from public.parental_consents where student_id = p_user and signed_at is null and revoked_at is null) then
      insert into public.parental_consents (student_id, parent_email)
      select student_id, parent_email from public.parental_consents where student_id = p_user order by created_at desc limit 1;
    end if;
  end if;
  update public.profiles set status = v_new, status_reason = trim(p_reason) where id = p_user;
  perform public._audit(auth.uid(), 'user.status_changed', 'profile', p_user::text,
    jsonb_build_object('from', u.status, 'to', v_new, 'reason', trim(p_reason)));
  return v_new;
end $$;

-- ---------------------------------------------------------------- login protection (16.12). Server only; emails are stored hashed.
create function public.login_blocked(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select count(*) >= 5 from public.audit_log
  where action = 'auth.login_failed' and entity_id = public._hash(lower(p_email)) and created_at > now() - interval '15 minutes';
$$;

create function public.log_auth_event(p_action text, p_user uuid, p_email text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_action not in ('auth.login', 'auth.login_failed', 'auth.login_blocked', 'auth.logout_all', 'auth.password_changed') then
    perform public._fail('forbidden');
  end if;
  perform public._audit(p_user, p_action, 'auth', coalesce(p_user::text, public._hash(lower(p_email))));
end $$;

-- ---------------------------------------------------------------- access: closed by default, then an explicit list
do $$ declare t text; begin
  foreach t in array array['app_settings', 'admin_bootstrap', 'profiles', 'invites', 'barber_students', 'parental_consents', 'audit_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to service_role', t);
  end loop;
end $$;

grant select (id, full_name, email, role, status, locale, created_at) on public.profiles to authenticated;
grant update (full_name, locale) on public.profiles to authenticated;
grant select on public.invites, public.barber_students, public.audit_log to authenticated;

create policy profiles_own on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_my_students on public.profiles for select to authenticated
  using (role = 'student' and public.has_role('barber') and public.is_linked(auth.uid(), id));
create policy profiles_my_barber on public.profiles for select to authenticated
  using (role = 'barber' and public.has_role('student') and public.is_linked(id, auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid() and status = 'active') with check (id = auth.uid());
create policy invites_own on public.invites for select to authenticated
  using (created_by = auth.uid() and (public.has_role('barber') or public.has_role('admin')));
create policy barber_students_own on public.barber_students for select to authenticated
  using ((barber_id = auth.uid() and public.has_role('barber')) or (student_id = auth.uid() and public.has_role('student')));
create policy audit_log_admin on public.audit_log for select to authenticated using (public.has_role('admin'));

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.get_invite(text), public.get_consent(text), public.sign_consent(text, text, text), public.revoke_consent(text)
  to anon, authenticated;
grant execute on function public.has_role(public.user_role), public.is_linked(uuid, uuid),
  public.create_invite(public.user_role, text, int, timestamptz), public.revoke_invite(uuid),
  public.admin_list_users(), public.admin_view_user(uuid, text), public.admin_set_status(uuid, public.account_status, text)
  to authenticated;
