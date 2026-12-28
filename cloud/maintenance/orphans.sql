-- Read-only maintenance query: list progress rows whose owner_hash has no active Neon Auth user.
-- Replace 'https://identity.example.invalid' with your exact TP_AUTH_ORIGIN before running in Neon SQL Editor.
-- Review the output carefully before taking any manual cleanup action.
WITH auth_owners AS (
  SELECT encode(
    sha256(convert_to('https://identity.example.invalid', 'UTF8') || decode('00', 'hex') || convert_to(id::text, 'UTF8')),
    'hex'
  ) AS owner_hash
  FROM neon_auth.users_sync
  WHERE deleted_at IS NULL
)
SELECT
  b.owner_hash,
  b.library,
  b.rev,
  jsonb_array_length(b.book->'records') AS record_count,
  octet_length(b.book::text) AS approx_bytes
FROM tp_progress.books b
LEFT JOIN auth_owners a ON a.owner_hash = b.owner_hash
WHERE a.owner_hash IS NULL
ORDER BY b.rev DESC, b.owner_hash;
