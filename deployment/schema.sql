ALTER DATABASE CHARACTER SET utf8mb4;


CREATE TABLE `tb_audits` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `BusinessId` int NOT NULL,
    `OwnerId` int NOT NULL,
    `Action` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `TargetId` int NOT NULL,
    `Details` varchar(3000) CHARACTER SET utf8mb4 NOT NULL,
    `At` datetime(6) NOT NULL,
    CONSTRAINT `PK_tb_audits` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;


CREATE TABLE `tb_businesses` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `Name` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `OwnerName` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `Categories` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    CONSTRAINT `PK_tb_businesses` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;


CREATE TABLE `tb_customers` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `BusinessId` int NOT NULL,
    `EmailRemindersEnabled` tinyint(1) NOT NULL DEFAULT 0,
    `Name` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `Phone` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `Email` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `Notes` varchar(1000) CHARACTER SET utf8mb4 NOT NULL,
    `Archived` tinyint(1) NOT NULL,
    CONSTRAINT `PK_tb_customers` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;


CREATE TABLE `tb_roles` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `Name` varchar(256) CHARACTER SET utf8mb4 NULL,
    `NormalizedName` varchar(256) CHARACTER SET utf8mb4 NULL,
    `ConcurrencyStamp` varchar(256) CHARACTER SET utf8mb4 NULL,
    CONSTRAINT `PK_tb_roles` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;


CREATE TABLE `tb_submissions` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `BusinessId` int NOT NULL,
    `Key` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `Hash` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    CONSTRAINT `PK_tb_submissions` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;


CREATE TABLE `tb_users` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `BusinessId` int NOT NULL,
    `UserName` varchar(256) CHARACTER SET utf8mb4 NULL,
    `NormalizedUserName` varchar(256) CHARACTER SET utf8mb4 NULL,
    `Email` varchar(256) CHARACTER SET utf8mb4 NULL,
    `NormalizedEmail` varchar(256) CHARACTER SET utf8mb4 NULL,
    `EmailConfirmed` tinyint(1) NOT NULL,
    `PasswordHash` varchar(256) CHARACTER SET utf8mb4 NULL,
    `SecurityStamp` varchar(256) CHARACTER SET utf8mb4 NULL,
    `ConcurrencyStamp` varchar(256) CHARACTER SET utf8mb4 NULL,
    `PhoneNumber` varchar(256) CHARACTER SET utf8mb4 NULL,
    `PhoneNumberConfirmed` tinyint(1) NOT NULL,
    `TwoFactorEnabled` tinyint(1) NOT NULL,
    `LockoutEnd` datetime(6) NULL,
    `LockoutEnabled` tinyint(1) NOT NULL,
    `AccessFailedCount` int NOT NULL,
    CONSTRAINT `PK_tb_users` PRIMARY KEY (`Id`)
) CHARACTER SET=utf8mb4;


CREATE TABLE `tb_email_reminders` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `BusinessId` int NOT NULL,
    `CustomerId` int NOT NULL,
    `DueDate` date NOT NULL,
    `DaysBeforeDue` int NOT NULL,
    `Status` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `AttemptedAt` datetime(6) NOT NULL,
    `SentAt` datetime(6) NULL,
    CONSTRAINT `PK_tb_email_reminders` PRIMARY KEY (`Id`),
    UNIQUE KEY `UX_email_reminders_due_milestone`
        (`BusinessId`, `CustomerId`, `DueDate`, `DaysBeforeDue`)
) CHARACTER SET=utf8mb4;

CREATE TABLE `tb_entries` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `BusinessId` int NOT NULL,
    `Kind` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `CustomerId` int NULL,
    `SaleId` int NULL,
    `Amount` decimal(18,2) NOT NULL,
    `Date` date NOT NULL,
    `DueDate` date NULL,
    `Method` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `Category` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `Notes` varchar(1000) CHARACTER SET utf8mb4 NOT NULL,
    `CreatedAt` datetime(6) NOT NULL,
    `VoidedAt` datetime(6) NULL,
    `VoidReason` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    CONSTRAINT `PK_tb_entries` PRIMARY KEY (`Id`),
    CONSTRAINT `FK_tb_entries_tb_customers_CustomerId` FOREIGN KEY (`CustomerId`) REFERENCES `tb_customers` (`Id`) ON DELETE RESTRICT,
    CONSTRAINT `FK_tb_entries_tb_entries_SaleId` FOREIGN KEY (`SaleId`) REFERENCES `tb_entries` (`Id`) ON DELETE RESTRICT
) CHARACTER SET=utf8mb4;


CREATE TABLE `tb_role_claims` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `RoleId` int NOT NULL,
    `ClaimType` varchar(256) CHARACTER SET utf8mb4 NULL,
    `ClaimValue` varchar(256) CHARACTER SET utf8mb4 NULL,
    CONSTRAINT `PK_tb_role_claims` PRIMARY KEY (`Id`),
    CONSTRAINT `FK_tb_role_claims_tb_roles_RoleId` FOREIGN KEY (`RoleId`) REFERENCES `tb_roles` (`Id`) ON DELETE CASCADE
) CHARACTER SET=utf8mb4;


