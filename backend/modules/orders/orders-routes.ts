import crypto from "crypto";
import { Router } from "express";
import { requireAdmin, requireAuth } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";
import { runtimeState } from "../../core/runtime-state.ts";
import { validateBody } from "../../core/validation.ts";

export const ordersRouter = Router();

const checkoutSchema = {
  safeParse(value: any) {
    const amount = Number(value?.amount);
    if (!Number.isFinite(amount) || amount <= 0 || typeof value?.method !== "string" || value.method.length < 2) {
      return { success: false, error: { issues: [{ path: [], message: "Montant et méthode de paiement requis." }] } };
    }
    return { success: true, data: { ...value, amount } };
  },
};

const orderSchema = {
  safeParse(value: any) {
    if (typeof value?.totalFCFA !== "number" || value.totalFCFA < 0) {
      return { success: false, error: { issues: [{ path: ["totalFCFA"], message: "Montant invalide." }] } };
    }
    return { success: true, data: value };
  },
};

ordersRouter.post("/api/checkout/process", validateBody(checkoutSchema), async (req, res) => {
  const { amount, method, customerInfo, items } = req.body;
  const transactionId = `TX-SAT-${crypto.randomUUID().slice(0, 8)}`;
  const orderId = `CMD-SAT-${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = new Date().toISOString();
  const customerName = customerInfo?.fullName || customerInfo?.name || "Client SEN AURA";
  const shippingCity = customerInfo?.city || customerInfo?.address || "Dakar";

  try {
    await neonDbService.saveOrder({
      id: orderId,
      userId: "GUEST_CHECKOUT",
      userName: customerName,
      items: items || [],
      totalFCFA: amount,
      paymentMethod: method,
      paymentStatus: "SUCCES",
      shippingAddress: shippingCity,
      region: shippingCity,
      createdAt,
    });
  } catch (error) {
    console.warn("Neon DB checkout save error:", error);
  }

  res.json({
    success: true,
    transactionId,
    orderId,
    paymentMethod: method,
    amountFCFA: amount,
    status: "SUCCES",
    receiptUrl: `/receipts/${transactionId}`,
    message: `Paiement de ${amount.toLocaleString()} FCFA via ${method} effectué avec succès.`,
  });
});

ordersRouter.get("/api/orders", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const orders = await neonDbService.getAllOrders();
    return res.json({ success: true, count: orders.length, orders });
  } catch (error) {
    console.warn("DB orders fetch error:", error);
    return res.json({ success: true, count: 0, orders: [] });
  }
});

ordersRouter.post("/api/orders", requireAuth, validateBody(orderSchema), async (req, res) => {
  const generatedId = await neonDbService.generateSequentialOrderId();
  const order = { id: req.body.id || generatedId, ...req.body, createdAt: req.body.createdAt || new Date().toISOString() };
  try {
    await neonDbService.saveOrder(order);
  } catch (error) {
    console.warn("Neon DB order save error:", error);
  }
  runtimeState.orders.unshift(order);
  res.json({ success: true, message: "Commande enregistrée avec succès", order });
});
