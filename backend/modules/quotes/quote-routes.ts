import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";
import { validateBody } from "../../core/validation.ts";

export const quoteRouter = Router();

const quoteSchema = z.object({
  id: z.string().max(100).optional(),
  userId: z.string().max(100).optional(), userName: z.string().max(255).optional(), userPhone: z.string().max(50).optional(), userEmail: z.string().email().optional(), userRegion: z.string().max(100).optional(),
  pole: z.string().min(2).max(100), serviceTitle: z.string().min(2).max(255), description: z.string().max(10000).optional(), region: z.string().max(100).optional(), budgetFCFA: z.number().nonnegative().optional(), options: z.array(z.string().max(255)).optional(), timeframe: z.string().max(100).optional(), status: z.string().max(50).optional(),
}).passthrough();

const updateSchema = z.object({
  status: z.string().max(50).optional(), budgetFCFA: z.number().nonnegative().optional(), description: z.string().max(10000).optional(), proposalText: z.string().max(10000).optional(), proposal: z.string().max(10000).optional(), proposalAmountFCFA: z.number().nonnegative().optional(), proposalDetails: z.string().max(10000).optional(), clientDecision: z.string().max(50).optional(), clientNotes: z.string().max(5000).optional(), notes: z.string().max(5000).optional(),
}).passthrough();

const canAccess = (req: any, quote: any) => req.user?.role === "ADMIN" || quote.userId === req.user?.sub || quote.userPhone?.replace(/\D/g, "").slice(-9) === String(req.user?.phone || "").replace(/\D/g, "").slice(-9);

quoteRouter.get("/api/quotes", requireAuth, async (req, res) => {
  const quotes = await neonDbService.getAllQuotes();
  const visible = (req as any).user.role === "ADMIN" ? quotes : quotes.filter((quote: any) => canAccess(req, quote));
  return res.json({ success: true, count: visible.length, quotes: visible });
});

quoteRouter.post(["/api/quotes", "/api/quotes/submit"], requireAuth, validateBody(quoteSchema), async (req, res) => {
  const quoteId = req.body.id || await neonDbService.generateSequentialQuoteId();
  const quote = { ...req.body, id: quoteId, userId: req.body.userId || (req as any).user.sub, userName: req.body.userName || "Client", userPhone: req.body.userPhone || (req as any).user.phone || "", createdAt: req.body.createdAt || new Date().toISOString(), status: req.body.status || "EN_ATTENTE" };
  if ((req as any).user.role !== "ADMIN" && quote.userId !== (req as any).user.sub) return res.status(403).json({ success: false, error: "Vous ne pouvez soumettre qu'un devis pour votre compte." });
  const saved = await neonDbService.saveQuote(quote);
  if (!saved) return res.status(503).json({ success: false, error: "Impossible d'enregistrer le devis." });
  return res.json({ success: true, quoteId, message: "Votre demande de devis a été enregistrée avec succès.", data: saved });
});

quoteRouter.put("/api/quotes/:id", requireAuth, validateBody(updateSchema), async (req, res) => {
  const quotes = await neonDbService.getAllQuotes();
  const current = quotes.find((quote: any) => quote.id === req.params.id);
  if (!current) return res.status(404).json({ success: false, error: "Devis introuvable." });
  if (!canAccess(req, current)) return res.status(403).json({ success: false, error: "Accès refusé." });
  const updated = await neonDbService.updateQuote(req.params.id, req.body);
  if (!updated) return res.status(503).json({ success: false, error: "Impossible de mettre à jour le devis." });
  return res.json({ success: true, message: `Devis ${req.params.id} mis à jour.`, quote: updated });
});

quoteRouter.put("/api/quotes/:id/proposal", requireAuth, validateBody(updateSchema), async (req, res) => {
  if ((req as any).user.role !== "ADMIN") return res.status(403).json({ success: false, error: "Accès administrateur requis." });
  const updated = await neonDbService.updateQuote(req.params.id, { ...req.body, status: req.body.status || "PROPOSITION_ENVOYEE", proposalText: req.body.proposalText || req.body.proposal || "", proposalAmountFCFA: req.body.proposalAmountFCFA || req.body.budgetFCFA });
  if (!updated) return res.status(404).json({ success: false, error: "Devis introuvable." });
  return res.json({ success: true, message: `Proposition commerciale enregistrée pour le devis ${req.params.id}.`, quote: updated });
});

quoteRouter.put("/api/quotes/:id/decision", requireAuth, validateBody(z.object({ decision: z.enum(["ACCEPTE", "REFUSE"]), notes: z.string().max(5000).optional() })), async (req, res) => {
  const quotes = await neonDbService.getAllQuotes();
  const current = quotes.find((quote: any) => quote.id === req.params.id);
  if (!current) return res.status(404).json({ success: false, error: "Devis introuvable." });
  if (!canAccess(req, current)) return res.status(403).json({ success: false, error: "Accès refusé." });
  const updated = await neonDbService.updateQuote(req.params.id, { status: req.body.decision === "ACCEPTE" ? "VALIDE" : "REFUSE", clientDecision: req.body.decision === "ACCEPTE" ? "ACCEPTED" : "REJECTED", clientNotes: req.body.notes || "" });
  if (!updated) return res.status(503).json({ success: false, error: "Impossible d'enregistrer la décision." });
  return res.json({ success: true, quote: updated });
});

quoteRouter.delete("/api/quotes/:id", requireAuth, async (req, res) => {
  const quotes = await neonDbService.getAllQuotes();
  const current = quotes.find((quote: any) => quote.id === req.params.id);
  if (!current) return res.status(404).json({ success: false, error: "Devis introuvable." });
  if (!canAccess(req, current)) return res.status(403).json({ success: false, error: "Accès refusé." });
  if (!(await neonDbService.deleteQuote(req.params.id))) return res.status(503).json({ success: false, error: "Impossible de supprimer le devis." });
  return res.json({ success: true, message: `Devis ${req.params.id} supprimé.` });
});
