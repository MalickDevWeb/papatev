import crypto from "crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";
import { validateBody } from "../../core/validation.ts";

export const invoiceRouter = Router();

const invoiceSchema = z.object({
  clientName: z.string().min(2).max(255).optional(),
  clientPhone: z.string().max(50).optional(),
  clientEmail: z.string().email().optional(),
  clientAddress: z.string().max(500).optional(),
  items: z.array(z.object({
    description: z.string().max(1000).optional(),
    name: z.string().max(1000).optional(),
    quantity: z.number().positive().optional(),
    unitPriceFCFA: z.number().nonnegative().optional(),
    price: z.number().nonnegative().optional(),
    totalFCFA: z.number().nonnegative().optional(),
  }).passthrough()).max(100).optional(),
  paymentMethod: z.string().min(2).max(50).optional(),
  includeVAT: z.boolean().optional(),
  notes: z.string().max(2000).optional(),
  orderId: z.string().max(100).optional(),
  documentType: z.string().max(100).optional(),
});

const createInvoice = (body: z.infer<typeof invoiceSchema>) => {
  const invoiceNumber = `FAC-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8)}`;
  const transactionRef = `TX-SAT-${crypto.randomUUID().slice(0, 8)}`;
  const issueDate = new Date().toISOString();
  const sourceItems = body.items?.length ? body.items : [{ description: "Pack Solaire 5.5KVA & Installation Réseau", quantity: 1, unitPriceFCFA: 450000 }];
  const items = sourceItems.map((item) => {
    const quantity = item.quantity || 1;
    const unitPriceFCFA = item.unitPriceFCFA ?? item.price ?? item.totalFCFA ?? 0;
    return { description: item.description || item.name || "Prestation / Équipement SEN AURA TECH", quantity, unitPriceFCFA, totalFCFA: quantity * unitPriceFCFA };
  });
  const subtotalFCFA = items.reduce((sum, item) => sum + item.totalFCFA, 0);
  const vatRate = body.includeVAT ? 18 : 0;
  const vatFCFA = Math.round(subtotalFCFA * vatRate / 100);
  const totalFCFA = subtotalFCFA + vatFCFA;
  return {
    invoiceNumber, transactionRef, issueDate, paymentStatus: "PAYEE", documentType: body.documentType,
    sellerInfo: { companyName: "SEN AURA TECH S.A.R.L.", tagline: "INNOVER • CONNECTER • TRANSFORMER", address: "Avenue Léopold Sédar Senghor, Plateau, Dakar - Sénégal", phone: "+221 33 800 00 00 / +221 77 555 44 33", email: "facturation@senauratech.sn", website: "www.senauratech.sn", ninea: "0098452102Y2", rccm: "SN.DKR.2025.B.14820" },
    clientInfo: { name: body.clientName || "Client SEN AURA TECH", phone: body.clientPhone || "+221 77 000 00 00", email: body.clientEmail, address: body.clientAddress || "Dakar, Sénégal" },
    items, subtotalFCFA, vatRate, vatFCFA, totalFCFA, totalEUR: Math.round(totalFCFA / 655.957 * 100) / 100, totalUSD: Math.round(totalFCFA / 600 * 100) / 100,
    paymentMethod: body.paymentMethod || "WAVE", notes: body.notes || "Garantie matériel 12 mois & Support Technique Inclus.", orderId: body.orderId,
    verificationUrl: `https://senauratech.sn/verify-invoice?ref=${invoiceNumber}&tx=${transactionRef}`,
  };
};

invoiceRouter.post("/api/invoices/generate", requireAuth, validateBody(invoiceSchema), async (req, res) => {
  const invoice = createInvoice(req.body);
  const saved = await neonDbService.saveInvoice({
    id: invoice.invoiceNumber,
    invoiceNumber: invoice.invoiceNumber,
    orderId: invoice.orderId,
    clientName: invoice.clientInfo.name,
    clientPhone: invoice.clientInfo.phone,
    clientEmail: invoice.clientInfo.email,
    amountFCFA: invoice.totalFCFA,
    status: invoice.paymentStatus,
    paymentMethod: invoice.paymentMethod,
    items: invoice.items,
  });
  if (!saved) return res.status(503).json({ success: false, error: "Impossible d'archiver la facture." });
  return res.json({ success: true, message: `Facture officielle ${invoice.invoiceNumber} générée avec succès.`, invoice });
});

invoiceRouter.get("/api/invoices/:invoiceId", requireAuth, async (req, res) => {
  const stored = await neonDbService.getInvoiceByNumber(req.params.invoiceId);
  if (!stored) return res.status(404).json({ success: false, error: "Facture introuvable." });
  const user = (req as any).user;
  const userPhone = String(user?.phone || "").replace(/\D/g, "").slice(-9);
  const invoicePhone = String(stored.client_phone || "").replace(/\D/g, "").slice(-9);
  if (user?.role !== "ADMIN" && (!userPhone || userPhone !== invoicePhone)) return res.status(403).json({ success: false, error: "Accès refusé." });
  return res.json({ success: true, invoice: { invoiceNumber: stored.invoice_number || stored.id, issueDate: stored.issue_date || stored.created_at, status: stored.status, clientName: stored.client_name, totalAmountFCFA: Number(stored.amount_fcfa), items: stored.items_json } });
});
