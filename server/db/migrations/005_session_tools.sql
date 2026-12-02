CREATE TYPE session_status AS ENUM ('LOBBY', 'ACTIVE', 'ENDED');

ALTER TABLE campaigns
  ADD COLUMN session_status session_status NOT NULL DEFAULT 'LOBBY',
  ADD COLUMN session_number INTEGER NOT NULL DEFAULT 0 CHECK (session_number BETWEEN 0 AND 9999);

ALTER TABLE memberships
  ADD COLUMN is_ready BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE activity (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns (id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (length(kind) BETWEEN 1 AND 20),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 300),
  is_gm_only BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX activity_campaign ON activity (campaign_id, created_at DESC, id DESC);
