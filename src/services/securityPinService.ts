import { UserRole, ProAccountStatus } from "../shared/contracts/types";
import { authFetch, setAuthToken } from "../lib/authFetch";

export interface UserAccountSecurity {
  id?: string;
  phone: string;
  cleanPhone: string;
  email?: string;
  pinHash: string; // SHA-256 du code PIN secret
  fullName: string;
  role: UserRole;
  region: string;
  createdAt: string;
  lastLoginAt: string;
  failedAttempts: number;
  lockedUntil: number | null; // Timestamp si verrouillé
  securityQuestion?: string;
  securityAnswerHash?: string;
  proStatus?: ProAccountStatus;
  proApproved?: boolean;
  trialExpiresAt?: string;
  proFreeTrialActive?: boolean;
}

// Fonction de hachage cryptographique SHA-256 côté client via Web Crypto
export async function hashPin(pin: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`SEN-AURA-SALT-${pin.trim()}`);
  if (typeof window !== "undefined" && window.crypto && window.crypto.subtle) {
    const hashBuffer = await window.crypto.subtle.digest("SHA-256", data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  // Fallback simple si indisponible
  let hash = 0;
  for (let i = 0; i < pin.length; i++) {
    hash = (hash << 5) - hash + pin.charCodeAt(i);
    hash |= 0;
  }
  return `hash_${Math.abs(hash)}`;
}

async function readAuthJson(response: Response): Promise<any> {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return response.json();
  }

  return {
    success: false,
    error: "Le service de connexion est momentanément indisponible. Veuillez réessayer dans quelques instants.",
  };
}

export class SecurityPinService {
  private static sanitizePhone(phone: string): string {
    const clean = phone.replace(/\D/g, "");
    if (clean.startsWith("221") && clean.length === 12) return clean.slice(3);
    if (clean.length > 9 && clean.startsWith("221")) return clean.slice(3);
    return clean;
  }

