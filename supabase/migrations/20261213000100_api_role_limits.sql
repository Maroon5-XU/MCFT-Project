-- Limits for the API's database role, set on the role so they apply however it connects.
-- Supabase's transaction pooler (port 6543, the right choice for serverless hosting) does not
-- pass session settings through, so these cannot be sent as connection startup parameters.
--   statement_timeout: a runaway query cannot hold a connection the rest of the app needs.
--   idle_in_transaction_session_timeout: a crashed request cannot leave a transaction open.
alter role mcft_api set statement_timeout = '10s';
alter role mcft_api set idle_in_transaction_session_timeout = '30s';
