CREATE TABLE shared_reporting (
  date TEXT NOT NULL,
  rep TEXT NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (date, rep)
);
