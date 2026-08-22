import { UserDTO, QuoteRequestDTO, BookingDTO, CartItemDTO, OrderDTO, TicketDTO, UserRole, ProfileType, ProfileSubscriptionDTO, UserProfileDataDTO, ProductDTO } from "../shared/contracts/types";
import { eventBus, EVENTS } from "../shared/events/event-bus";
import { PROFILES_METADATA, buildDefaultUserProfiles } from "../config/profilesConfig";
import { authFetch, getAuthToken, setAuthToken } from "../lib/authFetch";

class Store {
  isLoggedIn: boolean = false;

  currentUser: UserDTO = {
    id: "guest",
    fullName: "Visiteur / Invité",
    email: "invite@senauratech.sn",
    phone: "+221",
    role: "CLIENT",
    activeProfile: "CLIENT",
    profiles: buildDefaultUserProfiles({ id: "guest", fullName: "Visiteur / Invité", role: "CLIENT" }),
    region: "Dakar",
    verified: false,
    createdAt: new Date().toISOString(),
  };

  quotes: QuoteRequestDTO[] = [];
  bookings: BookingDTO[] = [];
  orders: OrderDTO[] = [];
  cart: CartItemDTO[] = [];
  enrolledCourseIds: string[] = [];
  tickets: TicketDTO[] = [];
  private quoteDraft: Partial<QuoteRequestDTO> | null = null;
  products: any[] = [];
  courses: any[] = [];
  providers: any[] = [];

  constructor() {
    // Defer non-critical catalog hydration until after the first browser frame.
    if (typeof window === "undefined") return;

    if ("requestIdleCallback" in window) {
      window.requestIdleCallback(() => void this.initDatabaseSync(), { timeout: 1500 });
    } else {
      setTimeout(() => void this.initDatabaseSync(), 0);
    }
  }

  private async initDatabaseSync() {
    // Synchronisation Neon PostgreSQL
    try {
      const token = this.getAuthToken();

      const productsPromise = authFetch("/api/db/products").then((r) => r.json()).catch(() => ({ products: [] }));
      const coursesPromise = authFetch("/api/db/courses").then((r) => r.json()).catch(() => ({ courses: [] }));
      const providersPromise = authFetch("/api/db/providers").then((r) => r.json()).catch(() => ({ providers: [] }));

      let quotesPromise = Promise.resolve({ quotes: [] });
      let bookingsPromise = Promise.resolve({ bookings: [] });
      let ordersPromise = Promise.resolve({ orders: [] });

      let isAdmin = false;
      if (token) {
        try {
          const payloadB64 = token.split('.')[1];
          const payloadStr = atob(payloadB64.replace(/-/g, '+').replace(/_/g, '/'));
          const payload = JSON.parse(payloadStr);
          if (payload.role === "ADMIN") {
            isAdmin = true;
          }
        } catch (e) {}
      }

      if (isAdmin) {
        quotesPromise = authFetch("/api/db/quotes").then((r) => r.json()).catch(() => ({ quotes: [] }));
        bookingsPromise = authFetch("/api/db/bookings").then((r) => r.json()).catch(() => ({ bookings: [] }));
        ordersPromise = authFetch("/api/db/orders").then((r) => r.json()).catch(() => ({ orders: [] }));
      }

      const [quotesRes, bookingsRes, ordersRes, productsRes, coursesRes, providersRes] = await Promise.all([
        quotesPromise,
        bookingsPromise,
        ordersPromise,
        productsPromise,
        coursesPromise,
        providersPromise,
      ]);

      if (quotesRes?.quotes && quotesRes.quotes.length > 0) {
        this.quotes = quotesRes.quotes;
      }
      if (bookingsRes?.bookings && bookingsRes.bookings.length > 0) {
        this.bookings = bookingsRes.bookings;
      }
      if (ordersRes?.orders && ordersRes.orders.length > 0) {
        this.orders = ordersRes.orders;
      }
      if (productsRes?.products && productsRes.products.length > 0) {
        this.products = productsRes.products;
      }
      if (coursesRes?.courses && coursesRes.courses.length > 0) {
        this.courses = coursesRes.courses;
      }
      if (providersRes?.providers && providersRes.providers.length > 0) {
        this.providers = providersRes.providers;
      }
    } catch (e) {
      console.info("Neon fetch initialization fallback");
    }

    // Neon is the sole data source; the initial load above is authoritative.
  }

