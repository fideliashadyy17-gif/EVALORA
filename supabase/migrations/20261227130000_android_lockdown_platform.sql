-- Allow the Android EVALORA Lockdown APK to request and consume the same
-- one-time Ed25519 challenge protocol as the Windows Secure Browser.
-- The policy's platform allow-list lives in lockdown/policy.json.
alter table public.exam_lockdown_challenges
  drop constraint if exists exam_lockdown_challenges_platform_check;

alter table public.exam_lockdown_challenges
  add constraint exam_lockdown_challenges_platform_check
  check (platform = any (array['win32', 'darwin', 'linux', 'android']::text[]));
