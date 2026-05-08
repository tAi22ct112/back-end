ALTER TABLE "Checkin"
ADD COLUMN "locationAccuracyMeters" DOUBLE PRECISION;

ALTER TABLE "SosEvent"
ADD COLUMN "locationAccuracyMeters" DOUBLE PRECISION;
