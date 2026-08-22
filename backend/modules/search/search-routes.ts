import { Router } from "express";
import { requireAuth } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";

export const searchRouter = Router();

searchRouter.get("/api/search/fast", requireAuth, async (req, res) => {
  const query = String(req.query.q || req.query.query || "").trim();
  if (!query) return res.json({ success: true, query: "", total: 0, results: [] });

  try {
    const searchResult = await neonDbService.searchFast(query);
    return res.json({ success: true, ...searchResult });
  } catch (error) {
    console.error("[search/fast GET] Neon error:", error);
    return res.status(503).json({ success: false, error: "Recherche indisponible." });
  }
});
