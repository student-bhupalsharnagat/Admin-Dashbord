-- ====================================================================
-- 015: Fast Indexed Lookups & Pagination Indexes for Auth & Clients
-- ====================================================================

ALTER TABLE users ADD COLUMN IF NOT EXISTS client_code VARCHAR(64);
ALTER TABLE users ADD COLUMN IF NOT EXISTS hierarchy_id VARCHAR(64);
ALTER TABLE clients ADD COLUMN IF NOT EXISTS referral_code VARCHAR(64);
ALTER TABLE clients ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);

CREATE INDEX IF NOT EXISTS idx_users_lower_email ON users (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_lower_id ON users (LOWER(id));
CREATE INDEX IF NOT EXISTS idx_users_lower_hierarchy_id ON users (LOWER(hierarchy_id));
CREATE INDEX IF NOT EXISTS idx_users_lower_client_code ON users (LOWER(client_code));

CREATE INDEX IF NOT EXISTS idx_clients_lower_email ON clients (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_clients_lower_id ON clients (LOWER(id));
CREATE INDEX IF NOT EXISTS idx_clients_lower_client_code ON clients (LOWER(client_code));
CREATE INDEX IF NOT EXISTS idx_clients_created_at_desc ON clients (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_masters_lower_email ON masters (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_masters_lower_id ON masters (LOWER(id));
CREATE INDEX IF NOT EXISTS idx_masters_lower_code ON masters (LOWER(code));
CREATE INDEX IF NOT EXISTS idx_masters_lower_referral_code ON masters (LOWER(referral_code));

CREATE INDEX IF NOT EXISTS idx_brokers_lower_email ON brokers (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_brokers_lower_id ON brokers (LOWER(id));
CREATE INDEX IF NOT EXISTS idx_brokers_lower_code ON brokers (LOWER(code));
CREATE INDEX IF NOT EXISTS idx_brokers_lower_referral_code ON brokers (LOWER(referral_code));

CREATE INDEX IF NOT EXISTS idx_sub_brokers_lower_email ON sub_brokers (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_sub_brokers_lower_id ON sub_brokers (LOWER(id));
CREATE INDEX IF NOT EXISTS idx_sub_brokers_lower_code ON sub_brokers (LOWER(code));
CREATE INDEX IF NOT EXISTS idx_sub_brokers_lower_referral_code ON sub_brokers (LOWER(referral_code));
