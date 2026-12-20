-- Controlled production batch deletion (Option A) is recorded in the audit
-- log with its own action. Same statement-of-record pattern as every other
-- certificate action: the constraint IS the schema, so it grows by exactly
-- one value and nothing else changes.
alter table public.certificate_audit_events
  drop constraint certificate_audit_events_action_check;

alter table public.certificate_audit_events
  add constraint certificate_audit_events_action_check
  check (action in (
    'settings_updated',
    'template_saved',
    'template_deleted',
    'batch_prepared',
    'batch_completed',
    'certificates_generated',
    'photo_attached',
    'issued',
    'printed',
    'reprint',
    'revoke',
    'reissue',
    'public_download',
    'public_download_denied',
    'batch_deleted'
  ));

comment on constraint certificate_audit_events_action_check on public.certificate_audit_events is
  'Certificate audit actions, including batch_deleted for controlled Super Admin batch removal.';
