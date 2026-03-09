import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import path from "path";
import { env } from "./config/env";
import { errorHandler, notFoundHandler } from "./middlewares/error";
import { adminRouter } from "./modules/admin/admin.routes";
import { authRouter } from "./modules/auth/auth.routes";
import { checkinsRouter } from "./modules/checkins/checkins.routes";
import { contactsRouter } from "./modules/contacts/contacts.routes";
import { mapRouter } from "./modules/map/map.routes";
import { meshRouter } from "./modules/mesh/mesh.routes";
import { newsRouter } from "./modules/news/news.routes";
import { notificationsRouter } from "./modules/notifications/notifications.routes";
import { securityRouter } from "./modules/security/security.routes";
import { sosRouter } from "./modules/sos/sos.routes";
import { systemRouter } from "./modules/system/system.routes";
import { uploadsRouter } from "./modules/uploads/uploads.routes";
import { usersRouter } from "./modules/users/users.routes";

export const app = express();

app.use(cors());
app.use(helmet());
app.use(express.json({ limit: "1mb" }));
app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString()
  });
});

app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));

app.use("/api/auth", authRouter);
app.use("/api/system", systemRouter);
app.use("/api/security", securityRouter);
app.use("/api/uploads", uploadsRouter);
app.use("/api/users", usersRouter);
app.use("/api/contacts", contactsRouter);
app.use("/api/checkins", checkinsRouter);
app.use("/api/mesh", meshRouter);
app.use("/api/sos", sosRouter);
app.use("/api/map", mapRouter);
app.use("/api/news", newsRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/admin", adminRouter);

app.use(notFoundHandler);
app.use(errorHandler);
