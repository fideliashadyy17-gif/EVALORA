-- Enforce server-side upload limits on the only public bucket that had none.
--
-- `org-logos` is world-readable and previously had file_size_limit = NULL and
-- allowed_mime_types = NULL. Every application writer already enforces exactly
-- these rules (src/app/admin/actions/orgs.ts, src/app/dashboard/settings/page.tsx
-- and src/components/LogoUpload.tsx: PNG/JPEG/WebP, <= 2 MiB), and the bucket
-- holds zero pre-existing incompatible objects, so making the storage layer
-- enforce them cannot reject any legitimate upload. It stops direct API abuse
-- of the public bucket (oversized objects, HTML/SVG or arbitrary content types).

begin;

update storage.buckets
set file_size_limit = 2097152,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
where id = 'org-logos';

commit;
