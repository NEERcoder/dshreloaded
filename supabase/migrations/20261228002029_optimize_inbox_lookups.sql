-- Cache the session ID once per statement. Preserve the owner checks and grants in 006.
alter policy "Students read their own notifications" on public.student_notifications
  using ((select auth.uid()) = user_id);
alter policy "Students mark their own notifications read" on public.student_notifications
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Cover foreign key checks when a connection or profile is removed.
create index if not exists student_notifications_connection_idx
  on public.student_notifications(connection_id);
create index if not exists student_notifications_actor_idx
  on public.student_notifications(actor_user_id);
