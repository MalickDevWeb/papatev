import crypto from "crypto";
import express from "express";

const FALLBACK_DEV_JWT_SECRET = "sen-aura-tech-dev-secret-2026";
const JWT_SECRET = process.env.JWT_SECRET || FALLBACK_DEV_JWT_SECRET;

if (process.env.NODE_ENV === "production" && JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET doit être configuré avec au moins 32 caractères en production.");
}

export function signJwt(payload: Record<string, any>) {
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat: now, exp: now + 7 * 24 * 60 * 60 };
  const headerB64 = Buffer.from(JSON.stringify(header)).toString("base64url");
  const bodyB64 = Buffer.from(JSON.stringify(body)).toString("base64url");
  const signature = crypto.createHmac("sha256", JWT_SECRET).update(`${headerB64}.${bodyB64}`).digest("base64url");
  return `${headerB64}.${bodyB64}.${signature}`;
}

export function verifyJwt(token: string) {
  try {
    const [headerB64, bodyB64, signature] = token.split(".");
    if (!headerB64 || !bodyB64 || !signature) return null;

    const expected = crypto.createHmac("sha256", JWT_SECRET).update(`${headerB64}.${bodyB64}`).digest("base64url");
    const signatureBuffer = Buffer.from(signature, "base64url");
    const expectedBuffer = Buffer.from(expected, "base64url");
    if (signatureBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)) return null;

    const payload = JSON.parse(Buffer.from(bodyB64, "base64url").toString());
    if (payload.exp && Date.now() / 1000 > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  return new Promise<string>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(`${salt}:${derivedKey.toString("hex")}`);
    });
  });
}

export async function verifyPassword(password: string, hash: string) {
  if (!hash || !hash.includes(":")) return false;
  const [salt, storedKey] = hash.split(":");
  return new Promise<boolean>((resolve) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) return resolve(false);
      const key = derivedKey.toString("hex");
      resolve(key.length === storedKey.length && crypto.timingSafeEqual(Buffer.from(key), Buffer.from(storedKey)));
    });
  });
}

export function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return res.status(401).json({ success: false, error: "Token d'accès manquant." });

  const payload = verifyJwt(token);
  if (!payload) return res.status(401).json({ success: false, error: "Token invalide ou expiré." });
  (req as any).user = payload;
  next();
}

export function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  if ((req as any).user?.role !== "ADMIN") {
    return res.status(403).json({ success: false, error: "Accès refusé. Rôle administrateur requis." });
  }
  next();
}
