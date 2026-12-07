-- Admins can change held_for_review (and review requests) through the API.
create or replace function public.guard_hire_request_update() returns trigger
language plpgsql as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  -- admins may release or keep held requests (their review queue)
  if public.is_admin() then
    return new;
  end if;
  if (new.hirer_id, new.editor_id, new.package, new.description, new.budget_cents,
      new.deadline, new.message, new.footage_url, new.created_at, new.discipline,
      new.target_kind, new.project_scope, new.services_needed, new.budget_max_cents, new.timeline,
      new.held_for_review)
     is distinct from
     (old.hirer_id, old.editor_id, old.package, old.description, old.budget_cents,
      old.deadline, old.message, old.footage_url, old.created_at, old.discipline,
      old.target_kind, old.project_scope, old.services_needed, old.budget_max_cents, old.timeline,
      old.held_for_review) then
    raise exception 'Only the status or reply of a hire request can change' using errcode = '42501';
  end if;
  if (new.reply, new.replied_at) is distinct from (old.reply, old.replied_at)
     and auth.uid() is distinct from old.editor_id then
    raise exception 'Only the recipient can reply' using errcode = '42501';
  end if;
  if new.status is distinct from old.status then
    if old.status <> 'new' then
      raise exception 'This request has already been answered' using errcode = '42501';
    end if;
    if auth.uid() = old.editor_id and new.status in ('accepted', 'declined') then
      return new;
    end if;
    if auth.uid() = old.hirer_id and new.status = 'withdrawn' then
      return new;
    end if;
    raise exception 'That status change is not allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;
