-- AlterTable
ALTER TABLE "vehicles" ADD COLUMN     "minAge" INTEGER NOT NULL DEFAULT 18,
ADD COLUMN     "requiredLicense" "LicenseCategory" NOT NULL DEFAULT 'B';
