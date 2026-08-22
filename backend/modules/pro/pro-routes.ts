import crypto from "crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAdmin, requireAuth } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";
import { validateBody } from "../../core/validation.ts";

export const proRouter = Router();

const profileSchema = z.object({
  fullName: z.string().max(255).optional(),
  phone: z.string().max(50).optional(),
  email: z.string().email().optional(),
  profession: z.string().max(255).optional(),
  bio: z.string().max(5000).optional(),
  rating: z.number().min(0).max(5).optional(),
  reviewsCount: z.number().int().nonnegative().optional(),
  hourlyRateFCFA: z.number().nonnegative().optional(),
  experienceYears: z.number().int().nonnegative().optional(),
  isOnline: z.boolean().optional(),
  coverageAreas: z.array(z.string().max(100)).optional(),
  skills: z.array(z.string().max(255)).optional(),
  badge: z.string().max(255).optional(),
}).passthrough();

const missionSchema = z.object({
  title: z.string().min(2).max(255).optional(),
  clientName: z.string().max(255).optional(),
  clientPhone: z.string().max(50).optional(),
  location: z.string().max(255).optional(),
  pole: z.string().max(100).optional(),
  rewardFCFA: z.number().nonnegative().optional(),
  scheduledDate: z.string().max(100).optional(),
  description: z.string().max(5000).optional(),
  urgency: z.string().max(50).optional(),
}).passthrough();

const missionStatusSchema = z.object({
  status: z.enum(["EN_ROUTE", "SUR_SITE", "TRAVAUX_EN_COURS", "TERMINEE", "ANNULEE", "ACCEPTEE"]),
  notes: z.string().max(5000).optional(),
  technicianReport: z.string().max(5000).optional(),
  completionPhoto: z.string().max(1000).optional(),
});

const payoutSchema = z.object({
  amountFCFA: z.number().positive(),
  paymentMethod: z.enum(["WAVE", "ORANGE_MONEY", "FREE_MONEY"]),
  phone: z.string().min(8).max(50),
});

const getRecords = (collection: string) => neonDbService.getRecords(collection);

proRouter.get("/api/pro/profile", requireAuth, async (_req, res) => {
  const records = await getRecords("pro_profile");
  return res.json({ success: true, profile: records[0] || null });
});

proRouter.put("/api/pro/profile", requireAuth, validateBody(profileSchema), async (req, res) => {
  const records = await getRecords("pro_profile");
  const current = records[0] || {};
  const profile = { ...current, ...req.body, id: current.id || `pro-profile-${(req as any).user.sub}` };
  const saved = await neonDbService.saveRecord("pro_profile", profile.id, profile);
  if (!saved) return res.status(503).json({ success: false, error: "Impossible d'enregistrer le profil." });
  return res.json({ success: true, message: "Profil professionnel mis à jour avec succès.", profile: saved });
});

proRouter.post("/api/pro/profile", requireAuth, validateBody(profileSchema), async (req, res) => {
  const records = await getRecords("pro_profile");
  const current = records[0] || {};
  const profile = { ...current, ...req.body, id: current.id || `pro-profile-${(req as any).user.sub}` };
  const saved = await neonDbService.saveRecord("pro_profile", profile.id, profile);
  if (!saved) return res.status(503).json({ success: false, error: "Impossible d'enregistrer le profil." });
  return res.json({ success: true, profile: saved });
});

proRouter.get("/api/pro/missions", requireAuth, async (_req, res) => {
  const missions = await getRecords("pro_missions");
  return res.json({ success: true, count: missions.length, missions });
});

proRouter.post("/api/pro/missions", requireAuth, requireAdmin, validateBody(missionSchema), async (req, res) => {
  const id = `MSN-PRO-${crypto.randomUUID().slice(0, 8)}`;
  const mission = {
    id,
    title: req.body.title || "Nouvelle Intervention Technique Terrain",
    clientName: req.body.clientName || "Client Particulier",
    clientPhone: req.body.clientPhone || "",
    location: req.body.location || "Dakar",
    pole: req.body.pole || "Solaire & Réseau",
    rewardFCFA: Number(req.body.rewardFCFA || 75000),
    scheduledDate: req.body.scheduledDate || "À planifier",
    description: req.body.description || "Intervention technique sur site client au Sénégal.",
    urgency: req.body.urgency || "Standard",
    status: "DISPONIBLE",
    assignedPro: "En attente de technicien",
    createdAt: new Date().toISOString(),
  };
  const saved = await neonDbService.saveRecord("pro_missions", id, mission);
  if (!saved) return res.status(503).json({ success: false, error: "Impossible de publier la mission." });
  return res.json({ success: true, message: "Nouvelle offre de mission publiée.", mission: saved });
});

