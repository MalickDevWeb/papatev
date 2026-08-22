export interface RuntimeState {
  quotes: any[];
  products: any[];
  orders: any[];
  courses: any[];
  bookings: any[];
  partners: any[];
  providers: any[];
  users: any[];
  logs: any[];
  trainerStudents: any[];
  trainerAssignments: any[];
  trainerPayouts: any[];
  trainerCertificates: any[];
  trainerSchedules: any[];
  vendorProducts: any[];
  vendorOrders: any[];
  vendorPayouts: any[];
  proProfile: any;
  proMissions: any[];
  proPayouts: any[];
  partnerProjects: any[];
  partnerPayouts: any[];
  ambassadorApplications: any[];
  ambassadorProspects: any[];
  ambassadorCommissions: any[];
  ambassadorPayouts: any[];
}

/**
 * Transitional runtime state for compatibility fallbacks and operational logs.
 * It is not a data cache: Neon remains authoritative for persisted data.
 */
export const runtimeState: RuntimeState = {
  quotes: [],
  products: [],
  orders: [],
  courses: [],
  bookings: [],
  partners: [],
  providers: [],
  users: [],
  logs: [
    {
      id: "LOG-001",
      action: "INITIALISATION_API",
      description: "Moteur Backend SEN AURA TECH initialisé avec succès",
      user: "SYSTEM",
      timestamp: new Date().toISOString(),
    },
  ],
  trainerStudents: [],
  trainerAssignments: [],
  trainerPayouts: [],
  trainerCertificates: [],
  trainerSchedules: [],
  vendorProducts: [],
  vendorOrders: [],
  vendorPayouts: [],
  proProfile: {
    fullName: "Technicien SEN AURA",
    phone: "+221",
    email: "",
    profession: "Technicien Agréé & Installateur Expert",
    bio: "Spécialiste en installation et maintenance.",
    rating: 5.0,
    reviewsCount: 0,
    hourlyRateFCFA: 15000,
    experienceYears: 1,
    isOnline: true,
    coverageAreas: ["Dakar", "Thiès", "Mbour", "Saint-Louis"],
    skills: ["Énergie Solaire", "Réseaux Fibre", "Vidéosurveillance CCTV"],
    badge: "Technicien Certifié SEN AURA TECH",
  },
  proMissions: [],
  proPayouts: [],
  partnerProjects: [],
  partnerPayouts: [],
  ambassadorApplications: [],
  ambassadorProspects: [],
  ambassadorCommissions: [],
  ambassadorPayouts: [],
};
