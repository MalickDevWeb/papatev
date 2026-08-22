import { Router } from "express";
import { requireAdmin, requireAuth } from "../../core/auth.ts";

export const healthRouter = Router();

healthRouter.get("/api/health", (_req, res) => {
  res.json({
    success: true,
    service: "sen-aura-tech-api",
    databaseConfigured: Boolean(process.env.DATABASE_URL),
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get("/api/db/setup", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const { initializeDatabase, sql } = await import("../../../src/db/neon.ts");
    await initializeDatabase();
    const tables = await sql`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public';
    `;
    res.json({
      success: true,
      message: "Base de données Neon PostgreSQL configurée et tables initialisées avec succès pour SEN AURA TECH.",
      tables: tables.map((table: any) => table.table_name),
    });
  } catch {
    res.status(500).json({ success: false, error: "Erreur interne du serveur" });
  }
});
