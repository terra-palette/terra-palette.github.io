-- Step 23 / 25 forward-compatible database migration.
-- Safe to run while the existing site is live: old 5-key sync payloads continue working unchanged.
-- Before running on Neon (test branch first, then production):
--   1. Create a branch snapshot / verify point-in-time recovery.
--   2. Replace BOTH occurrences of 'https://identity.example.invalid' below with your exact TP_AUTH_ORIGIN
--      (scheme + host only, no path and no trailing slash).
--   3. Execute in a single transaction as the migration owner (e.g. neondb_owner).
BEGIN;

GRANT CREATE ON SCHEMA public TO tp19_book_owner;
SET LOCAL ROLE tp19_book_owner;

CREATE OR REPLACE FUNCTION public.tp19_book(p_delta jsonb)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $body$
DECLARE
  -- PostgREST sets this transaction-local value from the verified bearer token.
  -- This function accepts only the progress delta, never identity claims.
  claims jsonb := nullif(current_setting('request.jwt.claims',true),'')::jsonb;
  subject text := claims->>'sub';
  issuer CONSTANT text := 'https://identity.example.invalid';
  ident text;
  original jsonb;
  archive jsonb;
  merged jsonb;
  merged_multi jsonb;
  switches jsonb;
  incoming jsonb;
  incoming_multi jsonb;
  version_no integer;
  pins_clock integer;
  effects_clock integer;
  base_revision integer;
  field_name text;
  skipped text[] := '{}';
  empty_book CONSTANT jsonb := '{"format":"terra-progress-1","library":"demo","records":[],"settings":{"pins":true,"effects":true}}';
