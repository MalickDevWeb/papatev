import crypto from "crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";
import { validateBody } from "../../core/validation.ts";

export const partnersRouter = Router();

const applicationSchema = z.object({
  name: z.string().min(2).max(255), email: z.string().email(), phone: z.string().min(8).max(50),
  company: z.string().max(255).optional(), domain: z.string().max(150).optional(), city: z.string().max(100).optional(), motivation: z.string().max(5000).optional(),
});

const projectSchema = z.object({
  title: z.string().min(2).max(255).optional(), partnerCompany: z.string().max(255).optional(), contactName: z.string().max(255).optional(), contactPhone: z.string().max(50).optional(), estimatedValueFCFA: z.number().positive().optional(),
}).passthrough();

partnersRouter.post("/api/partners/apply", validateBody(applicationSchema), async (req, res) => {
  const id = `PARTNER-${crypto.randomUUID().slice(0, 8)}`;
  const partner = { id, ...req.body, status: "EN_ATTENTE", createdAt: new Date().toISOString() };
  const saved = await neonDbService.savePartner(partner);
  if (!saved) return res.status(503).json({ success: false, error: "Impossible d'enregistrer la candidature." });
  return res.json({ success: true, partnerId: id, message: "Votre candidature de partenariat a bien été enregistrée." });
});

partnersRouter.get("/api/partner/projects", requireAuth, async (_req, res) => {
  const projects = await neonDbService.getRecords("partner_projects");
  return res.json({ success: true, count: projects.length, projects });
});

partnersRouter.post("/api/partner/projects", requireAuth, validateBody(projectSchema), async (req, res) => {
  const id = `PRJ-PRT-${crypto.randomUUID().slice(0, 8)}`;
  const estimated = Number(req.body.estimatedValueFCFA || 15000000);
  const project = { ...req.body, id, partnerCompany: req.body.partnerCompany || "Partenaire SEN AURA", contactName: req.body.contactName || "Contact partenaire", contactPhone: req.body.contactPhone || "", estimatedValueFCFA: estimated, partnerCommissionFCFA: Math.round(estimated * 0.08), status: "EN_COURS_VALIDATION", createdAt: new Date().toISOString() };
  const saved = await neonDbService.saveRecord("partner_projects", id, project);
  if (!saved) return res.status(503).json({ success: false, error: "Impossible d'enregistrer le projet." });
  return res.json({ success: true, message: "Projet B2B soumis à la direction SEN AURA TECH.", project: saved });
});

partnersRouter.get("/api/partner/stats", requireAuth, async (_req, res) => {
  const [projects, payouts] = await Promise.all([neonDbService.getRecords("partner_projects"), neonDbService.getRecords("partner_payouts")]);
  const pipeline = projects.reduce((sum: number, project: any) => sum + Number(project.estimatedValueFCFA || 0), 0);
  const commissions = projects.reduce((sum: number, project: any) => sum + Number(project.partnerCommissionFCFA || 0), 0);
  const paid = payouts.reduce((sum: number, payout: any) => sum + Number(payout.amountFCFA || 0), 0);
  return res.json({ success: true, stats: { activeProjectsCount: projects.length, totalPipelineFCFA: pipeline, totalPipelineFormatted: `${pipeline.toLocaleString()} FCFA`, totalCommissionsFCFA: commissions, totalCommissionsFormatted: `${commissions.toLocaleString()} FCFA`, paidOutFCFA: paid, availableBalanceFCFA: Math.max(0, commissions - paid), availableBalanceFormatted: `${Math.max(0, commissions - paid).toLocaleString()} FCFA`, role: "PARTENAIRE_INTEGRATEUR_B2B" } });
});

partnersRouter.post("/api/partner/payouts/request", requireAuth, async (req, res) => {
  const id = `PAY-PRT-${crypto.randomUUID().slice(0, 8)}`;
  const payout = { id, partnerCompany: req.body.partnerCompany || "Partenaire SEN AURA", amountFCFA: Number(req.body.amountFCFA), paymentMethod: req.body.paymentMethod || "VIREMENT_BANCAIRE_UEMOA", accountRef: req.body.accountRef || "", status: "EN_COURS_TRAITEMENT", requestedAt: new Date().toISOString() };
  const saved = await neonDbService.saveRecord("partner_payouts", id, payout);
  if (!saved) return res.status(503).json({ success: false, error: "Impossible d'enregistrer la demande de virement." });
  return res.json({ success: true, payout: saved, message: "Demande de virement partenaire enregistrée." });
});
