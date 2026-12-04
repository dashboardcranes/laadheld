CREATE TABLE analytics_hourly (
  hour TEXT NOT NULL,
  metric TEXT NOT NULL,
  dimension TEXT NOT NULL,
  hits INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (hour, metric, dimension)
) WITHOUT ROWID;
