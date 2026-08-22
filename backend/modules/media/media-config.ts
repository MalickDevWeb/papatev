export const MEDIA_LIMITS = {
  image: 10 * 1024 * 1024,
  video: 50 * 1024 * 1024,
  raw: 20 * 1024 * 1024,
} as const;

export const MEDIA_MIME_TYPES = {
  image: new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]),
  video: new Set(["video/mp4", "video/webm", "video/quicktime"]),
  raw: new Set(["application/pdf"]),
} as const;

export const MEDIA_FOLDERS = new Set([
  "sen_aura_tech_uploads",
  "sen_aura_certificates",
  "sen_aura_formateur_avatars",
  "sen_aura_tech_leadership",
  "sen_aura_avatars",
  "sen_aura_boutique_logos",
  "sen_aura_tech_weekly",
  "sen_aura_academy_courses",
  "sen_aura_academy_attachments",
  "sen_aura_pro_portfolio",
  "sen_aura_pro_gallery",
  "sen_aura_vendor_products",
  "sen_aura_vendor_gallery",
  "cahiers_des_charges",
]);
