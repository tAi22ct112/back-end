-- AlterTable
ALTER TABLE "SosEvent" ADD COLUMN     "captchaVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "spamFlags" JSONB,
ADD COLUMN     "spamScore" DOUBLE PRECISION;
