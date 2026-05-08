import "dotenv/config";
import bcrypt from "bcryptjs";
import {
  IncidentSeverity,
  IncidentStatus,
  PrismaClient,
  RescueHotlineType,
  ShelterStatus,
  UserRole
} from "@prisma/client";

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

  const userPassword = await bcrypt.hash("User@123456", 10);
  await prisma.user.upsert({
    where: { phone: "0922222222" },
    update: {
      fullName: "Nguoi dung thuong",
      role: UserRole.USER,
      isVerified: true
    },
    create: {
      phone: "0922222222",
      passwordHash: userPassword,
      fullName: "Nguoi dung thuong",
      role: UserRole.USER,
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

  await prisma.rescueHotline.createMany({
    data: [
      {
        regionCode: "VN-DN",
        regionName: "Da Nang",
        district: "Hai Chau",
        ward: "Phuoc Ninh",
        agencyName: "Trung tam Cuu ho Da Nang",
        phone: "02361022115",
        type: RescueHotlineType.GENERAL,
        latitude: 16.0615,
        longitude: 108.2214,
        priority: 1,
        isActive: true,
        notes: "Duong day nong trung tam 24/7"
      },
      {
        regionCode: "VN-DN",
        regionName: "Da Nang",
        district: "Hai Chau",
        ward: "Thach Thang",
        agencyName: "Cap cuu 115 Da Nang",
        phone: "115",
        type: RescueHotlineType.MEDICAL,
        latitude: 16.0718,
        longitude: 108.2238,
        priority: 1,
        isActive: true
      },
      {
        regionCode: "VN-SG",
        regionName: "TP Ho Chi Minh",
        district: "Quan 1",
        ward: "Ben Nghe",
        agencyName: "Phong canh sat PCCC Quan 1",
        phone: "114",
        type: RescueHotlineType.FIRE,
        latitude: 10.7796,
        longitude: 106.7008,
        priority: 2,
        isActive: true
      },
      {
        regionCode: "VN-SG",
        regionName: "TP Ho Chi Minh",
        district: "Quan 1",
        ward: "Ben Thanh",
        agencyName: "Cong an Quan 1",
        phone: "113",
        type: RescueHotlineType.POLICE,
        latitude: 10.7725,
        longitude: 106.6982,
        priority: 2,
        isActive: true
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
