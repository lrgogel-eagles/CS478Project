ALTER TABLE campaigns
  ADD COLUMN game_system TEXT NOT NULL DEFAULT '' CHECK (length(game_system) <= 60);
