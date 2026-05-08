-- CreateEnum
CREATE TYPE "RescueHotlineType" AS ENUM ('GENERAL', 'MEDICAL', 'FIRE', 'POLICE', 'CIVIL_DEFENSE');

-- CreateTable
CREATE TABLE "RescueHotline" (
    "id" TEXT NOT NULL,
    "regionCode" VARCHAR(32) NOT NULL,
    "regionName" VARCHAR(120) NOT NULL,
    "district" VARCHAR(120),
    "ward" VARCHAR(120),
    "agencyName" VARCHAR(160) NOT NULL,
    "phone" VARCHAR(32) NOT NULL,
    "type" "RescueHotlineType" NOT NULL DEFAULT 'GENERAL',
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "priority" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RescueHotline_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RescueHotline_regionCode_agencyName_phone_key" ON "RescueHotline"("regionCode", "agencyName", "phone");

-- CreateIndex
CREATE INDEX "RescueHotline_regionCode_district_ward_isActive_idx" ON "RescueHotline"("regionCode", "district", "ward", "isActive");

-- CreateIndex
CREATE INDEX "RescueHotline_type_isActive_priority_idx" ON "RescueHotline"("type", "isActive", "priority");
