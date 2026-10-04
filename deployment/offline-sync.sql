-- Select the intended database and run with its administrator account before deployment.
CREATE TABLE IF NOT EXISTS tb_offline_operations (
    Id int NOT NULL AUTO_INCREMENT,
    BusinessId int NOT NULL,
    OwnerId int NOT NULL,
    `Key` varchar(256) NOT NULL,
    Hash varchar(256) NOT NULL,
    Result varchar(4000) NOT NULL,
    CreatedAt datetime(6) NOT NULL,
    PRIMARY KEY (Id),
    UNIQUE KEY UX_offline_operations_key (BusinessId, `Key`)
) CHARACTER SET utf8mb4;
-- On Aiven, also run:
-- GRANT SELECT, INSERT ON negosyo_beta.tb_offline_operations TO 'negosyo_app'@'%';
