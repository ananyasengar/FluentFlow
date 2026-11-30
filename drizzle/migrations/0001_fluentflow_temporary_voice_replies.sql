CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE TABLE public.fluentflow_media (id text PRIMARY KEY, owner_key text NOT NULL, encrypted_audio text NOT NULL, expires_at timestamptz NOT NULL);
GRANT ALL ON public.fluentflow_media TO service_role;
ALTER TABLE public.fluentflow_media ENABLE ROW LEVEL SECURITY;
CREATE INDEX fluentflow_media_owner ON public.fluentflow_media(owner_key);
CREATE OR REPLACE FUNCTION public.consume_fluentflow_media(media_id text) RETURNS TABLE(encrypted_audio text) LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ DELETE FROM public.fluentflow_media WHERE id = media_id AND expires_at > now() RETURNING encrypted_audio $$;
REVOKE ALL ON FUNCTION public.consume_fluentflow_media(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_fluentflow_media(text) TO service_role;
SELECT cron.schedule('fluentflow-expired-replies', '0 * * * *', $$DELETE FROM public.fluentflow_media WHERE expires_at < now(); DELETE FROM public.fluentflow_deliveries WHERE received_at < now() - interval '1 day';$$);