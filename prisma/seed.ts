import "dotenv/config";
import bcrypt from "bcryptjs";
import { IncidentSeverity, IncidentStatus, PrismaClient, ShelterStatus, UserRole } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const adminPassword = await bcrypt.hash("Admin@123456", 10);

  const admin = await prisma.user.upsert({
    where: { phone: "0900000000" },
    update: {
      fullName: "System Admin",
      role: UserRole.ADMIN,
      isVerified: true
    },
    create: {
      phone: "0900000000",
      passwordHash: adminPassword,
      fullName: "System Admin",
      email: "admin@rescue.local",
      role: UserRole.ADMIN,
      isVerified: true
    }
  });

  const rescuerPassword = await bcrypt.hash("Rescuer@123456", 10);
  await prisma.user.upsert({
    where: { phone: "0911111111" },
    update: {
      fullName: "Rescuer Team A",
      role: UserRole.RESCUER,
      isVerified: true
    },
    create: {
      phone: "0911111111",
      passwordHash: rescuerPassword,
      fullName: "Rescuer Team A",
      role: UserRole.RESCUER,
      isVerified: true
    }
  });

  const categoryWeather = await prisma.newsCategory.upsert({
    where: { name: "Thoi tiet" },
    update: {},
    create: { name: "Thoi tiet" }
  });

  await prisma.newsCategory.upsert({
    where: { name: "Canh bao" },
    update: {},
    create: { name: "Canh bao" }
  });

  await prisma.newsPost.createMany({
    data: [
      {
        title: "Canh bao mua lon tai mien Trung",
        summary: "Nguoi dan can theo doi sat tinh hinh ngap lut.",
        content:
          "Mua lon du kien tiep tuc trong 24h toi. Chinh quyen dia phuong khuyen cao nguoi dan han che di chuyen va chuan bi vat dung thiet yeu.",
        region: "mien-trung",
        isPublished: true,
        publishedAt: new Date(),
        authorId: admin.id,
        categoryId: categoryWeather.id
      }
    ],
    skipDuplicates: true
  });

  await prisma.shelter.createMany({
    data: [
      {
        name: "Truong THPT Nguyen Trai",
        address: "123 Le Loi, Da Nang",
        latitude: 16.0544,
        longitude: 108.2022,
        capacity: 500,
        availableSlots: 230,
        phone: "02361234567",
        status: ShelterStatus.OPEN
      },
      {
        name: "Nha van hoa Quan 1",
        address: "45 Tran Hung Dao, TP HCM",
        latitude: 10.7769,
        longitude: 106.7009,
        capacity: 300,
        availableSlots: 0,
        phone: "02838889999",
        status: ShelterStatus.FULL
      }
    ],
    skipDuplicates: true
  });

  await prisma.incident.createMany({
    data: [
      {
        title: "Ngap nang khu vuc cho Han",
        description: "Muc nuoc dang tang nhanh do mua lon lien tuc.",
        latitude: 16.0737,
        longitude: 108.2244,
        severity: IncidentSeverity.HIGH,
        status: IncidentStatus.ACTIVE
      },
      {
        title: "Sat lo dat tai khu vuc doi",
        description: "Da phong toa khu vuc va dang so tan nguoi dan.",
        latitude: 16.0678,
        longitude: 108.2107,
        severity: IncidentSeverity.CRITICAL,
        status: IncidentStatus.ACTIVE
      }
    ],
    skipDuplicates: true
  });

  console.log("Seed completed.");
  console.log("Admin account:", { phone: "0900000000", password: "Admin@123456" });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
