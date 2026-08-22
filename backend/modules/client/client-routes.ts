import { Router } from "express";
import { requireAuth } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";
import { runtimeState } from "../../core/runtime-state.ts";

export const clientRouter = Router();

const handleClientStats = async (_req: any, res: any) => {
  let orders = runtimeState.vendorOrders || [];
  let quotes = runtimeState.quotes || [];
  let courses = runtimeState.courses || [];

  try {
    const [dbOrders, dbQuotes, dbCourses] = await Promise.all([
      neonDbService.getAllOrders(),
      neonDbService.getAllQuotes(),
      neonDbService.getAllCourses(),
    ]);
    orders = dbOrders;
    quotes = dbQuotes;
    courses = dbCourses;
  } catch (error) {
    console.warn("[client/stats GET] NeonDB error:", error);
  }

  res.json({
    success: true,
    stats: {
      clientName: "Ousmane Kane",
      email: "ousmane.kane@gmail.com",
      phone: "+221 77 123 45 67",
      totalOrdersCount: orders.length,
      totalQuotesCount: quotes.length,
      activeEnrolledCoursesCount: courses.length,
      accountStatus: "ACTIF_CLIENT",
    },
  });
};

const handleClientOrders = async (_req: any, res: any) => {
  try {
    const orders = await neonDbService.getAllOrders();
    res.json({ success: true, count: orders.length, orders });
  } catch (error: any) {
    console.warn("[client/orders GET] NeonDB fallback:", error.message);
    res.json({ success: true, count: 0, orders: [] });
  }
};

const handleClientQuotes = async (_req: any, res: any) => {
  try {
    const quotes = await neonDbService.getAllQuotes();
    res.json({ success: true, count: quotes.length, quotes });
  } catch (error: any) {
    console.warn("[client/quotes GET] NeonDB error:", error.message);
    res.json({ success: true, count: 0, quotes: [] });
  }
};

clientRouter.get("/api/client/stats", requireAuth, handleClientStats);
clientRouter.get("/api/user/stats", requireAuth, handleClientStats);
clientRouter.get("/api/client/orders", requireAuth, handleClientOrders);
clientRouter.get("/api/user/orders", requireAuth, handleClientOrders);
clientRouter.get("/api/client/quotes", requireAuth, handleClientQuotes);
clientRouter.get("/api/user/quotes", requireAuth, handleClientQuotes);
