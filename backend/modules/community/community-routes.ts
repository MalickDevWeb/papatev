import crypto from "crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAdmin, requireAuth } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";
import { validateBody } from "../../core/validation.ts";

export const communityRouter = Router();

const cvSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email().max(255),
  phone: z.string().regex(/^\+?[0-9 ()-]{8,24}$/),
  speciality: z.string().max(255).optional(),
  experienceLevel: z.string().max(100).optional(),
  linkedinUrl: z.string().max(1000).optional(),
  portfolioUrl: z.string().max(1000).optional(),
  bioSkills: z.string().max(5000).optional(),
  cvFileName: z.string().max(255).optional(),
}).passthrough();

const ticketSchema = z.object({
  subject: z.string().min(2).max(255).optional(),
  category: z.string().max(100).optional(),
  description: z.string().max(5000).optional(),
  userId: z.string().max(100).optional(),
  userName: z.string().max(255).optional(),
  userPhone: z.string().max(50).optional(),
}).passthrough();

communityRouter.post("/api/community/cv-submission", validateBody(cvSchema), async (req, res) => {
  const id = `CV-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
  const submission = {
    ...req.body,
    id,
    speciality: req.body.speciality || "Généraliste Numérique",
    experienceLevel: req.body.experienceLevel || "Intermédiaire",
    cvFileName: req.body.cvFileName || "CV.pdf",
    status: "QUALIFIED_MATCH",
    priority: "HIGH",
    createdAt: new Date().toISOString(),
  };
  const saved = await neonDbService.saveRecord("community_cv_submissions", id, submission);
  if (!saved) return res.status(503).json({ success: false, error: "Erreur lors de l'enregistrement de la candidature." });
  return res.json({ success: true, message: "Profil et CV enregistrés avec succès.", submissionId: id, channels: { facebook: "https://www.facebook.com/senauratech/", tiktok: "https://www.tiktok.com/@senauratech5", youtube: "https://www.youtube.com/channel/UCHgfiEEEzZ5-0BPgK1QvUOg", linkedin: "https://www.linkedin.com/in/sen-aura-tech", email: "senauratech@gmail.com" } });
});

communityRouter.get("/api/community/submissions", requireAuth, requireAdmin, async (_req, res) => {
  const submissions = await neonDbService.getRecords("community_cv_submissions");
  return res.json({ success: true, total: submissions.length, submissions });
});

communityRouter.get("/api/tickets", requireAuth, async (_req, res) => {
  const tickets = await neonDbService.getRecords("support_tickets");
  return res.json({ success: true, count: tickets.length, tickets });
});

communityRouter.post("/api/tickets", requireAuth, validateBody(ticketSchema), async (req, res) => {
  const id = `TCK-${crypto.randomUUID().slice(0, 8)}`;
  const ticket = { ...req.body, id, status: req.body.status || "OUVERT", createdAt: new Date().toISOString() };
  const saved = await neonDbService.saveRecord("support_tickets", id, ticket);
  if (!saved) return res.status(503).json({ success: false, error: "Impossible de créer le ticket." });
  return res.json({ success: true, message: "Ticket de support créé", ticket: saved });
});
