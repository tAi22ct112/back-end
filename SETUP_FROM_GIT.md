# Setup From Git

Tai lieu nay dung cho truong hop clone 2 repo tu Git ve may moi va chay duoc ca backend + app Android.

## 1. Phan mem can cai truoc

- Git
- Node.js 20 LTS
- PostgreSQL 14+ hoac Docker Desktop
- Java JDK 17
- Android Studio + Android SDK + it nhat 1 emulator Android

## 2. Clone 2 repo

```powershell
git clone <BACKEND_REPO_URL>
git clone <FRONTEND_REPO_URL>
```

Vi du sau khi clone:

- Backend: `C:\path\back-end`
- Frontend: `C:\path\Disaster-Response-`

## 3. Chay backend

```powershell
cd C:\path\back-end
npm install
Copy-Item .env.example .env
```

Chon 1 trong 2 cach cap database:

### Cach A: Da co PostgreSQL san tren may

- Tao database `disaster_rescue`
- Sua `DATABASE_URL` trong `.env` cho dung user/password local

### Cach B: Dung Docker Desktop

```powershell
docker compose up -d
```

Sau do chay:

```powershell
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
npm run dev
```

Kiem tra backend:

```powershell
Invoke-WebRequest http://127.0.0.1:4000/health
```

Neu server dung, endpoint se tra ve `200` va JSON co `status: ok`.

## 4. Chay frontend Android

```powershell
cd C:\path\Disaster-Response-
npm install
Copy-Item .env.example .env
```

Sua file `.env`:

### Neu chay bang emulator Android

```env
EXPO_PUBLIC_API_URL=http://10.0.2.2:4000
```

### Neu chay tren dien thoai that cung Wi-Fi

```env
EXPO_PUBLIC_API_URL=http://<IP-LAN-CUA-MAY-TINH>:4000
```

### Neu chay tren dien thoai khac mang

- Dung Cloudflare Tunnel hoac domain cong khai
- Vi du:

```env
EXPO_PUBLIC_API_URL=https://api.tafi.id.vn
```

## 5. Build va mo app

Lan dau tien tren may moi:

```powershell
cd C:\path\Disaster-Response-
npx expo run:android
```

Lan sau, neu app dev build da cai san trong emulator:

```powershell
npx expo start --android --port 8082 --clear
```

## 6. Thu tu chay dung de tranh loi

1. Bat PostgreSQL hoac `docker compose up -d`
2. Chay backend: `npm run dev`
3. Mo emulator Android
4. Chay frontend: `npx expo run:android` hoac `npx expo start --android --port 8082 --clear`

## 7. Tai khoan test co san

Sau khi seed xong:

- Admin: `0900000000` / `Admin@123456`
- Rescuer: `0911111111` / `Rescuer@123456`

Tai khoan nguoi dung thuong co the dang ky moi ngay tren app.

## 8. Neu app khong goi duoc backend

Kiem tra lai cac diem sau:

1. Backend co dang chay o cong `4000` khong
2. `.env` cua frontend co dung URL khong
3. Emulator phai dung `10.0.2.2` thay vi `localhost`
4. Neu dung dev build, Metro phai dang chay o cong `8082`

## 9. Cac file khong duoc commit

`.gitignore` da bo qua:

- `node_modules`
- file `.env`
- build output
- log tam
- native build cache

Khong commit secret that vao Git, ke ca khi repo dang la `private`.
