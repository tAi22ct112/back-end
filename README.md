# Disaster Rescue Backend (MVP)

Backend cho app cá»©u há»™ thiÃªn tai, Æ°u tiÃªn:
1. Auth tháº­t (Login/SignUp/OTP)
2. SOS + báº£n Ä‘á»“ cá»©u há»™
3. News feed
4. Contacts kháº©n cáº¥p
5. Profile
6. Sync check-in Ä‘a thiáº¿t bá»‹ + notification tá»« server

## 1) YÃªu cáº§u

- Node.js 20+
- PostgreSQL 14+ (hoáº·c cháº¡y báº±ng `docker-compose`)

## 2) CÃ i Ä‘áº·t

```bash
npm install
cp .env.example .env
docker compose up -d
npx prisma generate
npx prisma migrate dev --name init
npm run prisma:seed
npm run dev
```

Server máº·c Ä‘á»‹nh: `http://localhost:4000`

## 3) TÃ i khoáº£n seed

- Admin: `0900000000` / `Admin@123456`
- Rescuer: `0911111111` / `Rescuer@123456`

## 4) API chÃ­nh

### Auth

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `POST /api/auth/otp/request`
- `POST /api/auth/otp/verify`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`

### Profile

- `GET /api/users/me`
- `PATCH /api/users/me`

### Contacts kháº©n cáº¥p

- `GET /api/contacts`
- `POST /api/contacts`
- `PATCH /api/contacts/:id`
- `DELETE /api/contacts/:id`

### Check-in + Ä‘á»“ng bá»™

- `POST /api/checkins`
- `GET /api/checkins/me`
- `GET /api/checkins/sync?since=...`

### SOS

- `POST /api/sos`
- `GET /api/sos`
- `GET /api/sos/nearby?latitude=...&longitude=...&radiusKm=...`
- `GET /api/sos/:id`
- `PATCH /api/sos/:id/status`

### Map

- `GET /api/map/shelters`
- `GET /api/map/incidents`
- `GET /api/map/nearby-users`
- `GET /api/map/nearby-rescuers`

### News

- `GET /api/news`
- `GET /api/news/categories`
- `GET /api/news/:id`
- `POST /api/news` (admin)
- `PATCH /api/news/:id` (admin)
- `POST /api/news/categories` (admin)

### Notifications + device token

- `GET /api/notifications`
- `PATCH /api/notifications/:id/read`
- `POST /api/notifications/devices/register`

## 5) Mapping nhanh vá»›i frontend hiá»‡n táº¡i

- `LoginScreen.tsx` -> `/api/auth/login`, `/api/auth/otp/verify`
- `SignUpScreen.tsx` -> `/api/auth/signup`, `/api/auth/otp/verify`
- `OtpScreen.tsx` -> `/api/auth/otp/request`, `/api/auth/otp/verify`
- `SOSScreen.tsx` -> `/api/sos`, `/api/sos/:id/status`
- `MapScreen.tsx` -> `/api/map/shelters`, `/api/map/incidents`, `/api/sos/nearby`
- `NewsScreen.tsx`, `HomeScreen.tsx` -> `/api/news`
- `ContactsScreen.tsx` -> `/api/contacts`
- `ProfileScreen.tsx` -> `/api/users/me`
- `SettingsScreen.tsx` -> `/api/checkins/sync`, `/api/notifications/devices/register`

## 6) LÆ°u Ã½ triá»ƒn khai production

- OTP hiá»‡n tráº£ vá» `otpDebugCode` á»Ÿ mÃ´i trÆ°á»ng `development`. TÃ­ch há»£p SMS gateway Ä‘á»ƒ gá»­i OTP tháº­t.
- Push notification hiá»‡n lÃ  stub (`console.log`). Cáº§n tÃ­ch há»£p FCM/APNs.
- NÃªn báº­t Redis cho rate limit vÃ  queue khi scale lá»›n.

## 7) Public URL nhanh cho test khÃ¡c Wi-Fi

Náº¿u cáº§n cho Ä‘iá»‡n thoáº¡i khÃ¡c máº¡ng truy cáº­p backend local, cháº¡y tunnel:

```bash
npm run tunnel
```

Lá»‡nh sáº½ má»Ÿ public URL `https://...trycloudflare.com` cho backend port `4000`.