BEGIN
  IF (subject IS NOT NULL AND length(subject) BETWEEN 1 AND 256
      AND jsonb_typeof(claims->'sub')='string' AND claims->>'role'='authenticated'
      AND claims->>'iss' IN (issuer, issuer||'/neondb/auth')
      AND (claims->'emailVerified'='true'::jsonb OR
           (NOT claims ? 'emailVerified' AND claims->'email_verified'='true'::jsonb))
      AND jsonb_typeof(claims->'iat')='number' AND jsonb_typeof(claims->'exp')='number'
      AND (claims->>'exp')::numeric > extract(epoch from statement_timestamp())
  ) IS NOT TRUE THEN
    RETURN jsonb_build_object('failure','identity');
  END IF;
  -- Byte for byte compatible with cloud/books.js (UTF-8 issuer + NUL + sub).
  ident := encode(sha256(convert_to(issuer,'UTF8') || decode('00','hex') || convert_to(subject,'UTF8')),'hex');
  IF p_delta IS NULL OR p_delta='null'::jsonb THEN
    SELECT book,rev INTO archive,version_no FROM tp_progress.books
      WHERE owner_hash=ident AND library='demo';
    RETURN jsonb_build_object('uid',ident,'book',coalesce(archive,empty_book),'rev',coalesce(version_no,0));
  END IF;
  IF jsonb_typeof(p_delta)<>'object' OR octet_length(p_delta::text)>2097152 THEN
    RETURN '{"failure":"input"}'::jsonb;
  END IF;
  IF NOT p_delta ?& ARRAY['uid','rev','library','settings','records']
    OR p_delta - ARRAY['uid','rev','library','settings','records','multi'] <> '{}'::jsonb
    OR p_delta->'library'<>'"demo"'::jsonb OR jsonb_typeof(p_delta->'rev')<>'number'
    OR (p_delta->>'rev') !~ '^[0-9]{1,10}$'
    OR jsonb_typeof(p_delta->'records')<>'array'
    OR jsonb_typeof(p_delta->'settings')<>'object'
    OR (p_delta ? 'multi' AND jsonb_typeof(p_delta->'multi')<>'array') THEN
    RETURN '{"failure":"input"}'::jsonb;
  END IF;
  IF p_delta->'uid' IS DISTINCT FROM to_jsonb(ident) OR (p_delta->>'rev')::bigint>2147483647 THEN
    RETURN '{"failure":"conflict"}'::jsonb;
  END IF;
  base_revision := (p_delta->>'rev')::int;
  switches := p_delta->'settings';
  incoming := p_delta->'records';
  incoming_multi := CASE WHEN p_delta ? 'multi' THEN p_delta->'multi' ELSE '[]'::jsonb END;
  IF jsonb_array_length(incoming)>4096 OR jsonb_array_length(incoming_multi)>64
    OR switches - ARRAY['pins','effects']<>'{}'::jsonb
    OR EXISTS (SELECT FROM jsonb_each(switches) k WHERE jsonb_typeof(k.value)<>'boolean') THEN
    RETURN '{"failure":"input"}'::jsonb;
  END IF;
  IF EXISTS (SELECT FROM jsonb_array_elements(incoming) AS z(v)
     WHERE CASE WHEN jsonb_typeof(v)<>'array' THEN true ELSE
       jsonb_array_length(v)<>5 OR jsonb_typeof(v->0)<>'string' OR jsonb_typeof(v->1)<>'string'
       OR (v->>0) COLLATE "C" !~ '^[A-Za-z0-9_-]{1,96}$' OR (v->>1) COLLATE "C" !~ '^[A-Za-z0-9_-]{1,96}$'
       OR jsonb_typeof(v->2)<>'number' OR jsonb_typeof(v->3)<>'number'
       OR (v->>2) !~ '^[1-9][0-9]{0,12}$' OR (v->>3) !~ '^[1-9][0-9]{0,12}$'
       OR jsonb_typeof(v->4)<>'number'
       OR (v->>4) NOT IN ('1','3','4','5','7','9','11','13','15') END) THEN
    RETURN '{"failure":"input"}'::jsonb;
  END IF;
  IF EXISTS (SELECT FROM jsonb_array_elements(incoming) z(v)
              WHERE (v->>2)::bigint>(v->>3)::bigint OR (v->>3)::bigint>4102444800000)
     OR EXISTS (SELECT FROM jsonb_array_elements(incoming) z(v) GROUP BY v->>0,v->>1 HAVING count(*)>1) THEN
    RETURN '{"failure":"input"}'::jsonb;
  END IF;
  IF EXISTS (SELECT FROM jsonb_array_elements(incoming_multi) AS z(e)
     WHERE CASE WHEN jsonb_typeof(e)<>'array' THEN true ELSE
       jsonb_array_length(e)<>3
       OR jsonb_typeof(e->0)<>'number' OR (e->>0) !~ '^[1-9][0-9]{0,12}$'
       OR (e->>0)::bigint>4102444800000
       OR jsonb_typeof(e->1)<>'number' OR (e->>1) !~ '^[1-9][0-9]{0,3}$'
       OR (e->>1)::int NOT BETWEEN 2 AND 4096
       OR jsonb_typeof(e->2)<>'array'
       OR jsonb_array_length(e->2) NOT BETWEEN 2 AND 12
       OR jsonb_array_length(e->2)>(e->>1)::int
       OR EXISTS (SELECT FROM jsonb_array_elements(e->2) AS kk(k)
                  WHERE jsonb_typeof(k)<>'string' OR (k#>>'{}') COLLATE "C" !~ '^[A-Za-z0-9_-]{1,96}$')
       OR (SELECT count(DISTINCT k#>>'{}') FROM jsonb_array_elements(e->2) AS kk(k))<>jsonb_array_length(e->2)
     END) THEN
    RETURN '{"failure":"input"}'::jsonb;
  END IF;
  -- Lock only the requesting user's demo row. A read never creates one.
  IF base_revision=0 THEN
    INSERT INTO tp_progress.books(owner_hash,library,rev,pins_rev,effects_rev,book)
      VALUES (ident,'demo',0,0,0,empty_book) ON CONFLICT DO NOTHING;
  END IF;
  SELECT book, rev, pins_rev, effects_rev INTO original,version_no,pins_clock,effects_clock
    FROM tp_progress.books WHERE owner_hash=ident AND library='demo' FOR UPDATE;
  IF NOT FOUND OR base_revision>version_no THEN RETURN '{"failure":"conflict"}'::jsonb; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_array(a,b,f,l,flags) ORDER BY (a||'/'||b) COLLATE "C"),'[]'::jsonb)
    INTO merged FROM (
      SELECT v->>0 AS a,v->>1 AS b,min((v->>2)::bigint) AS f,max((v->>3)::bigint) AS l,
        bit_or((v->>4)::int) AS flags
      FROM jsonb_array_elements((original->'records')||incoming) z(v)
      GROUP BY v->>0,v->>1
    ) AS pairs;
  IF jsonb_array_length(merged)>4096 THEN RETURN '{"failure":"large"}'::jsonb; END IF;
  archive := jsonb_set(original,'{records}',merged);
  IF (original ? 'multi') OR jsonb_array_length(incoming_multi)>0 THEN
    SELECT coalesce(jsonb_agg(e ORDER BY at_ms DESC, sig COLLATE "C"),'[]'::jsonb)
      INTO merged_multi FROM (
        SELECT e, at_ms, sig FROM (
          SELECT DISTINCT ON (at_ms, sig COLLATE "C") e, at_ms, sig, total_n FROM (
            SELECT e, (e->>0)::bigint AS at_ms, (e->>1)::int AS total_n,
              (SELECT string_agg(x, ',' ORDER BY ord)
                 FROM jsonb_array_elements_text(e->2) WITH ORDINALITY AS t(x, ord)) AS sig
            FROM jsonb_array_elements(coalesce(original->'multi','[]'::jsonb)||incoming_multi) z(e)
          ) raw
          ORDER BY at_ms DESC, sig COLLATE "C", total_n DESC
        ) dedup
        ORDER BY at_ms DESC, sig COLLATE "C"
        LIMIT 64
      ) top64;
    IF jsonb_array_length(merged_multi)>0 THEN
      archive := jsonb_set(archive,'{multi}',merged_multi);
    ELSE
      archive := archive - 'multi';
    END IF;
  END IF;
  FOREACH field_name IN ARRAY ARRAY['pins','effects'] LOOP
    IF NOT switches ? field_name OR switches->field_name=original->'settings'->field_name THEN CONTINUE; END IF;
    IF (CASE WHEN field_name='pins' THEN pins_clock ELSE effects_clock END)>base_revision THEN
      skipped := array_append(skipped,field_name);
    ELSE
      archive := jsonb_set(archive,ARRAY['settings',field_name],switches->field_name);
      IF field_name='pins' THEN pins_clock := version_no+1; ELSE effects_clock := version_no+1; END IF;
    END IF;
  END LOOP;
  IF archive IS DISTINCT FROM original THEN
    version_no := version_no+1;
    UPDATE tp_progress.books SET book=archive, rev=version_no,pins_rev=pins_clock,effects_rev=effects_clock
      WHERE owner_hash=ident AND library='demo';
  END IF;
  RETURN jsonb_build_object('uid',ident,'rev',version_no,'book',archive,'conflicts',skipped);
END
$body$;

REVOKE ALL ON FUNCTION public.tp19_book(jsonb) FROM PUBLIC,anonymous,authenticated;
GRANT EXECUTE ON FUNCTION public.tp19_book(jsonb) TO authenticated;
RESET ROLE;
REVOKE CREATE ON SCHEMA public FROM tp19_book_owner;

-- Narrowly scoped erasure RPC: owned by a dedicated role with SELECT and DELETE only.
-- Keeps tp19_book_owner without DELETE privilege.
CREATE OR REPLACE FUNCTION public.tp25_erase()
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $body$
DECLARE
  claims jsonb := nullif(current_setting('request.jwt.claims',true),'')::jsonb;
  subject text := claims->>'sub';
  issuer CONSTANT text := 'https://identity.example.invalid';
  ident text;
  removed integer;
BEGIN
  IF (subject IS NOT NULL AND length(subject) BETWEEN 1 AND 256
      AND jsonb_typeof(claims->'sub')='string' AND claims->>'role'='authenticated'
      AND claims->>'iss' IN (issuer, issuer||'/neondb/auth')
      AND (claims->'emailVerified'='true'::jsonb OR
           (NOT claims ? 'emailVerified' AND claims->'email_verified'='true'::jsonb))
      AND jsonb_typeof(claims->'iat')='number' AND jsonb_typeof(claims->'exp')='number'
      AND (claims->>'exp')::numeric > extract(epoch from statement_timestamp())
  ) IS NOT TRUE THEN
    RETURN jsonb_build_object('failure','identity');
  END IF;
  -- Byte for byte compatible with cloud/books.js (UTF-8 issuer + NUL + sub).
  ident := encode(sha256(convert_to(issuer,'UTF8') || decode('00','hex') || convert_to(subject,'UTF8')),'hex');
  DELETE FROM tp_progress.books WHERE owner_hash=ident;
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN jsonb_build_object('uid',ident,'erased',removed);
END
$body$;

REVOKE ALL ON FUNCTION public.tp25_erase() FROM PUBLIC,anonymous,authenticated;
SET LOCAL createrole_self_grant = 'set';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tp25_erase_owner') THEN
    CREATE ROLE tp25_erase_owner NOLOGIN NOINHERIT NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;
GRANT USAGE ON SCHEMA tp_progress TO tp25_erase_owner;
GRANT SELECT, DELETE ON tp_progress.books TO tp25_erase_owner;
GRANT CREATE ON SCHEMA public TO tp25_erase_owner;
GRANT EXECUTE ON FUNCTION public.tp25_erase() TO authenticated;
ALTER FUNCTION public.tp25_erase() OWNER TO tp25_erase_owner;
REVOKE CREATE ON SCHEMA public FROM tp25_erase_owner;
NOTIFY pgrst, 'reload schema';

COMMIT;
