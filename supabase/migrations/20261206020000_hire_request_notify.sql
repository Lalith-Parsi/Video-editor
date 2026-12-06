-- Hire request notifications: lets the hirer's server action look up the editor's email
-- (which is otherwise unreadable through the API) right after sending a request, so the
-- app can email the editor. Only the hirer of that request, and only for 10 minutes.

create function public.hire_request_editor_email(request_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.email::text
  from public.hire_requests hr
  join auth.users u on u.id = hr.editor_id
  where hr.id = request_id
    and hr.hirer_id = (select auth.uid())
    and hr.created_at > now() - interval '10 minutes';
$$;

revoke all on function public.hire_request_editor_email(uuid) from public, anon;
grant execute on function public.hire_request_editor_email(uuid) to authenticated;
