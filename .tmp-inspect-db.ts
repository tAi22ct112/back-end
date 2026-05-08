import { prisma } from './src/lib/prisma';

async function main() {
  const sos = await prisma.sosEvent.findMany({
    orderBy: { createdAt: 'desc' },
    take: 10,
    include: {
      user: { select: { id: true, phone: true, fullName: true, role: true } },
      assignedRescuer: { select: { id: true, phone: true, fullName: true, role: true } },
      updates: { orderBy: { createdAt: 'asc' }, take: 3 }
    }
  });

  const checkins = await prisma.checkin.findMany({
    orderBy: { createdAt: 'desc' },
    take: 10,
    include: {
      user: { select: { id: true, phone: true, fullName: true, role: true } }
    }
  });

  console.log('SOS_EVENTS=' + JSON.stringify(sos, null, 2));
  console.log('CHECKINS=' + JSON.stringify(checkins, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
