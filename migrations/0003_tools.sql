-- Per-account switch for the full toolset (Exercises, Machines, Volume, Rep max). NULL follows the role, 1 forces all tools, 0 forces the basic four screens.
ALTER TABLE users ADD COLUMN tools INTEGER;
