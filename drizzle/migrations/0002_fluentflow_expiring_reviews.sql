CREATE TABLE public.fluentflow_reviews (owner_key text PRIMARY KEY, encrypted_review text NOT NULL, expires_at timestamptz NOT NULL);
GRANT ALL ON public.fluentflow_reviews TO service_role;
ALTER TABLE public.fluentflow_reviews ENABLE ROW LEVEL SECURITY;
SELECT cron.schedule('fluentflow-expired-replies', '0 * * * *', $$DELETE FROM public.fluentflow_media WHERE expires_at < now(); DELETE FROM public.fluentflow_reviews WHERE expires_at < now(); DELETE FROM public.fluentflow_deliveries WHERE received_at < now() - interval '1 day';$$);