import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { validate } from "../../middlewares/validate";
import { asyncHandler } from "../../utils/asyncHandler";
import { contactIdParamSchema, createContactSchema, updateContactSchema } from "./contacts.schemas";
import { createContact, deleteContact, listContacts, updateContact } from "./contacts.service";

export const contactsRouter = Router();
contactsRouter.use(authenticate);

contactsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const contacts = await listContacts(req.authUser!.userId);
    res.json(contacts);
  })
);

contactsRouter.post(
  "/",
  validate(createContactSchema),
  asyncHandler(async (req, res) => {
    const contact = await createContact(req.authUser!.userId, req.body);
    res.status(201).json(contact);
  })
);

contactsRouter.patch(
  "/:id",
  validate(contactIdParamSchema, "params"),
  validate(updateContactSchema),
  asyncHandler(async (req, res) => {
    const contact = await updateContact(req.authUser!.userId, String(req.params.id), req.body);
    res.json(contact);
  })
);

contactsRouter.delete(
  "/:id",
  validate(contactIdParamSchema, "params"),
  asyncHandler(async (req, res) => {
    await deleteContact(req.authUser!.userId, String(req.params.id));
    res.status(204).send();
  })
);
