import crypto from "crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAdmin, requireAuth } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";
import { validateBody } from "../../core/validation.ts";

export const ambassadorRouter = Router();

const applicationSchema = z.object({
  fullName: z.string().min(2).max(255), email: z.string().email(), phone: z.string().min(8).max(50),
  country: z.string().max(100).optional(), city: z.string().max(100).optional(), profession: z.string().max(255).optional(),
  experience: z.string().max(5000).optional(), skills: z.array(z.string().max(255)).optional(), contactDomains: z.array(z.string().max(100)).optional(),
  socialNetworks: z.record(z.string(), z.string().max(500)).optional(), motivation: z.string().max(5000).optional(),
  cvUrl: z.string().max(1000).optional(), linkedinUrl: z.string().max(1000).optional(), portfolioUrl: z.string().max(1000).optional(), githubUrl: z.string().max(1000).optional(), avatarUrl: z.string().max(1000).optional(),
}).passthrough();

const prospectSchema = z.object({
  ambassadorId: z.string().max(100).optional(), ambassadorName: z.string().max(255).optional(), ambassadorCode: z.string().max(100).optional(),
  companyName: z.string().min(2).max(255), contactName: z.string().min(2).max(255), phone: z.string().min(8).max(50), email: z.string().email().optional(),
  sector: z.string().max(150).optional(), city: z.string().max(100).optional(), clientNeed: z.string().max(5000).optional(), estimatedBudgetFCFA: z.number().nonnegative().optional(), source: z.string().max(100).optional(), notes: z.string().max(5000).optional(),
}).passthrough();

const statusSchema = z.object({ status: z.string().min(2).max(80), signedAmountFCFA: z.number().nonnegative().optional(), commissionRatePercent: z.number().positive().max(100).optional() }).passthrough();

const records = (collection: string) => neonDbService.getRecords(collection);

ambassadorRouter.post("/api/ambassadors/apply", validateBody(applicationSchema), async (req, res) => {
  const id = `AMB-APP-${crypto.randomUUID().slice(0, 8)}`;
  const application = { ...req.body, country: req.body.country || "Sénégal", city: req.body.city || "Dakar", profession: req.body.profession || "Ambassadeur Partenaire", experience: req.body.experience || "Recommandation de projets B2B", skills: req.body.skills || [], contactDomains: req.body.contactDomains || [], socialNetworks: req.body.socialNetworks || {}, motivation: req.body.motivation || "Développer le réseau SEN AURA TECH", status: "EN_ATTENTE", createdAt: new Date().toISOString() };
  const saved = await neonDbService.saveRecord("ambassador_applications", id, application);
  if (!saved) return res.status(503).json({ success: false, message: "Impossible d'enregistrer la candidature." });
  return res.json({ success: true, application: saved, message: "Votre candidature a été enregistrée avec succès." });
});

ambassadorRouter.get("/api/ambassadors/applications", requireAuth, requireAdmin, async (_req, res) => {
  return res.json({ success: true, applications: await records("ambassador_applications") });
});

ambassadorRouter.post("/api/ambassadors/applications/:id/status", requireAuth, requireAdmin, async (req, res) => {
  const applications = await records("ambassador_applications");
  const application = applications.find((item: any) => item.id === req.params.id);
  if (!application) return res.status(404).json({ success: false, message: "Candidature introuvable." });
  const updates = { status: req.body.status, tier: req.body.tier || "GOLD", commissionRatePercent: Number(req.body.commissionRatePercent || 15), feedbackNotes: req.body.feedbackNotes, ...(req.body.status === "VALIDE" ? { ambassadorCode: req.body.ambassadorCode || application.ambassadorCode || `SAT-AMB-${crypto.randomUUID().slice(0, 8)}` } : {}) };
  const saved = await neonDbService.saveRecord("ambassador_applications", req.params.id, { ...application, ...updates });
  if (!saved) return res.status(503).json({ success: false, message: "Impossible de mettre à jour la candidature." });
  return res.json({ success: true, application: saved, message: `Statut mis à jour : ${updates.status}` });
});

ambassadorRouter.delete("/api/ambassadors/applications/:id", requireAuth, requireAdmin, async (req, res) => {
  if (!(await neonDbService.deleteRecord(req.params.id))) return res.status(404).json({ success: false, message: "Candidature introuvable." });
  return res.json({ success: true, message: "Candidature supprimée." });
});

