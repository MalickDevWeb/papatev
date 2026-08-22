import crypto from "crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAdmin, requireAuth } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";
import { validateBody } from "../../core/validation.ts";

export const marketplaceRouter = Router();

const bookingSchema = z.object({
  clientId: z.string().max(100).optional(),
  clientName: z.string().min(2).max(255).optional(),
  clientPhone: z.string().max(50).optional(),
  proId: z.string().max(100).optional(),
  proName: z.string().max(255).optional(),
  proCategory: z.string().max(100).optional(),
  service: z.string().max(255).optional(),
  date: z.string().max(30).optional(),
  time: z.string().max(30).optional(),
  region: z.string().max(100).optional(),
  address: z.string().max(255).optional(),
  description: z.string().max(2000).optional(),
  estimatedFCFA: z.number().nonnegative().optional(),
  amountFCFA: z.number().nonnegative().optional(),
});

marketplaceRouter.get("/api/db/providers", async (_req, res) => {
  try {
    const providers = await neonDbService.getAllProviders();
    return res.json({ success: true, providers });
  } catch (error) {
    console.error("[marketplace/providers GET] Neon error:", error);
    return res.status(503).json({ success: false, error: "Catalogue des professionnels indisponible.", providers: [] });
  }
});

marketplaceRouter.post("/api/db/providers", requireAuth, requireAdmin, async (req, res) => {
  try {
    const provider = await neonDbService.saveProvider(req.body);
    return res.json({ success: true, provider });
  } catch (error) {
    console.error("[marketplace/providers POST] Neon error:", error);
    return res.status(500).json({ success: false, error: "Impossible d'enregistrer le professionnel." });
  }
});

marketplaceRouter.post("/api/db/providers/sync", requireAuth, async (req, res) => {
  if (!req.body?.provider) {
    return res.status(400).json({ success: false, error: "Provider data required" });
  }

  try {
    const provider = await neonDbService.saveProvider(req.body.provider);
    return res.json({ success: true, provider });
  } catch (error) {
    console.error("[marketplace/providers/sync POST] Neon error:", error);
    return res.status(500).json({ success: false, error: "Impossible de synchroniser le professionnel." });
  }
});

marketplaceRouter.get("/api/marketplace/pros", async (_req, res) => {
  try {
    const pros = await neonDbService.getAllProviders();
    return res.json({ success: true, pros });
  } catch (error) {
    console.error("[marketplace/pros GET] Neon error:", error);
    return res.status(503).json({ success: false, error: "Marketplace indisponible.", pros: [] });
  }
});

marketplaceRouter.post("/api/marketplace/book", validateBody(bookingSchema), async (req, res) => {
  const bookingId = `SAT-RES-${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = new Date().toISOString();
  const booking = {
    id: bookingId,
    clientId: req.body.clientId || "GUEST",
    clientName: req.body.clientName || "Client",
    clientPhone: req.body.clientPhone || "",
    proId: req.body.proId || "PRO-UNKNOWN",
    proName: req.body.proName || "Technicien",
    proCategory: req.body.proCategory || req.body.service || "Intervention Technique",
    date: req.body.date || createdAt.slice(0, 10),
    time: req.body.time || "10:00",
    region: req.body.region || req.body.address || "Dakar",
    address: req.body.address || req.body.region || "Dakar",
    description: req.body.description || req.body.service || "Intervention Technique",
    estimatedFCFA: Number(req.body.estimatedFCFA || req.body.amountFCFA || 50000),
    status: "CONFIRMEE",
    createdAt,
  };

  try {
    const savedBooking = await neonDbService.saveBooking(booking);
    if (!savedBooking) {
      return res.status(503).json({ success: false, error: "Impossible d'enregistrer la réservation." });
    }
    return res.json({ success: true, bookingId, booking });
  } catch (error) {
    console.error("[marketplace/book POST] Neon error:", error);
    return res.status(503).json({ success: false, error: "Impossible d'enregistrer la réservation." });
  }
});

marketplaceRouter.get("/api/db/bookings", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const bookings = await neonDbService.getAllBookings();
    return res.json({ success: true, bookings });
  } catch (error) {
    console.error("[marketplace/bookings GET] Neon error:", error);
    return res.status(503).json({ success: false, error: "Réservations indisponibles.", bookings: [] });
  }
});

marketplaceRouter.post("/api/db/bookings", requireAuth, validateBody(bookingSchema), async (req, res) => {
  try {
    const booking = await neonDbService.saveBooking(req.body);
    if (!booking) {
      return res.status(503).json({ success: false, error: "Impossible d'enregistrer la réservation." });
    }
    return res.json({ success: true, booking });
  } catch (error) {
    console.error("[marketplace/bookings POST] Neon error:", error);
    return res.status(503).json({ success: false, error: "Impossible d'enregistrer la réservation." });
  }
});

marketplaceRouter.get("/api/pro/bookings", requireAuth, async (_req, res) => {
  try {
    const bookings = await neonDbService.getAllBookings();
    return res.json({ success: true, bookings });
  } catch (error) {
    console.error("[marketplace/pro bookings GET] Neon error:", error);
    return res.status(503).json({ success: false, error: "Réservations indisponibles.", bookings: [] });
  }
});
