import crypto from "crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAdmin, requireAuth } from "../../core/auth.ts";
import { neonDbService } from "../../core/neon-client.ts";
import { validateBody } from "../../core/validation.ts";

export const catalogRouter = Router();

const courseSchema = z.object({
  id: z.string().max(100).optional(),
  title: z.string().min(2).max(255).optional(),
  name: z.string().max(255).optional(),
  category: z.string().max(100).optional(),
  price: z.number().nonnegative().optional(),
  priceFCFA: z.number().nonnegative().optional(),
  level: z.string().max(100).optional(),
  duration: z.string().max(100).optional(),
  description: z.string().max(5000).optional(),
  instructor: z.string().max(255).optional(),
  instructorName: z.string().max(255).optional(),
  instructorId: z.string().max(100).optional(),
  status: z.string().max(50).optional(),
  thumbnail: z.string().max(1000).optional(),
  coverImage: z.string().max(1000).optional(),
  mainMediaUrl: z.string().max(1000).optional(),
  videoUrl: z.string().max(1000).optional(),
  curriculum: z.array(z.any()).optional(),
  studentsCount: z.number().int().nonnegative().optional(),
}).passthrough();

catalogRouter.get("/api/products", requireAuth, async (_req, res) => {
  try {
    const products = await neonDbService.getAllProducts();
    return res.json({ success: true, count: products.length, products });
  } catch (error) {
    console.warn("DB products fetch error:", error);
    return res.json({ success: true, count: 0, products: [] });
  }
});

catalogRouter.post("/api/products", requireAuth, async (req, res) => {
  const product = { id: req.body.id || `PROD-${crypto.randomUUID().slice(0, 8)}`, ...req.body, createdAt: req.body.createdAt || new Date().toISOString() };
  try {
    await neonDbService.saveProduct(product);
  } catch (error) {
    console.warn("Neon product save error:", error);
  }
  res.json({ success: true, message: "Produit ajouté au catalogue avec succès", product });
});

catalogRouter.get("/api/courses", async (_req, res) => {
  try {
    const courses = await neonDbService.getAllCourses();
    return res.json({ success: true, count: courses.length, courses });
  } catch (error) {
    console.error("[catalog/courses GET] Neon error:", error);
    return res.status(503).json({ success: false, error: "Catalogue Academy indisponible.", courses: [] });
  }
});

catalogRouter.post("/api/courses", requireAuth, requireAdmin, validateBody(courseSchema), async (req, res) => {
  const course = { id: req.body.id || `CRS-${crypto.randomUUID().slice(0, 8)}`, ...req.body, studentsCount: req.body.studentsCount || 0, createdAt: req.body.createdAt || new Date().toISOString() };
  try {
    const savedCourse = await neonDbService.saveCourse(course);
    if (!savedCourse) {
      return res.status(503).json({ success: false, error: "Impossible d'enregistrer la formation." });
    }
    return res.json({ success: true, message: "Formation ajoutée avec succès", course: savedCourse });
  } catch (error) {
    console.error("[catalog/courses POST] Neon error:", error);
    return res.status(503).json({ success: false, error: "Impossible d'enregistrer la formation." });
  }
});

catalogRouter.put("/api/courses/:id", requireAuth, requireAdmin, validateBody(courseSchema), async (req, res) => {
  const course = await neonDbService.updateCourse(req.params.id, req.body);
  if (!course) return res.status(404).json({ success: false, error: "Formation introuvable" });
  return res.json({ success: true, course });
});

catalogRouter.delete("/api/courses/:id", requireAuth, requireAdmin, async (req, res) => {
  const deleted = await neonDbService.deleteCourse(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, error: "Formation introuvable" });
  return res.json({ success: true, message: "Formation supprimée" });
});

catalogRouter.get("/api/trainer/courses", requireAuth, async (_req, res) => {
  const courses = await neonDbService.getAllCourses();
  return res.json({ success: true, count: courses.length, courses });
});