ambassadorRouter.post("/api/ambassadors/prospects", requireAuth, validateBody(prospectSchema), async (req, res) => {
  const existing = (await records("ambassador_prospects")).find((item: any) => item.phone?.replace(/\s+/g, "") === req.body.phone.replace(/\s+/g, "") || item.companyName?.toLowerCase().trim() === req.body.companyName.toLowerCase().trim());
  if (existing) return res.status(409).json({ success: false, conflict: true, existingProspectCode: existing.id, registeredAt: existing.createdAt, registeredByAmbassador: existing.ambassadorCode === req.body.ambassadorCode ? "Vous-même" : "Un autre ambassadeur du réseau", message: "Ce prospect est déjà enregistré dans le réseau." });
  const id = `SAT-P-${crypto.randomUUID().slice(0, 8)}`;
  const prospect = { ...req.body, ambassadorId: req.body.ambassadorId || (req as any).user.sub, ambassadorName: req.body.ambassadorName || "Ambassadeur SEN AURA", ambassadorCode: req.body.ambassadorCode || req.body.ambassadorId, sector: req.body.sector || "Entreprises", city: req.body.city || "Dakar", estimatedBudgetFCFA: req.body.estimatedBudgetFCFA || 500000, status: "NOUVEAU", createdAt: new Date().toISOString() };
  const saved = await neonDbService.saveRecord("ambassador_prospects", id, prospect);
  if (!saved) return res.status(503).json({ success: false, message: "Impossible d'enregistrer le prospect." });
  return res.json({ success: true, prospect: saved, message: `Prospect enregistré sous ${id}.` });
});

ambassadorRouter.get("/api/ambassadors/prospects/:ambassadorId?", requireAuth, async (req, res) => {
  const all = await records("ambassador_prospects");
  const id = req.params.ambassadorId;
  const prospects = !id || id === "all" ? all : all.filter((item: any) => item.ambassadorId === id || item.ambassadorCode === id);
  return res.json({ success: true, prospects });
});

ambassadorRouter.put("/api/ambassadors/prospects/:prospectId", requireAuth, validateBody(prospectSchema.partial()), async (req, res) => {
  const current = (await records("ambassador_prospects")).find((item: any) => item.id === req.params.prospectId);
  if (!current) return res.status(404).json({ success: false, message: "Prospect introuvable." });
  const saved = await neonDbService.saveRecord("ambassador_prospects", req.params.prospectId, { ...current, ...req.body, updatedAt: new Date().toISOString() });
  return res.json({ success: true, prospect: saved, message: "Prospect mis à jour." });
});

ambassadorRouter.delete("/api/ambassadors/prospects/:prospectId", requireAuth, async (req, res) => {
  if (!(await neonDbService.deleteRecord(req.params.prospectId))) return res.status(404).json({ success: false, message: "Prospect introuvable." });
  return res.json({ success: true, message: "Prospect supprimé." });
});

ambassadorRouter.put("/api/ambassadors/prospects/:prospectId/status", requireAuth, validateBody(statusSchema), async (req, res) => {
  const current = (await records("ambassador_prospects")).find((item: any) => item.id === req.params.prospectId);
  if (!current) return res.status(404).json({ success: false, message: "Prospect introuvable." });
  const saved = await neonDbService.saveRecord("ambassador_prospects", req.params.prospectId, { ...current, status: req.body.status, updatedAt: new Date().toISOString() });
  if ((req.body.status === "PROJET_SIGNE" || req.body.status === "PAYE") && (req.body.signedAmountFCFA || current.estimatedBudgetFCFA)) {
    const amount = Number(req.body.signedAmountFCFA || current.estimatedBudgetFCFA);
    const rate = Number(req.body.commissionRatePercent || (amount >= 10000000 ? 15 : amount >= 3000000 ? 12 : 10));
    await neonDbService.saveRecord("ambassador_commissions", `COM-SAT-${crypto.randomUUID().slice(0, 8)}`, { ambassadorId: current.ambassadorId, ambassadorName: current.ambassadorName, prospectId: current.id, projectName: `${current.clientNeed || "Projet"} - ${current.companyName}`, clientName: current.companyName, projectAmountFCFA: amount, commissionRatePercent: rate, commissionAmountFCFA: Math.round(amount * rate / 100), status: "COMMISSION_VALIDEE", createdAt: new Date().toISOString() });
  }
  return res.json({ success: true, prospect: saved, message: `Statut mis à jour : ${req.body.status}` });
});

ambassadorRouter.get("/api/ambassadors/commissions/:ambassadorId?", requireAuth, async (req, res) => {
  const all = await records("ambassador_commissions");
  const id = req.params.ambassadorId;
  const commissions = !id || id === "all" ? all : all.filter((item: any) => item.ambassadorId === id);
  const totalEarnedFCFA = commissions.filter((item: any) => ["PAYE", "COMMISSION_VALIDEE"].includes(item.status)).reduce((sum: number, item: any) => sum + Number(item.commissionAmountFCFA || 0), 0);
  const paidFCFA = commissions.filter((item: any) => item.status === "PAYE").reduce((sum: number, item: any) => sum + Number(item.commissionAmountFCFA || 0), 0);
  return res.json({ success: true, commissions, summary: { totalEarnedFCFA, pendingFCFA: commissions.filter((item: any) => item.status === "EN_ATTENTE_PAIEMENT_CLIENT").reduce((sum: number, item: any) => sum + Number(item.commissionAmountFCFA || 0), 0), paidFCFA, availableForWithdrawalFCFA: totalEarnedFCFA - paidFCFA } });
});

