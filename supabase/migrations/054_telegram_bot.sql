-- 054: Telegram bot — link a Kronus admin/client account to a Telegram chat.
--
-- Flow: the signed-in user taps "Connect Telegram" in the web app, which calls
-- create_telegram_link_code() and opens t.me/<bot>?start=<code>. Telegram then
-- sends "/start <code>" to the telegram-bot edge function, which (as
-- service_role) swaps the one-time code for a telegram_links row.
--
-- Guards are deliberately NOT linkable: clock-in/out stays in the app, where
-- the geofence/NFC checks run. A chat message proves nothing about location.
--
-- ⚠️ Paste into the Supabase SQL editor — never `db push`.

CREATE TABLE IF NOT EXISTS public.telegram_links (
  chat_id bigint PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  telegram_username text,
  -- The assistant's pending follow-up ("Which site?") between two messages.
  pending jsonb,
  linked_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.telegram_link_codes (
  code text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS telegram_link_codes_user_idx ON public.telegram_link_codes (user_id);

ALTER TABLE public.telegram_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_link_codes ENABLE ROW LEVEL SECURITY;

-- Users see and can remove their own link (web "Disconnect"). Inserts and
-- updates only happen in the edge function (service_role bypasses RLS).
DROP POLICY IF EXISTS "Users read own telegram link" ON public.telegram_links;
CREATE POLICY "Users read own telegram link"
  ON public.telegram_links FOR SELECT
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users delete own telegram link" ON public.telegram_links;
CREATE POLICY "Users delete own telegram link"
  ON public.telegram_links FOR DELETE
  USING (user_id = auth.uid());

-- telegram_link_codes: no policies at all → invisible to anon/authenticated.

-- One-time link code, valid 15 minutes. Replaces any earlier unused code.
CREATE OR REPLACE FUNCTION public.create_telegram_link_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_active boolean;
  v_code text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  SELECT role, COALESCE(active, true) INTO v_role, v_active
  FROM profiles WHERE id = auth.uid();

  IF COALESCE(v_role, '') NOT IN ('admin', 'super_admin', 'client') THEN
    RAISE EXCEPTION 'Telegram is available to admins and clients only';
  END IF;
  IF NOT v_active AND v_role <> 'super_admin' THEN
    RAISE EXCEPTION 'Account inactive';
  END IF;

  DELETE FROM telegram_link_codes WHERE user_id = auth.uid() OR expires_at < now();

  -- 32 hex chars; fits Telegram's /start payload alphabet [A-Za-z0-9_-].
  v_code := replace(gen_random_uuid()::text, '-', '');
  INSERT INTO telegram_link_codes (code, user_id, expires_at)
  VALUES (v_code, auth.uid(), now() + interval '15 minutes');

  RETURN v_code;
END;
$$;

REVOKE ALL ON FUNCTION public.create_telegram_link_code() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_telegram_link_code() TO authenticated;
