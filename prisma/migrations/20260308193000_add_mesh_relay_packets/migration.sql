-- CreateEnum
CREATE TYPE "MeshTransport" AS ENUM ('BLUETOOTH', 'WIFI_DIRECT', 'QR', 'MANUAL');

-- CreateEnum
CREATE TYPE "MeshRelayStatus" AS ENUM ('RECEIVED', 'PROCESSED', 'DUPLICATE', 'FAILED');

-- CreateTable
CREATE TABLE "MeshRelayPacket" (
    "id" TEXT NOT NULL,
    "packetId" TEXT NOT NULL,
    "sourceUserId" TEXT,
    "relayUserId" TEXT NOT NULL,
    "sourcePhone" TEXT,
    "transport" "MeshTransport" NOT NULL DEFAULT 'MANUAL',
    "hops" INTEGER NOT NULL DEFAULT 0,
    "payload" JSONB NOT NULL,
    "status" "MeshRelayStatus" NOT NULL DEFAULT 'RECEIVED',
    "failureReason" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "sosEventId" TEXT,

    CONSTRAINT "MeshRelayPacket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MeshRelayPacket_packetId_key" ON "MeshRelayPacket"("packetId");

-- CreateIndex
CREATE INDEX "MeshRelayPacket_relayUserId_receivedAt_idx" ON "MeshRelayPacket"("relayUserId", "receivedAt");

-- CreateIndex
CREATE INDEX "MeshRelayPacket_sourceUserId_receivedAt_idx" ON "MeshRelayPacket"("sourceUserId", "receivedAt");

-- CreateIndex
CREATE INDEX "MeshRelayPacket_status_receivedAt_idx" ON "MeshRelayPacket"("status", "receivedAt");

-- CreateIndex
CREATE INDEX "MeshRelayPacket_sosEventId_idx" ON "MeshRelayPacket"("sosEventId");

-- AddForeignKey
ALTER TABLE "MeshRelayPacket" ADD CONSTRAINT "MeshRelayPacket_sourceUserId_fkey" FOREIGN KEY ("sourceUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeshRelayPacket" ADD CONSTRAINT "MeshRelayPacket_relayUserId_fkey" FOREIGN KEY ("relayUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeshRelayPacket" ADD CONSTRAINT "MeshRelayPacket_sosEventId_fkey" FOREIGN KEY ("sosEventId") REFERENCES "SosEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE;
