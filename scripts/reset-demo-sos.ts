import { NotificationType } from "@prisma/client";
import { prisma } from "../src/lib/prisma";

async function main() {
  const [deletedNotifications, deletedMeshPackets, deletedSosUpdates, deletedSosEvents] =
    await prisma.$transaction([
      prisma.notification.deleteMany({
        where: {
          type: NotificationType.SOS_ALERT
        }
      }),
      prisma.meshRelayPacket.deleteMany({
        where: {
          sosEventId: {
            not: null
          }
        }
      }),
      prisma.sosUpdate.deleteMany({}),
      prisma.sosEvent.deleteMany({})
    ]);

  console.log(
    JSON.stringify(
      {
        deletedNotifications: deletedNotifications.count,
        deletedMeshPackets: deletedMeshPackets.count,
        deletedSosUpdates: deletedSosUpdates.count,
        deletedSosEvents: deletedSosEvents.count
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    console.error("Failed to reset demo SOS data:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
