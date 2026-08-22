import { Router } from "express";
import { z } from "zod";
import { requireAdmin, requireAuth, signJwt } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";
import { validateBody } from "../../core/validation.ts";

export const profileRouter = Router();

const profileSchema = z.object({
  id: z.string().max(150).optional(),
  profileType: z.enum(["VENDEUR", "PROFESSIONAL", "FORMATEUR", "AMBASSADOR"]),
  status: z.string().max(50).optional(),
  displayName: z.string().max(255).optional(),
  companyOrBoutiqueName: z.string().max(255).optional(),
  academyName: z.string().max(255).optional(),
  professionOrCategory: z.string().max(255).optional(),
  bioOrDescription: z.string().max(5000).optional(),
  region: z.string().max(100).optional(),
  address: z.string().max(500).optional(),
}).passthrough();

const subscriptionSchema = z.object({
  planId: z.string().min(1).max(100),
  planName: z.string().min(1).max(255),
  billingCycle: z.string().max(30).optional(),
  priceFCFA: z.number().nonnegative().optional(),
  paymentMethod: z.string().max(50).optional(),
  status: z.string().max(50).optional(),
  trialEndsAt: z.string().optional(),
  expiresAt: z.string().optional(),
  features: z.array(z.string().max(255)).optional(),
  autoRenew: z.boolean().optional(),
}).passthrough();

profileRouter.get("/api/profiles", requireAuth, async (req, res) => {
  const profiles = await neonDbService.getUserProfiles((req as any).user.sub);
  return res.json({ success: true, profiles });
});

profileRouter.post("/api/profiles", requireAuth, validateBody(z.object({ profile: profileSchema, subscription: subscriptionSchema })), async (req, res) => {
  if (["CLIENT", "ADMIN"].includes(req.body.profile.profileType)) return res.status(400).json({ success: false, error: "Ce profil ne nécessite pas d'abonnement." });
  const result = await neonDbService.upsertUserProfile((req as any).user.sub, req.body.profile, { ...req.body.subscription, status: "PENDING_PAYMENT" });
  if (!result) return res.status(503).json({ success: false, error: "Erreur lors de la demande d'activation du profil." });
  return res.status(201).json({ success: true, ...result });
});

profileRouter.get("/api/admin/profiles", requireAuth, requireAdmin, async (_req, res) => {
  return res.json({ success: true, profiles: await neonDbService.getAllUserProfiles() });
});

profileRouter.post("/api/profiles/:id/switch", requireAuth, async (req, res) => {
  const profiles = await neonDbService.getUserProfiles((req as any).user.sub);
  const profile = profiles.find((item: any) => item.id === req.params.id);
  const subscription = profile?.subscriptions?.find((item: any) => ["ACTIVE", "TRIAL"].includes(item.status));
  if (!profile || profile.status !== "ACTIVE" || !subscription) return res.status(403).json({ success: false, error: "Ce profil n'est pas actif ou son abonnement n'est pas valide." });
  const token = signJwt({ sub: (req as any).user.sub, phone: (req as any).user.phone, email: (req as any).user.email, role: profile.profile_type, activeProfile: profile.profile_type, profileId: profile.id });
  return res.json({ success: true, activeProfile: profile.profile_type, profile, token });
});

profileRouter.put("/api/admin/profiles/:id/status", requireAuth, requireAdmin, async (req, res) => {
  if (!["ACTIVE", "PENDING", "SUSPENDED"].includes(req.body?.status)) return res.status(400).json({ success: false, error: "Statut de profil invalide." });
  const profile = await neonDbService.setProfileSubscriptionStatus(req.params.id, req.body.status, (req as any).user.sub);
  if (!profile) return res.status(404).json({ success: false, error: "Profil introuvable." });
  return res.json({ success: true, profile });
});

profileRouter.delete("/api/admin/profiles/:id", requireAuth, requireAdmin, async (req, res) => {
  if (!(await neonDbService.deleteUserProfile(req.params.id))) return res.status(404).json({ success: false, error: "Profil introuvable." });
  return res.json({ success: true, message: "Profil supprimé." });
});
