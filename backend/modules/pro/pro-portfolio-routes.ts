import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";
import { validateBody } from "../../core/validation.ts";

export const proPortfolioRouter = Router();

const portfolioSchema = z.object({
  proId: z.string().max(100).optional(),
  proName: z.string().max(255).optional(),
  title: z.string().min(2).max(255).optional(),
  description: z.string().max(5000).optional(),
  category: z.string().max(100).optional(),
  imageUrl: z.string().max(1000).optional(),
  mediaUrl: z.string().max(1000).optional(),
  completionDate: z.string().max(50).optional(),
  location: z.string().max(255).optional(),
}).passthrough();

proPortfolioRouter.get("/api/pro/portfolio", requireAuth, async (req, res) => {
  try {
    const portfolio = await neonDbService.getProPortfolio(String(req.query.proId || (req as any).user?.sub || ""));
    return res.json({ success: true, portfolio });
  } catch (error) {
    console.error("[pro/portfolio GET] Neon error:", error);
    return res.status(503).json({ success: false, error: "Portfolio indisponible.", portfolio: [] });
  }
});

proPortfolioRouter.post("/api/pro/portfolio", requireAuth, validateBody(portfolioSchema), async (req, res) => {
  const proId = req.body.proId || (req as any).user?.sub;
  if (!proId) return res.status(400).json({ success: false, error: "Identifiant prestataire manquant." });

  try {
    const portfolio = await neonDbService.createProPortfolio({
      ...req.body,
      proId,
      proName: req.body.proName || (req as any).user?.phone || "Prestataire",
    });
    if (!portfolio) return res.status(503).json({ success: false, error: "Impossible de créer la réalisation." });
    return res.json({ success: true, portfolio });
  } catch (error) {
    console.error("[pro/portfolio POST] Neon error:", error);
    return res.status(503).json({ success: false, error: "Impossible de créer la réalisation." });
  }
});

proPortfolioRouter.put("/api/pro/portfolio/:id", requireAuth, validateBody(portfolioSchema), async (req, res) => {
  try {
    const portfolio = await neonDbService.updateProPortfolio(req.params.id, req.body);
    if (!portfolio) return res.status(404).json({ success: false, error: "Réalisation introuvable." });
    return res.json({ success: true, portfolio });
  } catch (error) {
    console.error("[pro/portfolio PUT] Neon error:", error);
    return res.status(503).json({ success: false, error: "Impossible de mettre à jour la réalisation." });
  }
});

proPortfolioRouter.delete("/api/pro/portfolio/:id", requireAuth, async (req, res) => {
  try {
    const deleted = await neonDbService.deleteProPortfolio(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, error: "Réalisation introuvable." });
    return res.json({ success: true, message: "Réalisation supprimée avec succès." });
  } catch (error) {
    console.error("[pro/portfolio DELETE] Neon error:", error);
    return res.status(503).json({ success: false, error: "Impossible de supprimer la réalisation." });
  }
});
