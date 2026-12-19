-- Run once as migration owner. Grant membership to a separate runtime login.
BEGIN;
CREATE ROLE tp_progress_writer NOLOGIN;
CREATE SCHEMA tp_progress;
REVOKE ALL ON SCHEMA tp_progress FROM PUBLIC;
CREATE TABLE tp_progress.books (
  owner_hash text NOT NULL CHECK (owner_hash ~ '^[0-9a-f]{64}$'),
  library text NOT NULL CHECK (library IN ('demo','local')),
  rev integer NOT NULL DEFAULT 0 CHECK (rev >= 0),
  pins_rev integer NOT NULL DEFAULT 0 CHECK (pins_rev BETWEEN 0 AND rev),
  effects_rev integer NOT NULL DEFAULT 0 CHECK (effects_rev BETWEEN 0 AND rev),
  book jsonb NOT NULL CHECK (book->>'library' = library AND book->>'format' = 'terra-progress-1'
    AND jsonb_typeof(book->'records') = 'array' AND jsonb_array_length(book->'records') <= 4096),
  PRIMARY KEY (owner_hash, library)
);
REVOKE ALL ON tp_progress.books FROM PUBLIC;
GRANT USAGE ON SCHEMA tp_progress TO tp_progress_writer;
GRANT SELECT, INSERT, UPDATE (book, rev, pins_rev, effects_rev)
  ON tp_progress.books TO tp_progress_writer;
COMMIT;
