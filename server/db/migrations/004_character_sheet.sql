ALTER TABLE characters
  ADD COLUMN background TEXT NOT NULL DEFAULT '' CHECK (length(background) <= 60),
  ADD COLUMN alignment TEXT NOT NULL DEFAULT '' CHECK (length(alignment) <= 30),
  ADD COLUMN armor_class INTEGER NOT NULL DEFAULT 10 CHECK (armor_class BETWEEN 0 AND 50),
  ADD COLUMN speed INTEGER NOT NULL DEFAULT 30 CHECK (speed BETWEEN 0 AND 200),
  ADD COLUMN max_hit_points INTEGER NOT NULL DEFAULT 0 CHECK (max_hit_points BETWEEN 0 AND 9999),
  ADD COLUMN temp_hit_points INTEGER NOT NULL DEFAULT 0 CHECK (temp_hit_points BETWEEN 0 AND 9999),
  ADD COLUMN features TEXT NOT NULL DEFAULT '' CHECK (length(features) <= 5000),
  ADD COLUMN description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 5000);

CREATE TABLE character_portraits (
  character_id INTEGER PRIMARY KEY REFERENCES characters (id) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp')),
  image BYTEA NOT NULL CHECK (octet_length(image) BETWEEN 1 AND 1048576),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
