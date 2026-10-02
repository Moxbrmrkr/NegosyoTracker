-- Apply with an administrator connection before deploying the email-reminder code.
-- Select the correct database first: negosyo_beta on Aiven, or negosyo_tracker locally.
-- Existing customers default to reminders OFF. Existing ledger records are unchanged.
SET @reminder_column_exists = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_customers' AND COLUMN_NAME = 'EmailRemindersEnabled'
);
SET @reminder_alter = IF(@reminder_column_exists = 0,
    'ALTER TABLE tb_customers ADD COLUMN EmailRemindersEnabled tinyint(1) NOT NULL DEFAULT 0',
    'SELECT ''EmailRemindersEnabled already exists'' AS Result');
PREPARE reminder_schema FROM @reminder_alter;
EXECUTE reminder_schema;
DEALLOCATE PREPARE reminder_schema;

CREATE TABLE IF NOT EXISTS tb_email_reminders (
    Id int NOT NULL AUTO_INCREMENT,
    BusinessId int NOT NULL,
    CustomerId int NOT NULL,
    DueDate date NOT NULL,
    DaysBeforeDue int NOT NULL,
    Status varchar(256) NOT NULL,
    AttemptedAt datetime(6) NOT NULL,
    SentAt datetime(6) NULL,
    PRIMARY KEY (Id),
    UNIQUE KEY UX_email_reminders_due_milestone
        (BusinessId, CustomerId, DueDate, DaysBeforeDue)
) CHARACTER SET utf8mb4;

-- Aiven: run this separately after choosing negosyo_beta (not needed for local root).
-- GRANT SELECT, INSERT, UPDATE ON negosyo_beta.tb_email_reminders TO 'negosyo_app'@'%';
