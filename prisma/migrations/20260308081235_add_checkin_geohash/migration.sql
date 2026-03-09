-- AlterTable
ALTER TABLE "Checkin" ADD COLUMN     "geohash" VARCHAR(12);

-- CreateIndex
CREATE INDEX "Checkin_geohash_createdAt_idx" ON "Checkin"("geohash", "createdAt");
