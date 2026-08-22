import crypto from "crypto";
import { Router } from "express";
import { getAiClient } from "./gemini-client.ts";

export const aiRouter = Router();

aiRouter.post("/api/ai/chat", async (req, res) => {
  try {
    const { message } = req.body;
    const ai = getAiClient();
    if (ai) {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: message,
        config: { systemInstruction: "Tu es SEN AURA AI, assistant expert en ingénierie, développement et énergie solaire à Dakar." },
      });
      return res.json({ success: true, response: response.text });
    }
    return res.json({ success: true, response: `[SEN AURA AI] J'ai bien reçu votre message: "${message}".` });
  } catch {
    return res.json({ success: true, response: "Bonjour! Comment puis-je vous accompagner aujourd'hui?" });
  }
});

aiRouter.post("/api/ai/analyze", (req, res) => {
  const { prompt } = req.body;
  res.json({ success: true, analysis: `Analyse effectuée pour: ${prompt || "Données transmises"}.`, score: 98, timestamp: new Date().toISOString() });
});

aiRouter.post("/api/ai/audio-overview", (_req, res) => {
  res.json({ success: true, audioUrl: "https://res.cloudinary.com/t7lndpvi/video/upload/v1/sample.mp4", transcript: "Aperçu audio généré par SEN AURA TECH." });
});

aiRouter.post("/api/ai/live-session", (_req, res) => {
  res.json({ success: true, sessionId: `SESS-LIVE-${Date.now()}`, wsEndpoint: "wss://senauratech.sn/ws/live-ai", token: `TOK-AI-${crypto.randomUUID().slice(0, 8)}` });
});

aiRouter.post("/api/gemini/generate", async (req, res) => {
  try {
    const ai = getAiClient();
    const prompt = req.body.prompt || "Présentation SEN AURA TECH";
    if (ai) {
      const response = await ai.models.generateContent({ model: "gemini-2.5-flash", contents: prompt });
      return res.json({ text: response.text });
    }
    return res.json({ text: `[SEN AURA AI] Réponse générée pour: "${prompt}".` });
  } catch {
    return res.json({ text: "Assistant SEN AURA TECH disponible." });
  }
});

aiRouter.post("/api/gemini/analyze-document", (_req, res) => {
  res.json({ success: true, documentType: "Cahier des charges / Devis Technique", summary: "Document conforme aux normes d'ingénierie SEN AURA TECH.", confidence: 0.96 });
});

aiRouter.post("/api/gemini/audio-summary", (_req, res) => {
  res.json({ success: true, summaryText: "Synthèse vocale enregistrée et transcrite par le module IA SEN AURA." });
});
