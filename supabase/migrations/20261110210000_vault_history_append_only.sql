-- Password history is append-only: a sealed old password is never edited, only added or removed.
--
-- vault_history had update granted to authenticated, but the client never updates it. Dropping the
-- privilege makes that a rule of the database. Delete stays for "delete forever" cascades and
-- owner cleanup.


revoke update on public.vault_history from authenticated;