proRouter.post("/api/pro/missions/:id/accept", requireAuth, validateBody(z.object({ proName: z.string().max(255).optional() })), async (req, res) => {
  const updates = {
    status: "ACCEPTEE",
    assignedPro: req.body.proName || (req as any).user?.phone || "Prestataire Pro",
    acceptedAt: new Date().toISOString(),
  };
  const mission = await neonDbService.updateRecord(req.params.id, updates);
  if (!mission) return res.status(404).json({ success: false, error: "Mission introuvable." });
  return res.json({ success: true, message: `Mission ${req.params.id} acceptée.`, mission });
});

proRouter.put("/api/pro/missions/:id/status", requireAuth, validateBody(missionStatusSchema), async (req, res) => {
  const updates: Record<string, any> = { status: req.body.status };
  if (req.body.notes) updates.notes = req.body.notes;
  if (req.body.technicianReport) updates.technicianReport = req.body.technicianReport;
  if (req.body.completionPhoto) updates.completionPhoto = req.body.completionPhoto;
  if (req.body.status === "TERMINEE") updates.completedAt = new Date().toISOString();
  const mission = await neonDbService.updateRecord(req.params.id, updates);
  if (!mission) return res.status(404).json({ success: false, error: "Mission introuvable." });
  return res.json({ success: true, message: `Statut de la mission ${req.params.id} mis à jour.`, mission });
});

proRouter.get("/api/pro/stats", requireAuth, async (_req, res) => {
  const [missions, profiles, payouts] = await Promise.all([
    getRecords("pro_missions"),
    getRecords("pro_profile"),
    getRecords("pro_payouts"),
  ]);
  const profile = profiles[0] || {};
  const completed = missions.filter((mission: any) => mission.status === "TERMINEE");
  const active = missions.filter((mission: any) => ["ACCEPTEE", "EN_ROUTE", "SUR_SITE", "TRAVAUX_EN_COURS"].includes(mission.status));
  const available = missions.filter((mission: any) => mission.status === "DISPONIBLE");
  const earned = completed.reduce((sum: number, mission: any) => sum + Number(mission.rewardFCFA || 0), 0);
  const paidOut = payouts.reduce((sum: number, payout: any) => sum + Number(payout.amountFCFA || 0), 0);
  return res.json({
    success: true,
    stats: {
      ...profile,
      proName: profile.fullName || "Prestataire Pro",
      role: "PRESTATAIRE_PRO_AGREE",
      monthlyEarningsFCFA: earned,
      completedMissionsCount: completed.length,
      pendingMissionsCount: available.length,
      activeMissionsCount: active.length,
      availableBalanceFCFA: Math.max(0, earned - paidOut),
    },
  });
});

proRouter.get("/api/pro/earnings", requireAuth, async (_req, res) => {
  const [missions, payouts] = await Promise.all([getRecords("pro_missions"), getRecords("pro_payouts")]);
  const completed = missions.filter((mission: any) => mission.status === "TERMINEE");
  const totalEarnedFCFA = completed.reduce((sum: number, mission: any) => sum + Number(mission.rewardFCFA || 0), 0);
  const paidOutFCFA = payouts.reduce((sum: number, payout: any) => sum + Number(payout.amountFCFA || 0), 0);
  return res.json({
    success: true,
    financialSummary: { totalEarnedFCFA, paidOutFCFA, availableBalanceFCFA: Math.max(0, totalEarnedFCFA - paidOutFCFA), paymentMethods: ["WAVE", "ORANGE_MONEY", "FREE_MONEY"], completedMissionsCount: completed.length },
    payoutHistory: payouts,
    completedMissionsEarnings: completed,
  });
});

proRouter.post("/api/pro/payouts/request", requireAuth, validateBody(payoutSchema), async (req, res) => {
  const id = `PAY-PRO-${crypto.randomUUID().slice(0, 8)}`;
  const transactionRef = `${req.body.paymentMethod}-SN-${crypto.randomUUID().slice(0, 8)}`;
  const payout = { id, proName: (req as any).user?.phone || "Prestataire Pro", ...req.body, status: "EN_ATTENTE", transactionRef, requestedAt: new Date().toISOString() };
  const saved = await neonDbService.saveRecord("pro_payouts", id, payout);
  if (!saved) return res.status(503).json({ success: false, error: "Impossible d'enregistrer la demande de retrait." });
  return res.json({ success: true, message: "Demande de retrait enregistrée.", payout: saved, transactionRef });
});
