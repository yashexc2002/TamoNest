export type PlanTier = 'free' | 'premium';

export const PLAN_LIMITS = {
  free: {
    maxActiveTasks: 5,
    maxWebsiteProfiles: 3,
    maxThemes: 6,
    maxPetEvolutionLevel: 3,
    cloudSync: false,
  },
  premium: {
    maxActiveTasks: Infinity,
    maxWebsiteProfiles: Infinity,
    maxThemes: Infinity,
    maxPetEvolutionLevel: 10,
    cloudSync: true,
  },
} as const;