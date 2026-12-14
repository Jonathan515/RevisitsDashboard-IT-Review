CREATE TABLE department_reporting (
  department TEXT NOT NULL CHECK (department IN ('resale','revisits')),
  date TEXT NOT NULL,
  rep TEXT NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (department,date,rep)
);
