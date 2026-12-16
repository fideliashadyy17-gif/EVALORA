-- Live Class recordings bucket: server-only storage access.
--
-- The tenant entitlement policies on storage.objects grant INSERT/UPDATE to
-- authenticated for every bucket outside [question-media, student-imports].
-- The recordings bucket must be writable ONLY by the service role (LiveKit
-- Egress uploads arrive server-side with S3 credentials; playback mints
-- short-lived signed URLs through the service role after an attendance
-- check). A RESTRICTIVE policy ANDs with those permissive grants, so client
-- roles (anon/authenticated) lose ALL access to this bucket while every
-- other bucket keeps its existing behaviour untouched.
--
-- Verified after apply: client roles have zero SELECT/INSERT/UPDATE/DELETE
-- on live-class-recordings objects; service_role (BYPASSRLS) unaffected.

create policy "live_class_recordings_client_deny"
on storage.objects as restrictive
for all
to anon, authenticated
using (bucket_id <> 'live-class-recordings')
with check (bucket_id <> 'live-class-recordings');
