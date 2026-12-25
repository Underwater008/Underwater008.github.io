-- ============================================================
-- Woulder's chat on the homepage: who asked how much today
-- One row per question let through, and never the question itself.
-- Safe to run twice.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.woulder_usage (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  visitor   TEXT NOT NULL,                       -- salted hash of the IP, a new one every day
  asked_at  TIMESTAMPTZ NOT NULL
);

-- No policies: only the Edge Function (service role) gets in. It needs no right on the sequence.
ALTER TABLE public.woulder_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.woulder_usage FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.woulder_usage_id_seq FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.woulder_usage TO service_role;

-- May this visitor ask one more question? Counts it if so. Days are UTC.
--   {"allowed": true,  "remaining": 19}                          questions left today
--   {"allowed": false, "reason": "minute", "retry_after": 42}    or "day", or "site"; seconds
CREATE OR REPLACE FUNCTION public.woulder_take(
  who           TEXT,
  per_minute    INTEGER,
  per_day       INTEGER,
  site_per_day  INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
STRICT  -- a missing limit must not mean no limit
SET search_path = ''
AS $$
DECLARE
  moment       TIMESTAMPTZ;
  today        TIMESTAMPTZ;
  mine         INTEGER;   -- this visitor's questions today
  everyones    INTEGER;   -- the whole site's
  lately       INTEGER;   -- this visitor's, in the last minute
  first_lately TIMESTAMPTZ;
BEGIN
  -- One at a time: two questions at once must not both take the last place
  LOCK TABLE public.woulder_usage IN SHARE ROW EXCLUSIVE MODE;
  moment := clock_timestamp();
  today := date_trunc('day', moment, 'UTC');

  DELETE FROM public.woulder_usage WHERE asked_at < today;

  SELECT
    count(*) FILTER (WHERE visitor = who),
    count(*),
    count(*) FILTER (WHERE visitor = who AND asked_at > moment - INTERVAL '1 minute'),
    min(asked_at) FILTER (WHERE visitor = who AND asked_at > moment - INTERVAL '1 minute')
  INTO mine, everyones, lately, first_lately
  FROM public.woulder_usage;

  IF mine >= per_day OR everyones >= site_per_day THEN
    RETURN jsonb_build_object(
      'allowed', FALSE,
      'reason', CASE WHEN mine >= per_day THEN 'day' ELSE 'site' END,
      'retry_after', ceil(extract(epoch FROM today + INTERVAL '24 hours' - moment))
    );
  END IF;

  IF lately >= per_minute THEN
    RETURN jsonb_build_object(
      'allowed', FALSE,
      'reason', 'minute',
      'retry_after', ceil(extract(epoch FROM coalesce(first_lately, moment) + INTERVAL '1 minute' - moment))
    );
  END IF;

  INSERT INTO public.woulder_usage (visitor, asked_at) VALUES (who, moment);
  RETURN jsonb_build_object(
    'allowed', TRUE,
    'remaining', least(per_day - mine, site_per_day - everyones) - 1
  );
END;
$$;

-- Functions are open to everyone by default
REVOKE ALL ON FUNCTION public.woulder_take(TEXT, INTEGER, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.woulder_take(TEXT, INTEGER, INTEGER, INTEGER) TO service_role;