CREATE TABLE `tb_user_claims` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `UserId` int NOT NULL,
    `ClaimType` varchar(256) CHARACTER SET utf8mb4 NULL,
    `ClaimValue` varchar(256) CHARACTER SET utf8mb4 NULL,
    CONSTRAINT `PK_tb_user_claims` PRIMARY KEY (`Id`),
    CONSTRAINT `FK_tb_user_claims_tb_users_UserId` FOREIGN KEY (`UserId`) REFERENCES `tb_users` (`Id`) ON DELETE CASCADE
) CHARACTER SET=utf8mb4;


CREATE TABLE `tb_user_logins` (
    `LoginProvider` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `ProviderKey` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `ProviderDisplayName` varchar(256) CHARACTER SET utf8mb4 NULL,
    `UserId` int NOT NULL,
    CONSTRAINT `PK_tb_user_logins` PRIMARY KEY (`LoginProvider`, `ProviderKey`),
    CONSTRAINT `FK_tb_user_logins_tb_users_UserId` FOREIGN KEY (`UserId`) REFERENCES `tb_users` (`Id`) ON DELETE CASCADE
) CHARACTER SET=utf8mb4;


CREATE TABLE `tb_user_roles` (
    `UserId` int NOT NULL,
    `RoleId` int NOT NULL,
    CONSTRAINT `PK_tb_user_roles` PRIMARY KEY (`UserId`, `RoleId`),
    CONSTRAINT `FK_tb_user_roles_tb_roles_RoleId` FOREIGN KEY (`RoleId`) REFERENCES `tb_roles` (`Id`) ON DELETE CASCADE,
    CONSTRAINT `FK_tb_user_roles_tb_users_UserId` FOREIGN KEY (`UserId`) REFERENCES `tb_users` (`Id`) ON DELETE CASCADE
) CHARACTER SET=utf8mb4;


CREATE TABLE `tb_user_tokens` (
    `UserId` int NOT NULL,
    `LoginProvider` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `Name` varchar(256) CHARACTER SET utf8mb4 NOT NULL,
    `Value` varchar(256) CHARACTER SET utf8mb4 NULL,
    CONSTRAINT `PK_tb_user_tokens` PRIMARY KEY (`UserId`, `LoginProvider`, `Name`),
    CONSTRAINT `FK_tb_user_tokens_tb_users_UserId` FOREIGN KEY (`UserId`) REFERENCES `tb_users` (`Id`) ON DELETE CASCADE
) CHARACTER SET=utf8mb4;


CREATE TABLE `tb_allocations` (
    `Id` int NOT NULL AUTO_INCREMENT,
    `BusinessId` int NOT NULL,
    `PaymentId` int NOT NULL,
    `DebtId` int NOT NULL,
    `Amount` decimal(18,2) NOT NULL,
    CONSTRAINT `PK_tb_allocations` PRIMARY KEY (`Id`),
    CONSTRAINT `FK_tb_allocations_tb_entries_DebtId` FOREIGN KEY (`DebtId`) REFERENCES `tb_entries` (`Id`) ON DELETE RESTRICT,
    CONSTRAINT `FK_tb_allocations_tb_entries_PaymentId` FOREIGN KEY (`PaymentId`) REFERENCES `tb_entries` (`Id`) ON DELETE RESTRICT
) CHARACTER SET=utf8mb4;


CREATE INDEX `IX_tb_allocations_BusinessId_DebtId` ON `tb_allocations` (`BusinessId`, `DebtId`);


CREATE INDEX `IX_tb_allocations_DebtId` ON `tb_allocations` (`DebtId`);


CREATE INDEX `IX_tb_allocations_PaymentId` ON `tb_allocations` (`PaymentId`);


CREATE INDEX `IX_tb_customers_BusinessId` ON `tb_customers` (`BusinessId`);


CREATE INDEX `IX_tb_entries_BusinessId_Date` ON `tb_entries` (`BusinessId`, `Date`);


CREATE INDEX `IX_tb_entries_CustomerId` ON `tb_entries` (`CustomerId`);


CREATE INDEX `IX_tb_entries_SaleId` ON `tb_entries` (`SaleId`);


CREATE INDEX `IX_tb_role_claims_RoleId` ON `tb_role_claims` (`RoleId`);


CREATE UNIQUE INDEX `RoleNameIndex` ON `tb_roles` (`NormalizedName`);


CREATE UNIQUE INDEX `IX_tb_submissions_BusinessId_Key` ON `tb_submissions` (`BusinessId`, `Key`);


CREATE INDEX `IX_tb_user_claims_UserId` ON `tb_user_claims` (`UserId`);


CREATE INDEX `IX_tb_user_logins_UserId` ON `tb_user_logins` (`UserId`);


CREATE INDEX `IX_tb_user_roles_RoleId` ON `tb_user_roles` (`RoleId`);


CREATE INDEX `EmailIndex` ON `tb_users` (`NormalizedEmail`);


CREATE UNIQUE INDEX `UserNameIndex` ON `tb_users` (`NormalizedUserName`);