  async loginWithPhone(
    phone: string,
    fullName: string,
    role: UserRole,
    region: string,
    pin: string = "1234",
    proStatus?: any,
    trialExpiresAt?: string,
    proApproved?: boolean,
    userId?: string
  ) {
    const isPro = role === "PROFESSIONAL" || role === "FORMATEUR" || role === "VENDEUR";
    const initialProStatus = proStatus || (isPro ? "EN_ATTENTE" : undefined);
    const initialApproved = proApproved !== undefined ? proApproved : !isPro;

    const safeName = fullName || "Utilisateur SEN AURA";
    const user: UserDTO = {
      id: userId || `user-${Date.now().toString().slice(-4)}`,
      fullName: safeName,
      email: `${safeName.toLowerCase().replace(/\s+/g, ".")}@senauratech.sn`,
      phone: phone.startsWith("+221") ? phone : `+221 ${phone}`,
      role: role || "CLIENT",
      activeProfile: (role as ProfileType) || "CLIENT",
      profiles: buildDefaultUserProfiles({ id: userId, fullName, role, region, proStatus, proApproved }),
      region: region || "Dakar",
      verified: true,
      proStatus: initialProStatus,
      proApproved: initialApproved,
      trialExpiresAt: trialExpiresAt,
      proFreeTrialActive: initialProStatus === "ESSAI_GRATUIT",
      createdAt: new Date().toISOString(),
    };
    this.currentUser = user;
    this.isLoggedIn = true;

    try {
      const profilesResponse = await authFetch("/api/profiles");
      if (profilesResponse.ok) {
        const profileData = await profilesResponse.json();
        for (const row of profileData.profiles || []) {
          const latestSubscription = (row.subscriptions || [])[0];
          this.currentUser.profiles = {
            ...(this.currentUser.profiles || {}),
            [row.profile_type]: {
              type: row.profile_type,
              active: row.status === "ACTIVE" && ["ACTIVE", "TRIAL"].includes(latestSubscription?.status),
              title: row.profile_type,
              displayName: row.display_name || this.currentUser.fullName,
              companyOrBoutiqueName: row.company_name || undefined,
              academyName: row.academy_name || undefined,
              professionOrCategory: row.profession || undefined,
              bioOrDescription: row.bio || undefined,
              region: row.region || this.currentUser.region,
              address: row.address || undefined,
              subscription: {
                profileType: row.profile_type,
                planId: latestSubscription?.plan_id || "pending",
                planName: latestSubscription?.plan_name || "En attente",
                billingCycle: latestSubscription?.billing_cycle || "MONTHLY",
                priceFCFA: Number(latestSubscription?.price_fcfa || 0),
                status: latestSubscription?.status || "PENDING_PAYMENT",
                trialEndsAt: latestSubscription?.trial_ends_at || undefined,
                expiresAt: latestSubscription?.expires_at || undefined,
                features: latestSubscription?.features || [],
                activatedAt: latestSubscription?.created_at || new Date().toISOString(),
              },
              createdAt: row.created_at || new Date().toISOString(),
            },
          };
        }
      }
    } catch {}

    // Sync to Neon PostgreSQL — endpoint returns a JWT token (first login or refresh)
    try {
      const existingToken = this.getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (existingToken) headers.Authorization = `Bearer ${existingToken}`;
      authFetch("/api/db/users/sync", {
        method: "POST",
        headers,
        body: JSON.stringify({ user, pin }),
      })
        .then((r) => r.json())
        .then((data) => {
          // Store the token returned by the server (first login generates a new one)
          if (data?.token && data.token !== existingToken) {
            this.setAuthToken(data.token);
          }
        })
        .catch(() => null);
    } catch {}

    eventBus.publish(EVENTS.ROLE_CHANGED, role);
    eventBus.publish("PROFILE_SWITCHED", (role as ProfileType) || "CLIENT");
  }

  setAuthToken(token: string | null) {
    setAuthToken(token);
  }

  getAuthToken(): string | null {
    return getAuthToken();
  }

