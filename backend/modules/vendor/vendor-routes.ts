import crypto from "crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";
import { validateBody } from "../../core/validation.ts";

export const vendorRouter = Router();

const productSchema = z.object({
  id: z.string().max(100).optional(),
  title: z.string().max(255).optional(),
  name: z.string().max(255).optional(),
  category: z.string().max(150).optional(),
  brand: z.string().max(150).optional(),
  price: z.number().positive().optional(),
  priceFCFA: z.number().positive().optional(),
  stock: z.number().int().nonnegative().optional(),
  imageUrl: z.string().max(1000).optional(),
  image: z.string().max(1000).optional(),
  mainMediaUrl: z.string().max(1000).optional(),
  mediaType: z.string().max(30).optional(),
  galleryImages: z.array(z.string().max(1000)).max(10).optional(),
  videoUrl: z.string().max(1000).optional(),
  description: z.string().max(5000).optional(),
  specs: z.record(z.string(), z.any()).optional(),
}).passthrough();

const profileSchema = z.object({
  shopName: z.string().min(2).max(255).optional(),
  category: z.string().max(150).optional(),
  region: z.string().max(100).optional(),
  address: z.string().max(255).optional(),
  phone: z.string().max(50).optional(),
  description: z.string().max(5000).optional(),
  guarantees: z.string().max(2000).optional(),
  logo: z.string().max(1000).optional(),
  isOpen: z.boolean().optional(),
}).passthrough();

const orderStatusSchema = z.object({
  status: z.string().min(2).max(50),
  trackingNumber: z.string().max(100).optional(),
});

const buildProduct = (body: any) => {
  const mainMediaUrl = body.mainMediaUrl || body.imageUrl || body.image || "";
  const mediaType = body.mediaType || (mainMediaUrl.match(/\.(mp4|webm)(\?|$)/i) ? "video" : "image");
  return {
    id: body.id || `VND-PROD-${crypto.randomUUID().slice(0, 8)}`,
    title: body.title || body.name || "Nouveau Produit Équipement Solaire",
    name: body.name || body.title || "Nouveau Produit Équipement Solaire",
    category: body.category || "Énergie Solaire",
    brand: body.brand || "SEN AURA PARTENAIRE",
    price: Number(body.priceFCFA || body.price || 120000),
    priceFCFA: Number(body.priceFCFA || body.price || 120000),
    stock: Number(body.stock ?? 10),
    status: body.status || "Disponible",
    imageUrl: mainMediaUrl,
    image: mainMediaUrl,
    mainMediaUrl,
    mediaType,
    galleryImages: Array.isArray(body.galleryImages) ? body.galleryImages.slice(0, 10) : [],
    videoUrl: body.videoUrl || (mediaType === "video" ? mainMediaUrl : undefined),
    description: body.description || "Produit certifié et garanti par le réseau SEN AURA TECH.",
    specs: body.specs || {},
    salesCount: 0,
    rating: 5,
    createdAt: body.createdAt || new Date().toISOString(),
  };
};

vendorRouter.get("/api/vendor/products", requireAuth, async (_req, res) => {
  const products = await neonDbService.getAllProducts();
  return res.json({ success: true, count: products.length, products });
});

vendorRouter.post("/api/vendor/products", requireAuth, validateBody(productSchema), async (req, res) => {
  const product = buildProduct(req.body);
  const saved = await neonDbService.saveProduct(product);
  if (!saved) return res.status(503).json({ success: false, error: "Impossible d'enregistrer le produit." });
  return res.json({ success: true, message: "Produit ajouté au catalogue vendeur.", product: saved });
});

vendorRouter.put("/api/vendor/products/:id", requireAuth, validateBody(productSchema), async (req, res) => {
  const product = await neonDbService.updateProduct(req.params.id, req.body);
  if (!product) return res.status(404).json({ success: false, error: "Produit vendeur introuvable." });
  return res.json({ success: true, message: `Produit ${req.params.id} mis à jour.`, product });
});

vendorRouter.delete("/api/vendor/products/:id", requireAuth, async (req, res) => {
  const deleted = await neonDbService.deleteProduct(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, error: "Produit vendeur introuvable." });
  return res.json({ success: true, message: `Produit ${req.params.id} supprimé.` });
});

vendorRouter.get("/api/vendor/orders", requireAuth, async (_req, res) => {
  const orders = await neonDbService.getAllOrders();
  return res.json({ success: true, count: orders.length, orders });
});

vendorRouter.put("/api/vendor/orders/:id/status", requireAuth, validateBody(orderStatusSchema), async (req, res) => {
  const updated = await neonDbService.updateOrderStatus(req.params.id, req.body.status);
  if (!updated) return res.status(404).json({ success: false, error: "Commande introuvable." });
  return res.json({ success: true, message: `Commande ${req.params.id} mise à jour.`, order: { id: req.params.id, ...req.body } });
});

vendorRouter.get(["/api/vendor/profile", "/api/vendeur/profile"], requireAuth, async (_req, res) => {
  const profiles = await neonDbService.getRecords("vendor_profile");
  return res.json({ success: true, profile: profiles[0] || null });
});

vendorRouter.post(["/api/vendor/profile", "/api/vendeur/profile"], requireAuth, validateBody(profileSchema), async (req, res) => {
  const profiles = await neonDbService.getRecords("vendor_profile");
  const current = profiles[0] || {};
  const profile = { ...current, ...req.body, id: current.id || `vendor-profile-${(req as any).user.sub}` };
  const saved = await neonDbService.saveRecord("vendor_profile", profile.id, profile);
  if (!saved) return res.status(503).json({ success: false, error: "Impossible d'enregistrer le profil vendeur." });
  return res.json({ success: true, profile: saved });
});
