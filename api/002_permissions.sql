USE sir;
CREATE TABLE IF NOT EXISTS denied_operations (
  principal_id BIGINT UNSIGNED NOT NULL,
  operation VARCHAR(32) NOT NULL,
  PRIMARY KEY(principal_id, operation),
  FOREIGN KEY(principal_id) REFERENCES principals(id)
);