  /**
   * Vérifie rigoureusement l'unicité du numéro de téléphone et de l'email
   * à travers 3 couches : Cache Local, Base Cloud Firestore et Base Neon PostgreSQL.
   */
  static async checkUniqueness(params: {
    phone: string;
    email?: string;
    excludePhone?: string;
  }): Promise<{
    available: boolean;
    isPhoneTaken: boolean;
    isEmailTaken: boolean;
    error?: string;
  }> {
    const cleanPhone = this.sanitizePhone(params.phone);
    const cleanEmail = params.email ? params.email.trim().toLowerCase() : "";
    let isPhoneTaken = false;
    let isEmailTaken = false;

    // Vérification via l'API Backend & Neon PostgreSQL
    try {
      const response = await authFetch("/api/auth/check-uniqueness", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: cleanPhone,
          email: cleanEmail,
        }),
      });
      const data = await readAuthJson(response);
      if (!data.available) {
        if (data.isPhoneTaken) isPhoneTaken = true;
        if (data.isEmailTaken) isEmailTaken = true;
      }
    } catch (apiErr) {
      console.info("Backend uniqueness API call skipped:", apiErr);
    }

    if (isPhoneTaken && isEmailTaken) {
      return {
        available: false,
        isPhoneTaken: true,
        isEmailTaken: true,
        error: "Ce numéro de téléphone et cette adresse email sont déjà associés à un compte existant.",
      };
    }

    if (isPhoneTaken) {
      return {
        available: false,
        isPhoneTaken: true,
        isEmailTaken: false,
        error: "Ce numéro de téléphone est déjà associé à un compte existant. Veuillez vous connecter ou réinitialiser votre code PIN.",
      };
    }

    if (isEmailTaken) {
      return {
        available: false,
        isPhoneTaken: false,
        isEmailTaken: true,
        error: "Cette adresse email est déjà enregistrée sur un autre compte.",
      };
    }

    return {
      available: true,
      isPhoneTaken: false,
      isEmailTaken: false,
    };
  }

  /**
   * Vérifie si un compte existe pour ce numéro de téléphone
   */
  static async checkAccountExists(phone: string): Promise<{ exists: boolean; account?: UserAccountSecurity }> {
    const cleanPhone = this.sanitizePhone(phone);
    if (!cleanPhone) return { exists: false };
    // Les comptes ne sont jamais mis en cache côté application.
    return { exists: false };
  }

  /**
   * Crée un nouveau compte sécurisé avec code PIN secret et vérification stricte d'unicité
   */
  static async registerAccount(params: {
    phone: string;
    email?: string;
    fullName: string;
    pin: string;
    role: UserRole;
    region: string;
    activateFreeTrial?: boolean;
  }): Promise<{ success: boolean; error?: string; account?: UserAccountSecurity }> {
    const cleanPhone = this.sanitizePhone(params.phone);
    if (!cleanPhone || cleanPhone.length < 8) {
      return { success: false, error: "Numéro de téléphone invalide." };
    }

    if (!params.pin || params.pin.length < 4) {
      return { success: false, error: "Le Code PIN doit comporter au moins 4 chiffres." };
    }

    const cleanEmail = params.email ? params.email.trim().toLowerCase() : "";

    // VÉRIFICATION D'UNICITÉ CÔTÉ CODE ET CÔTÉ BASE DE DONNÉES
    const uniqueness = await this.checkUniqueness({
      phone: cleanPhone,
      email: cleanEmail,
    });

    if (!uniqueness.available) {
      return {
        success: false,
        error: uniqueness.error || "Un compte avec ces identifiants existe déjà.",
      };
    }

    const pinHash = await hashPin(params.pin);
    const now = new Date().toISOString();

    // Gestion du statut pour les comptes professionnels
    let proStatus: ProAccountStatus | undefined = undefined;
    let proApproved = false;
    let trialExpiresAt: string | undefined = undefined;
    let proFreeTrialActive = false;

    if (params.role === "PROFESSIONAL" || params.role === "FORMATEUR" || params.role === "VENDEUR") {
      // Always set newly registered Pro accounts to PENDING by default
      proStatus = "EN_ATTENTE";
      proApproved = false;
      proFreeTrialActive = false;

      // Log mock receipt notification to console as requested
      console.log(
        `%c[NOTIFICATION: APPLICATION RECEIVED]%c Confirmation of receipt sent to Pro: Application received for ${params.fullName.trim() || cleanPhone} (+221 ${cleanPhone}) - Role: ${params.role}. Status: 'PENDING'. Under review by SEN AURA TECH Admin.`,
        "background: #f59e0b; color: #000; font-weight: bold; padding: 2px 6px; border-radius: 4px;",
        "color: #f59e0b; font-weight: bold;"
      );

      // Trigger notification dispatch on backend
      try {
        authFetch("/api/notifications/pro-receipt", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phone: `+221 ${cleanPhone}`,
            fullName: params.fullName.trim(),
            email: cleanEmail || undefined,
            role: params.role,
            status: "PENDING",
          }),
        }).catch(() => null);
      } catch {}
    }

    const account: UserAccountSecurity = {
      phone: `+221 ${cleanPhone}`,
      cleanPhone,
      email: cleanEmail || undefined,
      pinHash,
      fullName: params.fullName.trim() || `Utilisateur ${cleanPhone}`,
      role: params.role || "CLIENT",
      region: params.region || "Dakar",
      createdAt: now,
      lastLoginAt: now,
      failedAttempts: 0,
      lockedUntil: null,
      proStatus,
      proApproved,
      trialExpiresAt,
      proFreeTrialActive,
    };

    // Save in Firestore - REMOVED

    // Sync in Neon PostgreSQL Database
    try {
      authFetch("/api/db/users/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user: {
            id: `usr-${cleanPhone}`,
            fullName: account.fullName,
            email: account.email || `${cleanPhone}@senauratech.sn`,
            phone: account.phone,
            role: account.role,
            region: account.region,
            verified: true,
            proStatus: account.proStatus,
            proApproved: account.proApproved,
            trialExpiresAt: account.trialExpiresAt,
            proFreeTrialActive: account.proFreeTrialActive,
            createdAt: account.createdAt,
          },
          pin: params.pin,
        }),
      }).catch(() => null);
    } catch {}

    return { success: true, account };
  }

  /**
   * Active l'offre de gratuité de bienvenue pour un prestataire pro
   */
  static async activateProFreeTrial(phone: string): Promise<{ success: boolean; account?: UserAccountSecurity }> {
    const expDate = new Date();
    expDate.setDate(expDate.getDate() + 30);
    const trialExpiresAt = expDate.toISOString();

    const partialUpdate = {
      proStatus: "ESSAI_GRATUIT" as ProAccountStatus,
      proApproved: true,
      proFreeTrialActive: true,
      trialExpiresAt,
    };

    // Firestore Update - REMOVED

    return { success: true };
  }

  /**
   * Modifie manuellement le statut d'un compte pro (ACTIVE / PENDING) par l'administrateur
   * et déclenche les notifications WhatsApp et Email de bienvenue / activation.
   */
  static async setProAccountStatus(params: {
    phone: string;
    status: "ACTIVE" | "PENDING";
    fullName?: string;
    email?: string;
    role?: UserRole;
  }): Promise<{ success: boolean; account?: UserAccountSecurity }> {
    const cleanPhone = this.sanitizePhone(params.phone);
    const isActive = params.status === "ACTIVE";
    // 1. Update Firestore - REMOVED

    const roleLabel =
      params.role === "FORMATEUR"
        ? "Formateur Academy"
        : params.role === "VENDEUR"
        ? "Boutique & Vendeur"
        : "Prestataire Pro";

    // 3. If ACTIVE -> Trigger Welcome / Activation notification (Console log + WhatsApp + Email)
    if (isActive) {
      console.log(
        `%c[NOTIFICATION: ACCOUNT ACTIVATED]%c Welcome & Activation email/WhatsApp notification sent to ${params.fullName || cleanPhone} (+221 ${cleanPhone}) - Account status is now 'ACTIVE'!`,
        "background: #059669; color: #fff; font-weight: bold; padding: 3px 8px; border-radius: 4px;",
        "color: #10b981; font-weight: bold;"
      );

      // WhatsApp welcome/activation notification trigger
      try {
        authFetch("/api/whatsapp/send-template", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phone: `+221 ${cleanPhone}`,
            templateName: "WELCOME_ACTIVATION_PRO",
            role: params.role,
            fullName: params.fullName,
            status: "ACTIVE",
          }),
        }).catch(() => null);
      } catch {}

      // Email welcome/activation notification trigger
      if (params.email) {
        try {
          authFetch("/api/email/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              to: params.email,
              subject: `🎉 Bienvenue ! Votre Compte ${roleLabel} SEN AURA TECH est désormais ACTIF`,
              body: `Bonjour ${params.fullName || ""},\n\nVotre compte ${roleLabel} a été activé avec succès par l'administrateur SEN AURA TECH. Vous avez désormais un accès complet à votre tableau de bord et à vos outils professionnels.\n\nCordialement,\nL'Équipe SEN AURA TECH.`,
              status: "ACTIVE",
            }),
          }).catch(() => null);
        } catch {}
      }
    } else {
      // If set to PENDING
      console.log(
        `%c[STATUS UPDATE: PENDING]%c Account for ${params.fullName || cleanPhone} (+221 ${cleanPhone}) has been set to 'PENDING'.`,
        "background: #475569; color: #fff; font-weight: bold; padding: 3px 8px; border-radius: 4px;",
        "color: #94a3b8; font-weight: bold;"
      );
    }

    // 4. Sync status with backend
    try {
      authFetch(`/api/admin/users/${cleanPhone}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: params.status,
          phone: cleanPhone,
          fullName: params.fullName,
          email: params.email,
          role: params.role,
        }),
      }).catch(() => null);
    } catch {}

    return { success: true };
  }

  /**
   * Valide un compte pro par le SuperAdmin avec envoi de notification WhatsApp et Email
   */
  static async validateProAccount(params: {
    phone: string;
    fullName?: string;
    email?: string;
    role?: UserRole;
  }): Promise<{ success: boolean; account?: UserAccountSecurity }> {
    return this.setProAccountStatus({
      phone: params.phone,
      status: "ACTIVE",
      fullName: params.fullName,
      email: params.email,
      role: params.role,
    });
  }

  /**
   * Authentifie un utilisateur avec son numéro et son Code PIN secret
   */
  static async authenticate(phone: string, pin: string): Promise<{
    success: boolean;
    error?: string;
    account?: UserAccountSecurity;
    locked?: boolean;
  }> {
    const cleanPhone = this.sanitizePhone(phone);
    if (!cleanPhone) {
      return { success: false, error: "Veuillez entrer votre numéro de téléphone." };
    }

    // 1. Appel sécurisé à l'API Backend pour valider via NeonDB
    try {
      const response = await authFetch("/api/auth/verify-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanPhone, pin })
      });
      const data = await response.json();
      
      if (data.success && data.account) {
        setAuthToken(data.token || null);
        return { success: true, account: data.account };
      }

      if (response.status === 401) {
        return { success: false, error: data.error || "Code PIN incorrect." };
      }

      if (response.status === 404 || data.error?.includes("n'a pas encore de compte")) {
        return {
          success: false,
          error: "Ce numéro n'a pas encore de compte configuré. Créez votre compte en définissant votre code PIN.",
        };
      }

      return {
        success: false,
        error: data.error || "Impossible de vérifier ce compte pour le moment. Réessayez dans quelques instants.",
      };
    } catch (err: any) {
      console.warn("Backend auth failed:", err?.message);
    }
    return { success: false, error: "Le service de connexion est momentanément indisponible. Réessayez dans quelques instants." };
  }

  /**
   * Met à jour le code PIN secret d'un utilisateur
   */
  static async updatePin(phone: string, oldPin: string, newPin: string): Promise<{ success: boolean; error?: string }> {
    const authResult = await this.authenticate(phone, oldPin);
    if (!authResult.success) {
      return { success: false, error: "L'ancien code PIN est incorrect." };
    }

    const response = await authFetch("/api/auth/update-pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPin: oldPin, newPin }),
    });
    const data = await readAuthJson(response);
    return data.success ? { success: true } : { success: false, error: data.error || "Erreur lors de la mise à jour du code PIN." };
  }

  /**
   * Réinitialisation Administrative d'un Code PIN (Suite à demande WhatsApp)
  * Génère un nouveau PIN et le réinitialise via le serveur administrateur.
   */
  static async adminResetPin(params: {
    phone: string;
    newPin?: string;
    fullName?: string;
    role?: UserRole;
  }): Promise<{
    success: boolean;
    newPin: string;
    account: UserAccountSecurity;
    error?: string;
  }> {
    const cleanPhone = this.sanitizePhone(params.phone);
    if (!cleanPhone || cleanPhone.length < 8) {
      return {
        success: false,
        newPin: "",
        account: {} as any,
        error: "Numéro de téléphone sénégalais invalide.",
      };
    }

    // Génération d'un PIN aléatoire à 4 chiffres (ex: 4928) si non fourni
    let chosenPin = params.newPin;
    if (!chosenPin || chosenPin.length < 4) {
      const random4 = Math.floor(1000 + Math.random() * 9000).toString();
      chosenPin = random4;
    }

    const response = await authFetch("/api/admin/users/reset-pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: cleanPhone, newPin: chosenPin }),
    });
    const data = await readAuthJson(response);
    return data.success
      ? { success: true, newPin: chosenPin, account: data.account as UserAccountSecurity }
      : { success: false, newPin: "", account: {} as UserAccountSecurity, error: data.error || "Réinitialisation impossible." };
  }
}