  logout() {
    this.isLoggedIn = false;
    this.currentUser = {
      id: "guest",
      fullName: "Visiteur / Invité",
      email: "invite@senauratech.sn",
      phone: "+221",
      role: "CLIENT",
      activeProfile: "CLIENT",
      profiles: buildDefaultUserProfiles({ id: "guest", fullName: "Visiteur / Invité", role: "CLIENT" }),
      region: "Dakar",
      verified: false,
      createdAt: new Date().toISOString(),
    };
    this.setAuthToken(null);
    eventBus.publish(EVENTS.ROLE_CHANGED, "CLIENT");
    eventBus.publish("PROFILE_SWITCHED", "CLIENT");
  }

  isProFreeTrialActive(): boolean {
    if (!this.currentUser.trialExpiresAt) return false;
    return new Date(this.currentUser.trialExpiresAt).getTime() > Date.now();
  }

  // --- MULTI-PROFILE & SUBSCRIPTIONS MANAGEMENT ---
  async switchProfile(profileType: ProfileType): Promise<boolean> {
    let switchedToken: string | undefined;
    if (profileType !== "CLIENT" && profileType !== "ADMIN") {
      const response = await authFetch("/api/profiles");
      if (!response.ok) return false;
      const data = await response.json();
      const serverProfile = (data.profiles || []).find((profile: any) => profile.profile_type === profileType);
      const hasActiveSubscription = serverProfile?.subscriptions?.some((subscription: any) =>
        subscription.status === "ACTIVE" || subscription.status === "TRIAL"
      );
      if (!serverProfile || serverProfile.status !== "ACTIVE" || !hasActiveSubscription) return false;
      const switchResponse = await authFetch(`/api/profiles/${serverProfile.id}/switch`, { method: "POST" });
      if (!switchResponse.ok) return false;
      const switchData = await switchResponse.json();
      switchedToken = switchData.token;
    }

    if (!this.currentUser.profiles) {
      this.currentUser.profiles = buildDefaultUserProfiles(this.currentUser);
    }

    if (profileType !== "CLIENT" && profileType !== "ADMIN" && !this.isProfileActive(profileType)) {
      return false;
    }

    // If profile exists and is active, switch to it
    this.currentUser = {
      ...this.currentUser,
      role: profileType as UserRole,
      activeProfile: profileType,
    };
    this.isLoggedIn = true;
    if (switchedToken) this.setAuthToken(switchedToken);

    eventBus.publish(EVENTS.ROLE_CHANGED, profileType);
    eventBus.publish("PROFILE_SWITCHED", profileType);
    return true;
  }