ambassadorRouter.put("/api/ambassadors/commissions/:commId/status", requireAuth, requireAdmin, async (req, res) => {
  const current = (await records("ambassador_commissions")).find((item: any) => item.id === req.params.commId);
  if (!current) return res.status(404).json({ success: false, message: "Commission introuvable." });
  const saved = await neonDbService.saveRecord("ambassador_commissions", req.params.commId, { ...current, ...req.body, ...(req.body.status === "PAYE" ? { paidAt: new Date().toISOString(), paymentMethod: req.body.paymentMethod || "WAVE", transactionRef: req.body.transactionRef || `TX-SAT-${crypto.randomUUID().slice(0, 8)}` } : {}) });
  return res.json({ success: true, commission: saved });
});

ambassadorRouter.get("/api/ambassadors/payouts", requireAuth, requireAdmin, async (_req, res) => res.json({ success: true, payouts: await records("ambassador_payouts") }));

ambassadorRouter.post("/api/ambassadors/payouts/request", requireAuth, async (req, res) => {
  const id = `PAY-SAT-${crypto.randomUUID().slice(0, 8)}`;
  const payout = { id, ambassadorId: req.body.ambassadorId || (req as any).user.sub, ambassadorName: req.body.ambassadorName || "Ambassadeur SEN AURA", amountFCFA: Number(req.body.amountFCFA), payoutMethod: req.body.payoutMethod || "WAVE", payoutPhone: req.body.payoutPhone, status: "EN_ATTENTE", requestedAt: new Date().toISOString() };
  const saved = await neonDbService.saveRecord("ambassador_payouts", id, payout);
  if (!saved) return res.status(503).json({ success: false, message: "Impossible d'enregistrer le retrait." });
  return res.json({ success: true, payout: saved, message: "Demande de retrait enregistrée." });
});

ambassadorRouter.post("/api/ambassadors/payouts/:payoutId/process", requireAuth, requireAdmin, async (req, res) => {
  const current = (await records("ambassador_payouts")).find((item: any) => item.id === req.params.payoutId);
  if (!current) return res.status(404).json({ success: false, message: "Demande de retrait introuvable." });
  const saved = await neonDbService.saveRecord("ambassador_payouts", req.params.payoutId, { ...current, status: "PAYE", transactionRef: req.body.transactionRef || `TX-SAT-${crypto.randomUUID().slice(0, 8)}`, notes: req.body.notes, processedAt: new Date().toISOString() });
  return res.json({ success: true, payout: saved });
});

ambassadorRouter.get("/api/ambassadors/stats", requireAuth, requireAdmin, async (_req, res) => {
  const [applications, prospects, commissions, payouts] = await Promise.all([records("ambassador_applications"), records("ambassador_prospects"), records("ambassador_commissions"), records("ambassador_payouts")]);
  return res.json({ success: true, stats: { totalAmbassadors: applications.filter((item: any) => item.status === "VALIDE").length, pendingApplications: applications.filter((item: any) => item.status === "EN_ATTENTE").length, totalProspects: prospects.length, signedDeals: prospects.filter((item: any) => ["PROJET_SIGNE", "PAYE"].includes(item.status)).length, totalPipelineFCFA: prospects.reduce((sum: number, item: any) => sum + Number(item.estimatedBudgetFCFA || 0), 0), totalCommissionsPaidFCFA: commissions.filter((item: any) => item.status === "PAYE").reduce((sum: number, item: any) => sum + Number(item.commissionAmountFCFA || 0), 0), pendingPayoutsCount: payouts.filter((item: any) => item.status === "EN_ATTENTE").length, pendingPayoutsAmountFCFA: payouts.filter((item: any) => item.status === "EN_ATTENTE").reduce((sum: number, item: any) => sum + Number(item.amountFCFA || 0), 0) } });
});

ambassadorRouter.get("/api/ambassadors/leaderboard", requireAuth, async (_req, res) => {
  const [prospects, commissions] = await Promise.all([records("ambassador_prospects"), records("ambassador_commissions")]);
  const byAmbassador = new Map<string, any>();
  prospects.forEach((item: any) => { const key = item.ambassadorCode || item.ambassadorId; const row = byAmbassador.get(key) || { code: key, name: item.ambassadorName || key, city: item.city || "", projectsCount: 0, commissionsEarnedFCFA: 0, tier: "BRONZE" }; if (["PROJET_SIGNE", "PAYE"].includes(item.status)) row.projectsCount += 1; byAmbassador.set(key, row); });
  commissions.forEach((item: any) => { const row = byAmbassador.get(item.ambassadorId); if (row) row.commissionsEarnedFCFA += Number(item.commissionAmountFCFA || 0); });
  const leaderboard = [...byAmbassador.values()].sort((a, b) => b.commissionsEarnedFCFA - a.commissionsEarnedFCFA).map((item, index) => ({ ...item, rank: index + 1, badge: index === 0 ? "Gold Star" : "Challenger" }));
  return res.json({ success: true, leaderboard });
});
