import { Router } from "express";
import { hashPassword, signJwt, verifyPassword } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";

export const authRouter = Router();

authRouter.post("/api/auth/verify-pin", async (req, res) => {
  const { phone, pin } = req.body;
  if (!phone || !pin) return res.status(400).json({ success: false, error: "Téléphone et PIN requis." });
  const ipSecurityDisabled = process.env.DISABLE_IP_SECURITY === "true";
  const ip = req.ip || req.socket.remoteAddress || "0.0.0.0";

  try {
    const status = ipSecurityDisabled ? { blocked: false } : await neonDbService.getSecurityStatus(ip);
    if (status.blocked) {
      return res.status(403).json({ success: false, error: "Accès bloqué. Trop de tentatives suspectes détectées." });
    }

    const dbUser = await neonDbService.getUserByPhone(phone);
    if (!dbUser) {
      return res.status(404).json({ success: false, error: "Ce numéro n'a pas encore de compte configuré." });
    }

    const pinMatches = dbUser.pin && dbUser.pin.includes(":")
      ? await verifyPassword(pin, dbUser.pin)
      : dbUser.pin === pin;

    if (!pinMatches) {
      const attemptResult = ipSecurityDisabled
        ? { blocked: false }
        : await neonDbService.recordFailedAttempt(ip, phone);
      if (attemptResult.blocked) {
        return res.status(403).json({ success: false, error: "Trop de tentatives. Adresse IP temporairement bloquée." });
      }
      return res.status(401).json({ success: false, error: "Code PIN incorrect." });
    }

    if (dbUser.pin === pin) {
      await neonDbService.updateUserPinHash(dbUser.id, await hashPassword(pin));
    }
    if (!ipSecurityDisabled) await neonDbService.resetFailedAttempts(ip);

    return res.json({
      success: true,
      account: {
        id: dbUser.id,
        phone: dbUser.phone,
        cleanPhone: dbUser.phone.replace(/\D/g, "").slice(-9),
        email: dbUser.email,
        fullName: dbUser.full_name,
        role: dbUser.role || "CLIENT",
        region: dbUser.region || "Dakar",
        proStatus: dbUser.data?.proStatus,
        proApproved: dbUser.data?.proApproved,
        trialExpiresAt: dbUser.data?.trialExpiresAt,
        proFreeTrialActive: dbUser.data?.proFreeTrialActive,
      },
      token: signJwt({ sub: dbUser.id, phone: dbUser.phone, role: dbUser.role || "CLIENT", email: dbUser.email }),
    });
  } catch (error) {
    console.warn("Neon DB verify-pin error:", error);
    const isMissingDatabaseUrl = (error as any)?.message?.includes("DATABASE_URL");
    return res.status(isMissingDatabaseUrl ? 503 : 500).json({
      success: false,
      error: isMissingDatabaseUrl ? "Connexion impossible : la base de données n'est pas configurée sur le serveur." : "Erreur interne de sécurité.",
    });
  }
});