  async activateProfile(
    profileType: ProfileType,
    profileInfo: {
      displayName?: string;
      companyOrBoutiqueName?: string;
      academyName?: string;
      professionOrCategory?: string;
      bioOrDescription?: string;
      region?: string;
      address?: string;
    },
    subscriptionDetails: {
      planId: string;
      planName: string;
      billingCycle: "MONTHLY" | "YEARLY" | "LIFETIME" | "FREE";
      priceFCFA: number;
      paymentMethod?: "WAVE" | "ORANGE_MONEY" | "FREE_MONEY" | "CARD" | "FREE";
      isTrial?: boolean;
    }
  ): Promise<boolean> {
    if (!this.currentUser.profiles) {
      this.currentUser.profiles = buildDefaultUserProfiles(this.currentUser);
    }

    const now = new Date();
    const meta = PROFILES_METADATA[profileType];
    const expiry = new Date(now);
    if (subscriptionDetails.billingCycle === "YEARLY") {
      expiry.setFullYear(expiry.getFullYear() + 1);
    } else {
      expiry.setMonth(expiry.getMonth() + 1);
    }

    const trialEnds = new Date(now);
    trialEnds.setDate(trialEnds.getDate() + 30);

    const newProfileData: UserProfileDataDTO = {
      type: profileType,
      active: true,
      title: meta?.title || profileType,
      displayName: profileInfo.displayName || this.currentUser.fullName,
      companyOrBoutiqueName: profileInfo.companyOrBoutiqueName,
      academyName: profileInfo.academyName,
      professionOrCategory: profileInfo.professionOrCategory,
      bioOrDescription: profileInfo.bioOrDescription,
      region: profileInfo.region || this.currentUser.region,
      address: profileInfo.address,
      subscription: {
        profileType: profileType,
        planId: subscriptionDetails.planId,
        planName: subscriptionDetails.planName,
        billingCycle: subscriptionDetails.billingCycle,
        priceFCFA: subscriptionDetails.priceFCFA,
        status: subscriptionDetails.isTrial ? "TRIAL" : "ACTIVE",
        trialEndsAt: subscriptionDetails.isTrial ? trialEnds.toISOString() : undefined,
        expiresAt: expiry.toISOString(),
        features: meta?.coreFeatures || [],
        paymentMethod: subscriptionDetails.paymentMethod || "WAVE",
        activatedAt: now.toISOString(),
      },
      createdAt: now.toISOString(),
    };

    const response = await authFetch("/api/profiles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile: {
          id: `profile-${this.currentUser.id}-${profileType}`,
          profileType,
          status: "PENDING",
          displayName: newProfileData.displayName,
          companyOrBoutiqueName: newProfileData.companyOrBoutiqueName,
          academyName: newProfileData.academyName,
          professionOrCategory: newProfileData.professionOrCategory,
          bioOrDescription: newProfileData.bioOrDescription,
          region: newProfileData.region,
          address: newProfileData.address,
        },
        subscription: {
          ...newProfileData.subscription,
          status: "PENDING_PAYMENT",
          trialEndsAt: newProfileData.subscription.trialEndsAt,
          expiresAt: newProfileData.subscription.expiresAt,
          features: newProfileData.subscription.features,
        },
      }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new Error(error?.error || "Impossible d'enregistrer la demande d'abonnement.");
    }

    const updatedProfiles = {
      ...this.currentUser.profiles,
      [profileType]: {
        ...newProfileData,
        active: false,
        subscription: { ...newProfileData.subscription, status: "PENDING_PAYMENT" as const },
      },
    };

    this.currentUser = {
      ...this.currentUser,
      profiles: updatedProfiles,
    };

    eventBus.publish("PROFILE_REQUESTED", { profileType, profile: updatedProfiles[profileType] });
    return true;
  }

  isProfileActive(profileType: ProfileType): boolean {
    if (profileType === "CLIENT" || profileType === "ADMIN") return true;
    if (!this.currentUser.profiles) return false;
    const profile = this.currentUser.profiles[profileType];
    return !!profile && profile.active;
  }

  getProfileSubscription(profileType: ProfileType): ProfileSubscriptionDTO | null {
    if (!this.currentUser.profiles) return null;
    return this.currentUser.profiles[profileType]?.subscription || null;
  }

  activateProFreeTrial() {
    const expDate = new Date();
    expDate.setDate(expDate.getDate() + 30);
    this.currentUser = {
      ...this.currentUser,
      proStatus: "ESSAI_GRATUIT",
      proApproved: true,
      proFreeTrialActive: true,
      trialExpiresAt: expDate.toISOString(),
    };
    eventBus.publish(EVENTS.ROLE_CHANGED, this.currentUser.role);
  }

  validateProAccount(_userId?: string) {
    this.currentUser = {
      ...this.currentUser,
      proStatus: "ACTIF_ABONNE",
      proApproved: true,
    };
    eventBus.publish(EVENTS.ROLE_CHANGED, this.currentUser.role);
    eventBus.publish("USER_STATUS_CHANGED", { status: "ACTIVE", userId: _userId });
  }

  setProAccountStatus(status: "ACTIVE" | "PENDING", _userId?: string) {
    if (status === "ACTIVE") {
      this.currentUser = {
        ...this.currentUser,
        proStatus: "ACTIF_ABONNE",
        proApproved: true,
      };
    } else {
      this.currentUser = {
        ...this.currentUser,
        proStatus: "EN_ATTENTE",
        proApproved: false,
        proFreeTrialActive: false,
      };
    }
    eventBus.publish(EVENTS.ROLE_CHANGED, this.currentUser.role);
    eventBus.publish("USER_STATUS_CHANGED", { status, userId: _userId });
  }

  switchRole(role: UserRole) {
    this.switchProfile(role as ProfileType);
  }

  // Devis & Projets
  saveQuoteDraft(draft: Partial<QuoteRequestDTO>) {
    this.quoteDraft = draft;
  }

  getQuoteDraft(): Partial<QuoteRequestDTO> | null {
    return this.quoteDraft;
  }

  clearQuoteDraft() {
    this.quoteDraft = null;
  }

  addQuote(quote: QuoteRequestDTO) {
    this.quotes.unshift(quote);
    // saveQuoteToFirestore(quote);

    // Save to Neon PostgreSQL & In-Memory backend
    authFetch("/api/quotes/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(quote),
    }).catch((e) => console.error("API quote post error:", e));

    eventBus.publish(EVENTS.QUOTE_CREATED, quote);
  }

  updateQuote(id: string, updates: Partial<QuoteRequestDTO>) {
    const idx = this.quotes.findIndex((q) => q.id === id);
    if (idx >= 0) {
      this.quotes[idx] = { ...this.quotes[idx], ...updates };
      const token = this.getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      authFetch(`/api/quotes/${id}/proposal`, {
        method: "PUT",
        headers,
        body: JSON.stringify(updates),
      }).catch(() => null);

      eventBus.publish(EVENTS.QUOTE_CREATED, this.quotes[idx]);
    }
  }

  publishQuoteProposal(
    id: string,
    proposal: {
      proposalAmountFCFA: number;
      items?: QuoteRequestDTO["items"];
      adminNotes?: string;
      validUntil?: string;
      assignedExpertName?: string;
      assignedExpertPhone?: string;
    }
  ) {
    this.updateQuote(id, {
      ...proposal,
      status: "PROPOSITION_ENVOYEE",
      publishedAt: new Date().toISOString(),
    });
  }

  recordClientQuoteDecision(id: string, decision: "ACCEPTE" | "REFUSE", notes?: string) {
    this.updateQuote(id, {
      status: decision === "ACCEPTE" ? "VALIDE" : "REFUSE",
      clientDecision: decision === "ACCEPTE" ? "ACCEPTED" : "REJECTED",
      clientNotes: notes,
    });
  }

  deleteQuote(id: string) {
    this.quotes = this.quotes.filter((q) => q.id !== id);
    try {
      const token = this.getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      authFetch(`/api/quotes/${id}`, { method: "DELETE", headers }).catch(() => null);
    } catch {}
  }

  // Réservations & Interventions Pro
  addBooking(booking: BookingDTO) {
    this.bookings.unshift(booking);
    // saveBookingToFirestore(booking);

    // Save to Neon PostgreSQL
    authFetch("/api/db/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(booking),
    }).catch((e) => console.error("Neon booking post error:", e));

    eventBus.publish(EVENTS.PRO_BOOKED, booking);
  }

  // Panier & Commandes
  addToCart(product: ProductDTO, quantity = 1) {
    const existing = this.cart.find((item) => item.product.id === product.id);
    if (existing) {
      existing.quantity += quantity;
    } else {
      this.cart.push({ product, quantity });
    }
    eventBus.publish(EVENTS.PRODUCT_ADDED_TO_CART, { product, quantity });
  }

  removeFromCart(productId: string) {
    this.cart = this.cart.filter((item) => item.product.id !== productId);
    eventBus.publish(EVENTS.PRODUCT_ADDED_TO_CART, { productId });
  }

  clearCart() {
    this.cart = [];
    eventBus.publish(EVENTS.PRODUCT_ADDED_TO_CART, { cleared: true });
  }

  getCartTotalFCFA(): number {
    return this.cart.reduce((sum, item) => sum + item.product.priceFCFA * item.quantity, 0);
  }

  placeOrder(order: OrderDTO) {
    this.orders.unshift(order);
    // saveOrderToFirestore(order);

    // Save to Neon PostgreSQL
    authFetch("/api/db/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(order),
    }).catch((e) => console.error("Neon order post error:", e));

    this.clearCart();
    eventBus.publish(EVENTS.ORDER_COMPLETED, order);
  }

  enrollCourse(courseId: string) {
    if (!this.enrolledCourseIds.includes(courseId)) {
      this.enrolledCourseIds.push(courseId);
      eventBus.publish(EVENTS.COURSE_ENROLLED, courseId);
    }
  }

  createTicket(ticket: TicketDTO) {
    this.tickets.unshift(ticket);
    // saveTicketToFirestore(ticket);
    eventBus.publish(EVENTS.TICKET_CREATED, ticket);
  }
}

export const store = new Store();
