import { authFetch } from "./authFetch";

/**
 * Cloudinary & File Upload Service for SEN AURA TECH
 * Upload via l'API authentifiee vers Cloudinary.
 */

export interface CloudinaryUploadResult {
  success: boolean;
  secure_url: string;
  public_id: string;
  format: string;
  bytes: number;
  original_filename: string;
  resource_type: string;
  createdAt: string;
  provider: "cloudinary" | "fallback";
  message?: string;
}

export type UploadProgressCallback = (percent: number, stage: string) => void;

const CLIENT_MEDIA_LIMITS = {
  image: 10 * 1024 * 1024,
  video: 50 * 1024 * 1024,
  pdf: 20 * 1024 * 1024,
} as const;

/** Upload un fichier via l'API authentifiée puis Cloudinary. */
export async function uploadToCloudinary(
  fileOrBase64: File | Blob | string,
  folder: string = "sen_aura_tech_uploads",
  resourceType?: "image" | "video" | "auto",
  onProgress?: UploadProgressCallback
): Promise<CloudinaryUploadResult> {
  const isVideo =
    resourceType === "video" ||
    (fileOrBase64 instanceof File && fileOrBase64.type.startsWith("video/")) ||
    (typeof fileOrBase64 === "string" && fileOrBase64.startsWith("data:video/"));

  onProgress?.(10, "Préparation du fichier...");

  try {
    if (typeof fileOrBase64 !== "string") {
      const mimeType = fileOrBase64.type.toLowerCase();
      const maxBytes = mimeType === "application/pdf"
        ? CLIENT_MEDIA_LIMITS.pdf
        : mimeType.startsWith("video/")
        ? CLIENT_MEDIA_LIMITS.video
        : CLIENT_MEDIA_LIMITS.image;
      if (fileOrBase64.size > maxBytes) {
        throw new Error(`Fichier trop volumineux. Limite : ${Math.round(maxBytes / 1024 / 1024)} Mo.`);
      }
    }

    const fileData = typeof fileOrBase64 === "string"
      ? fileOrBase64
      : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(fileOrBase64);
        });

    onProgress?.(30, "Validation sécurisée du fichier...");

    const response = await authFetch("/api/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        file: fileData,
        filename: fileOrBase64 instanceof File ? fileOrBase64.name : "upload",
        folder,
        resourceType: resourceType || (isVideo ? "video" : "auto"),
      }),
    });

    const cloudJson = await response.json().catch(() => ({}));
    if (!response.ok || !cloudJson.secure_url) {
      throw new Error(cloudJson.error || `Upload refusé (${response.status})`);
    }

    onProgress?.(100, "Média téléversé avec succès !");

    return {
      success: true,
      secure_url: cloudJson.secure_url,
      public_id: cloudJson.public_id,
      format: cloudJson.format || (isVideo ? "mp4" : "jpg"),
      bytes: cloudJson.bytes || 0,
      original_filename: cloudJson.original_filename || "upload",
      resource_type: cloudJson.resource_type || (isVideo ? "video" : "image"),
      createdAt: new Date().toISOString(),
      provider: "cloudinary",
      message: "Média envoyé sur Cloudinary CDN avec succès !",
    };
  } catch (error: any) {
    console.warn("Cloudinary upload failed, fallback local:", error?.message || error);

    onProgress?.(100, "Aperçu local généré !");

    return {
      success: false,
      secure_url: "",
      public_id: `local_${Date.now()}`,
      format: isVideo ? "mp4" : "jpg",
      bytes: 0,
      original_filename:
        fileOrBase64 instanceof File ? fileOrBase64.name : "upload",
      resource_type: isVideo ? "video" : "image",
      createdAt: new Date().toISOString(),
      provider: "fallback",
      message: error?.message || "Le fichier n'a pas été stocké.",
    };
  }
}

export async function checkCloudinaryStatus(): Promise<{
  configured: boolean;
  cloudName?: string;
  provider: string;
}> {
  try {
    const response = await fetch("/api/upload/config");
    const data = await response.json();
    return {
      configured: Boolean(data.configured),
      cloudName: data.cloudName,
      provider: data.provider || "cloudinary",
    };
  } catch {
    return { configured: false, provider: "cloudinary" };
  }
}
