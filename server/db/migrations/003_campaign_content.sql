ALTER TABLE quests
  ADD COLUMN is_gm_only BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE npcs
  ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE inventory_items
  ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE calendar_events
  ADD COLUMN description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 2000),
  ADD COLUMN is_gm_only BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX quest_npcs_npc ON quest_npcs (npc_id);
