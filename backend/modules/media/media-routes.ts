import crypto from "crypto";
import { Router } from "express";
import { requireAuth } from "../../core/auth.ts";
import { MEDIA_FOLDERS, MEDIA_LIMITS, MEDIA_MIME_TYPES } from "./media-config.ts";

export const mediaRouter = Router();

function parseDataUri(file: unknown) {
  if (typeof file !== "string") return null;
  const match = file.match(/^data:([^;,]+);base64,([a-zA-Z0-9+/=]+)$/);
  if (!match) return null;
  const data = match[2];
  const bytes = Math.floor((data.length * 3) / 4) - (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);
  return { mimeType: match[1].toLowerCase(), data, bytes };
}

function hasValidSignature(mimeType: string, data: string) {
  const header = Buffer.from(data.slice(0, 32), "base64");
  if (mimeType === "application/pdf") return header.subarray(0, 5).toString() === "%PDF-";
  if (mimeType === "image/jpeg") return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  if (mimeType === "image/png") return header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mimeType === "image/gif") return ["GIF87a", "GIF89a"].includes(header.subarray(0, 6).toString());
  if (mimeType === "video/mp4" || mimeType === "video/quicktime") return header.subarray(4, 8).toString() === "ftyp";
  if (mimeType === "video/webm") return header.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  return false;
}

const uploadHandler = async (req: any, res: any) => {
  const { file, filename, folder = "sen_aura_tech_uploads", resourceType, publicId } = req.body || {};
  const parsed = parseDataUri(file);
  if (!parsed) return res.status(400).json({ success: false, error: "Fichier invalide : une data URI base64 est requise." });
  const detected = parsed.mimeType === "application/pdf" ? "raw" : parsed.mimeType.startsWith("video/") ? "video" : "image";
  if (resourceType && resourceType !== "auto" && resourceType !== detected) return res.status(400).json({ success: false, error: "Le type de média déclaré ne correspond pas au fichier." });
  if (!MEDIA_MIME_TYPES[detected].has(parsed.mimeType) || !hasValidSignature(parsed.mimeType, parsed.data)) return res.status(415).json({ success: false, error: "Format ou contenu de média non autorisé." });
  if (parsed.bytes > MEDIA_LIMITS[detected]) return res.status(413).json({ success: false, error: "Fichier trop volumineux pour ce type de média." });
  if (typeof filename !== "string" || filename.length > 180) return res.status(400).json({ success: false, error: "Nom de fichier invalide." });
  if (!/^[a-zA-Z0-9/_-]{1,120}$/.test(folder) || folder.includes("..") || !MEDIA_FOLDERS.has(folder)) return res.status(400).json({ success: false, error: "Dossier de stockage invalide." });
  if (["sen_aura_certificates", "sen_aura_tech_leadership", "sen_aura_tech_weekly"].includes(folder) && (req as any).user?.role !== "ADMIN") return res.status(403).json({ success: false, error: "Droits insuffisants pour ce dossier média." });
  if (publicId && !/^[a-zA-Z0-9_-]{1,120}$/.test(publicId)) return res.status(400).json({ success: false, error: "Identifiant média invalide." });

  let cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  let apiKey = process.env.CLOUDINARY_API_KEY;
  let apiSecret = process.env.CLOUDINARY_API_SECRET;
  const uploadPreset = process.env.CLOUDINARY_UPLOAD_PRESET;
  if (process.env.CLOUDINARY_URL) {
    try {
      const cloudinaryUrl = new URL(process.env.CLOUDINARY_URL.replace("cloudinary://", "http://"));
      cloudName = cloudinaryUrl.hostname || cloudName;
      apiKey = cloudinaryUrl.username || apiKey;
      apiSecret = cloudinaryUrl.password || apiSecret;
    } catch {}
  }
  if (!cloudName || !uploadPreset || !apiKey || !apiSecret) return res.status(503).json({ success: false, error: "Stockage média sécurisé momentanément indisponible." });

  const timestamp = Math.floor(Date.now() / 1000);
  const signParams: Record<string, string> = { timestamp: String(timestamp), upload_preset: uploadPreset };
  if (folder) signParams.folder = folder;
  if (publicId) signParams.public_id = publicId;
  const signature = crypto.createHash("sha1").update(Object.keys(signParams).sort().map((key) => `${key}=${signParams[key]}`).join("&") + apiSecret).digest("hex");
  const params = new URLSearchParams({ file, api_key: apiKey, timestamp: String(timestamp), signature, upload_preset: uploadPreset });
  if (folder) params.set("folder", folder);
  if (publicId) params.set("public_id", publicId);
  const uploadType = detected === "video" ? "video" : detected === "raw" ? "raw" : "image";
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${uploadType}/upload`, { method: "POST", body: params });
  if (!response.ok) return res.status(502).json({ success: false, error: "Le stockage média n'a pas accepté le fichier." });
  const cloud = await response.json();
  return res.json({ success: true, secure_url: cloud.secure_url, public_id: cloud.public_id, format: cloud.format || "", bytes: cloud.bytes || parsed.bytes, original_filename: cloud.original_filename || filename, resource_type: cloud.resource_type || detected, provider: "cloudinary", message: "Média envoyé sur Cloudinary CDN avec succès !" });
};

mediaRouter.post("/api/upload", requireAuth, uploadHandler);
mediaRouter.post("/api/cloudinary/upload", requireAuth, uploadHandler);

mediaRouter.get("/api/upload/config", (_req, res) => res.json({ configured: Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_UPLOAD_PRESET), cloudName: process.env.CLOUDINARY_CLOUD_NAME || "", provider: "cloudinary" }));
