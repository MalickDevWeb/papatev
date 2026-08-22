import express from "express";

import { healthRouter } from "./modules/health/health-routes.ts";
import { authRouter } from "./modules/auth/auth-routes.ts";
import { clientRouter } from "./modules/client/client-routes.ts";
import { aiRouter } from "./modules/ai/ai-routes.ts";
import { catalogRouter } from "./modules/catalog/catalog-routes.ts";
import { ordersRouter } from "./modules/orders/orders-routes.ts";
import { marketplaceRouter } from "./modules/marketplace/marketplace-routes.ts";
import { searchRouter } from "./modules/search/search-routes.ts";
import { proPortfolioRouter } from "./modules/pro/pro-portfolio-routes.ts";
import { proRouter } from "./modules/pro/pro-routes.ts";
import { vendorRouter } from "./modules/vendor/vendor-routes.ts";
import { ambassadorRouter } from "./modules/ambassador/ambassador-routes.ts";
import { partnersRouter } from "./modules/partners/partners-routes.ts";
import { invoiceRouter } from "./modules/invoices/invoice-routes.ts";
import { communityRouter } from "./modules/community/community-routes.ts";
import { mediaRouter } from "./modules/media/media-routes.ts";
import { communicationRouter } from "./modules/communications/communication-routes.ts";
import { profileRouter } from "./modules/profiles/profile-routes.ts";
import { databaseRouter } from "./modules/database/database-routes.ts";
import { quoteRouter } from "./modules/quotes/quote-routes.ts";

const app = express();

app.disable("x-powered-by");

app.use(healthRouter);

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  if (req.path.startsWith("/api")) {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
  }
  next();
});

app.use((req, res, next) => {
  const origin = req.headers.origin;
  const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(",").map((o) => o.trim()) || [
    "http://localhost:3000",
    "http://localhost:5173",
    "https://www.senauratech.com",
  ];

  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  res.setHeader("Access-Control-Max-Age", "86400");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  next();
});

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
let lastRateLimitCleanup = 0;

app.use((req, res, next) => {
  if (!req.path.startsWith("/api")) return next();

  const key = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxRequests = 100;

  if (now - lastRateLimitCleanup > 60_000 || rateLimitMap.size > 10_000) {
    for (const [entryKey, entryValue] of rateLimitMap) {
      if (entryValue.resetAt <= now) rateLimitMap.delete(entryKey);
    }
    lastRateLimitCleanup = now;
  }

  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
    return next();
  }

  entry.count++;
  if (entry.count > maxRequests) {
    return res.status(429).json({ success: false, error: "Trop de requêtes. Réessayez dans quelques minutes." });
  }
  next();
});

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

app.use(authRouter);
app.use(clientRouter);
app.use(aiRouter);
app.use(catalogRouter);
app.use(ordersRouter);
app.use(marketplaceRouter);
app.use(searchRouter);
app.use(proPortfolioRouter);
app.use(proRouter);
app.use(vendorRouter);
app.use(ambassadorRouter);
app.use(partnersRouter);
app.use(invoiceRouter);
app.use(communityRouter);
app.use(mediaRouter);
app.use(communicationRouter);
app.use(profileRouter);
app.use(databaseRouter);
app.use(quoteRouter);

export default app;
