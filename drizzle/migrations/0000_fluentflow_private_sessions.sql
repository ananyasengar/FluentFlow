CREATE TABLE public.fluentflow_sessions (owner_key text PRIMARY KEY, encrypted_state text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.fluentflow_sessions TO service_role;
ALTER TABLE public.fluentflow_sessions ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.fluentflow_deliveries (delivery_id text PRIMARY KEY, owner_key text NOT NULL, state text NOT NULL DEFAULT 'processing', received_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.fluentflow_deliveries TO service_role;
ALTER TABLE public.fluentflow_deliveries ENABLE ROW LEVEL SECURITY;
CREATE INDEX fluentflow_delivery_owner ON public.fluentflow_deliveries(owner_key);