## 7.1) Fixed URL (recommended)

To avoid changing API URL every time:

1. Create a Cloudflare Named Tunnel in dashboard and get:
- `TUNNEL_TOKEN`
- fixed public hostname URL (example: `https://api.your-domain.com`)

2. Save config locally:

```bash
npm run tunnel:setup -- -PublicUrl https://api.your-domain.com -TunnelToken <TOKEN>
```

3. Start fixed tunnel:

```bash
npm run tunnel:named
```

This keeps one stable API URL for mobile app, no manual URL edits each restart.


## 8) Geo Optimization

- Check-in now stores geohash and map queries pre-filter nearby cells before Haversine distance check.

## 9) SOS image upload (multipart)

- `POST /api/uploads/sos-image` (auth)
- Form field: `image` (jpeg/png/webp/heic/heif, max 5MB)
- Server saves file in `uploads/sos` and returns:
  - `imageUrl`
  - `relativePath`
  - `mimeType`
  - `size`

## 10) Security (anti-spam)

- SOS create now computes `spamScore` + `spamFlags`.
- If risk is extremely high -> `SOS_BLOCKED`.

## 11) Mesh relay gateway (backend side)

- `POST /api/mesh/sos-relay` (rescuer/admin)
  - Accept relay packet from QR/Bluetooth/WiFi Direct/manual handoff.
  - Deduplicate by `packetId`.
  - Convert relay payload to real `SosEvent`.
- `GET /api/mesh/packets` (rescuer/admin)
  - View relay packet history and processing status.

Note:
- True Bluetooth/WiFi Direct transport is still on mobile app side.
- Backend now already supports relay packet ingest + dedupe + SOS conversion.

## 12) Admin dashboard extensions

- `GET /api/admin/dashboard?hours=24&bucketMinutes=30` (admin)
  - Summary counters
  - SOS status split
  - Priority SOS list
  - Heatmap buckets
  - Time-series timeline
  - Suspicious SOS list
  - Rescuer workload
- `GET /api/admin/spam/sos?minSpamScore=45&page=1&limit=20` (admin)

## 13) Run production build locally

```bash
npm run build
npm run start
```

`npm run start` now uses `dist/src/server.js`.

## 14) API discovery for mobile auto-connect

- New endpoint: `GET /api/system/discovery`
- Response:
  - `apiBaseUrl`
  - `timestamp`

Use case:
- Mobile app can read a discovery URL (fixed URL) and auto switch to current backend base URL.
- This removes manual API URL input on Login screen when you provide a stable discovery endpoint.

## 15) New dispatch + hotline features

- SOS deduplication (same user + same location in active SOS):
  - Controlled by env:
    - `SOS_DEDUP_RADIUS_METERS` (default `10`)
  - `POST /api/sos` now blocks duplicate requests in the dedupe radius and returns:
    - HTTP `429`
    - `details.code = SOS_DUPLICATE_NEARBY`

- Regional rescue hotlines:
  - `GET /api/map/hotlines` (auth)
    - Filters: `regionCode`, `district`, `ward`, `type`, `latitude`, `longitude`, `radiusKm`
  - Admin CRUD:
    - `GET /api/admin/hotlines`
    - `POST /api/admin/hotlines`
    - `PATCH /api/admin/hotlines/:id`
    - `DELETE /api/admin/hotlines/:id`

- Role capability endpoint:
  - `GET /api/system/capabilities` (auth)
  - Returns capability matrix for `USER`, `RESCUER`, `ADMIN`.

- SOS media support:
  - `POST /api/uploads/sos-media` (auth, form field: `media`)
  - Supports image + short video upload
  - Max size:
    - image endpoints: `5MB`
    - sos-media endpoint: `20MB`
  - Response includes `compressionRecommended` for large videos.

