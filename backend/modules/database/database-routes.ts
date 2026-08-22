import crypto from "crypto";
import { Router } from "express";
import { requireAdmin, requireAuth, signJwt, verifyJwt } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";

export const databaseRouter = Router();

databaseRouter.get("/api/db/quotes", requireAuth, requireAdmin, async (_req, res) => {
  const quotes = await neonDbService.getAllQuotes();
  return res.json({ success: true, quotes });
});

databaseRouter.post("/api/db/quotes", requireAuth, requireAdmin, async (req, res) => {
  const quote = await neonDbService.saveQuote(req.body);
  if (!quote) return res.status(503).json({ success: false, error: "Impossible d'enregistrer le devis." });
  return res.json({ success: true, quote });
});

databaseRouter.get("/api/db/orders", requireAuth, requireAdmin, async (_req, res) => {
  const orders = await neonDbService.getAllOrders();
  return res.json({ success: true, orders });
});

databaseRouter.post("/api/db/orders", requireAuth, async (req, res) => {
  const order = await neonDbService.saveOrder(req.body);
  if (!order) return res.status(503).json({ success: false, error: "Impossible d'enregistrer la commande." });
  return res.json({ success: true, order });
});

databaseRouter.get("/api/db/users", requireAuth, requireAdmin, async (_req, res) => {
  return res.json({ success: true, users: await neonDbService.getAllUsers() });
});

databaseRouter.get("/api/db/products", async (_req, res) => {
  return res.json({ success: true, products: await neonDbService.getAllProducts() });
});

databaseRouter.post("/api/db/products", requireAuth, requireAdmin, async (req, res) => {
  const product = await neonDbService.saveProduct({ id: req.body.id || `PROD-${crypto.randomUUID().slice(0, 8)}`, ...req.body, createdAt: req.body.createdAt || new Date().toISOString() });
  if (!product) return res.status(503).json({ success: false, error: "Impossible d'enregistrer le produit." });
  return res.json({ success: true, product });
});

databaseRouter.put("/api/db/products/:id", requireAuth, requireAdmin, async (req, res) => {
  const product = await neonDbService.updateProduct(req.params.id, req.body);
  if (!product) return res.status(404).json({ success: false, error: "Produit introuvable." });
  return res.json({ success: true, product });
});

databaseRouter.delete("/api/db/products/:id", requireAuth, requireAdmin, async (req, res) => {
  if (!(await neonDbService.deleteProduct(req.params.id))) return res.status(404).json({ success: false, error: "Produit introuvable." });
  return res.json({ success: true, message: "Produit supprimé." });
});

databaseRouter.post("/api/db/users/sync", async (req, res) => {
  const requestedUser = req.body.user || (req.body.id || req.body.phone ? req.body : null);
  const pin = req.body.pin;
  if (!requestedUser) return res.status(400).json({ success: false, error: "Données utilisateur manquantes." });
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  const caller = token ? verifyJwt(token) : null;
  if (!caller && (typeof requestedUser.phone !== "string" || typeof pin !== "string" || !/^\d{4,12}$/.test(pin))) return res.status(401).json({ success: false, error: "Token ou PIN requis pour synchroniser un utilisateur." });
  if (caller && caller.role !== "ADMIN" && caller.sub !== requestedUser.id) return res.status(403).json({ success: false, error: "Vous ne pouvez synchroniser que votre propre compte." });
  const existing = requestedUser.phone ? await neonDbService.getUserByPhone(requestedUser.phone) : null;
  if (!caller && existing) return res.status(401).json({ success: false, error: "Authentifiez-vous avec votre PIN avant de synchroniser ce compte." });
  if (!caller) requestedUser.role = "CLIENT";
  const saved = await neonDbService.upsertUser(requestedUser, pin);
  if (!saved) return res.status(503).json({ success: false, error: "Impossible de synchroniser l'utilisateur." });
  return res.json({ success: true, user: saved, token: caller ? token : signJwt({ sub: requestedUser.id, phone: requestedUser.phone, role: requestedUser.role || "CLIENT" }) });
});
