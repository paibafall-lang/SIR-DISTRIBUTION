SET NAMES utf8mb4;
USE sir;
CREATE TABLE principals (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(96) NOT NULL UNIQUE,
  zone VARCHAR(32) NOT NULL,
  capability ENUM('submit','review') NOT NULL,
  token_hash BINARY(32) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE interventions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  owner_id BIGINT UNSIGNED NOT NULL,
  client_uuid CHAR(36) NOT NULL,
  number VARCHAR(40) UNIQUE,
  zone VARCHAR(32) NOT NULL,
  state ENUM('Transmise','En validation','À corriger','Validée','Archivée') NOT NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  answers JSON NOT NULL,
  files JSON NOT NULL,
  created_at DATETIME(6) DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE (owner_id,client_uuid),
  FOREIGN KEY (owner_id) REFERENCES principals(id),
  INDEX review_queue (zone,state,id),
  INDEX owner_list (owner_id,id)
);
CREATE TABLE events (
  report_id BIGINT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL,
  actor BIGINT UNSIGNED NOT NULL,
  state VARCHAR(32) NOT NULL,
  comment_text TEXT NOT NULL,
  request_hash CHAR(64) NOT NULL,
  snapshot JSON,
  happened_at DATETIME(6) DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY(report_id,version),
  FOREIGN KEY(report_id) REFERENCES interventions(id),
  FOREIGN KEY(actor) REFERENCES principals(id)
);
CREATE TABLE file_chunks (
  report_id BIGINT UNSIGNED NOT NULL,
  revision INT UNSIGNED NOT NULL,
  position_no TINYINT UNSIGNED NOT NULL,
  chunk_no INT UNSIGNED NOT NULL,
  content MEDIUMBLOB NOT NULL,
  PRIMARY KEY(report_id,revision,position_no,chunk_no),
  FOREIGN KEY(report_id,revision) REFERENCES events(report_id,version)
);
