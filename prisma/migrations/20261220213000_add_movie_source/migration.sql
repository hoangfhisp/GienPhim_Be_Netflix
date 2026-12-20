-- DropIndex
DROP INDEX `Movie_slug_key` ON `Movie`;

-- AlterTable
ALTER TABLE `Movie` ADD COLUMN `source` VARCHAR(191) NOT NULL DEFAULT 'ophim';

-- CreateIndex
CREATE INDEX `Movie_source_idx` ON `Movie`(`source`);

-- CreateIndex
CREATE UNIQUE INDEX `Movie_slug_source_key` ON `Movie`(`slug`, `source`);
