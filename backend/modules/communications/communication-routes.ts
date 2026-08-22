import crypto from "crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";
import { validateBody } from "../../core/validation.ts";

export const communicationRouter = Router();

const whatsappSchema = z.object({
  phone: z.string().min(8).max(50),
  templateName: z.string().min(2).max(100),
}).passthrough();

const emailSchema = z.object({
  to: z.string().email(),
  subject: z.string().min(2).max(255),
  body: z.string().max(10000).optional(),
}).passthrough();

const queueMessage = async (channel: string, payload: Record<string, unknown>) => {
  const id = `${channel}-${crypto.randomUUID()}`;
  return neonDbService.saveRecord("communication_outbox", id, {
    channel,
    ...payload,
    status: "QUEUED",
    queuedAt: new Date().toISOString(),
  });
};

communicationRouter.post("/api/whatsapp/send-template", requireAuth, validateBody(whatsappSchema), async (req, res) => {
  const queued = await queueMessage("WHATSAPP", req.body);
  if (!queued) return res.status(503).json({ success: false, error: "Impossible d'enregistrer le message WhatsApp." });
  return res.json({ success: true, whatsappMessageId: queued.id, phone: req.body.phone, status: "QUEUED", message: "Message WhatsApp mis en file d'envoi." });
});

communicationRouter.post("/api/email/send", requireAuth, validateBody(emailSchema), async (req, res) => {
  const queued = await queueMessage("EMAIL", req.body);
  if (!queued) return res.status(503).json({ success: false, error: "Impossible d'enregistrer l'e-mail." });
  return res.json({ success: true, emailId: queued.id, to: req.body.to, subject: req.body.subject, status: "QUEUED", message: "E-mail mis en file d'envoi." });
});
