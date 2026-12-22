-- Daily aggregates retain the existing fixed metric and route categories only.
CREATE TABLE IF NOT EXISTS analytics_daily (
  day TEXT NOT NULL,
  metric TEXT NOT NULL,
  dimension TEXT NOT NULL,
  hits INTEGER NOT NULL,
  PRIMARY KEY (day, metric, dimension)
) WITHOUT ROWID;
