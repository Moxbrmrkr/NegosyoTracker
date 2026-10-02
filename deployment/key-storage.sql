-- Apply to the NEW beta database, alongside the generated application schema.
-- The app account needs SELECT and INSERT here, not permission to create tables.
CREATE TABLE tb_data_protection_keys (
    Id INT NOT NULL AUTO_INCREMENT,
    FriendlyName VARCHAR(256) NOT NULL,
    Xml LONGTEXT NOT NULL,
    CreatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (Id)
);
