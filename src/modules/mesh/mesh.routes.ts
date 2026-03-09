import { Router } from "express";
import { authenticate, authorizeRoles } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import { createMeshRelaySchema, listMeshRelayQuerySchema } from "./mesh.schemas";
import { ingestMeshRelayPacket, listMeshRelayPackets } from "./mesh.service";

export const meshRouter = Router();
meshRouter.use(authenticate);
meshRouter.use(authorizeRoles("RESCUER", "ADMIN"));

meshRouter.post(
  "/sos-relay",
  validate(createMeshRelaySchema),
  asyncHandler(async (req, res) => {
    const result = await ingestMeshRelayPacket(req.authUser!, req.body, { ip: req.ip });
    res.status(result.duplicate ? 200 : 201).json(result);
  })
);

meshRouter.get(
  "/packets",
  validate(listMeshRelayQuerySchema, "query"),
  asyncHandler(async (req, res) => {
    const result = await listMeshRelayPackets(req.authUser!, req.query as unknown as Record<string, string>);
    res.json(result);
  })
);