catalogRouter.post("/api/trainer/courses", requireAuth, validateBody(courseSchema), async (req, res) => {
  const body = req.body;
  const course = {
    id: body.id || `CRS-${crypto.randomUUID().slice(0, 8)}`,
    title: body.title || "Nouvelle Formation SEN AURA ACADEMY",
    instructor: body.instructor || body.instructorName || "Expert SEN AURA",
    category: body.category || "IA & Tech",
    price: Number(body.priceFCFA || body.price || 150000),
    priceFCFA: Number(body.priceFCFA || body.price || 150000),
    studentsCount: 0,
    level: body.level || "Débutant",
    duration: body.duration || "4 Semaines",
    thumbnail: body.thumbnail || body.coverImage || body.mainMediaUrl || "",
    description: body.description || "Module de formation pratique à Dakar",
    videoUrl: body.videoUrl || body.mainMediaUrl || "",
    status: body.status || "Publié",
    instructorId: body.instructorId || "",
    createdAt: new Date().toISOString(),
  };
  const savedCourse = await neonDbService.saveCourse(course);
  if (!savedCourse) return res.status(503).json({ success: false, error: "Impossible d'enregistrer la formation." });
  return res.json({ success: true, message: "Formation publiée avec succès dans le catalogue Academy", course: savedCourse });
});

catalogRouter.put("/api/trainer/courses/:id", requireAuth, validateBody(courseSchema), async (req, res) => {
  const course = await neonDbService.updateCourse(req.params.id, req.body);
  if (!course) return res.status(404).json({ success: false, error: "Formation introuvable" });
  return res.json({ success: true, course });
});

catalogRouter.delete("/api/trainer/courses/:id", requireAuth, async (req, res) => {
  const deleted = await neonDbService.deleteCourse(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, error: "Formation introuvable" });
  return res.json({ success: true, message: `Formation ${req.params.id} supprimée` });
});

catalogRouter.get("/api/certificates/verify/:certificateId", async (req, res) => {
  const certificate = await neonDbService.getCertificateByNumber(req.params.certificateId);
  if (!certificate) return res.status(404).json({ success: false, valid: false, error: "Certificat introuvable." });
  return res.json({
    success: true,
    valid: true,
    certificate: {
      id: certificate.id,
      certificateNumber: certificate.certificate_number,
      studentName: certificate.student_name,
      courseTitle: certificate.course_title,
      scoreOrMention: certificate.score_or_mention,
      badgeTitle: certificate.badge_title,
      instructorName: certificate.instructor_name,
      hoursCount: certificate.hours_count,
      issueDate: certificate.issue_date,
      issuedAt: certificate.issue_date,
      qrVerificationCode: certificate.qr_verification_code,
      institution: "SEN AURA ACADEMY Dakar",
      status: "OFFICIEL_ET_AUTHENTIFIE",
    },
  });
});

catalogRouter.post("/api/courses/enroll", requireAuth, (req, res) => {
  const { courseId, studentName } = req.body;
  res.json({ success: true, message: `Inscription validée pour la formation #${courseId} par ${studentName || "Étudiant"}.`, enrollmentId: `ENR-${crypto.randomUUID().slice(0, 8)}` });
});

catalogRouter.get("/api/services", async (_req, res) => {
  try {
    const { SEED_SERVICES } = await import("../../../src/database/seed-data.ts");
    res.json({ success: true, count: SEED_SERVICES.length, services: SEED_SERVICES });
  } catch {
    res.status(500).json({ success: false, error: "Erreur interne du serveur", services: [] });
  }
});

catalogRouter.get("/api/pros", requireAuth, async (_req, res) => {
  try {
    const { SEED_PROS } = await import("../../../src/database/seed-data.ts");
    res.json({ success: true, count: SEED_PROS.length, pros: SEED_PROS });
  } catch {
    res.status(500).json({ success: false, error: "Erreur interne du serveur", pros: [] });
  }
});
