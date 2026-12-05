import { create } from 'zustand';

import type { PickedImage } from '@/services/api/meApi';

export type UserRole = 'worker' | 'business';

export type GeoPoint = { lat: number; lng: number };

export type WorkerSignup = {
  fullName: string;
  phone: string;
  email?: string;
  age: number;
  address: string;
  locality?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  location?: GeoPoint;
  workTypes: string[];
  /** Kept in memory only until server-side registration completes. */
  password: string;
  /** Front-camera selfie; uploaded after OTP verifies. */
  selfie: PickedImage;
};

export type BusinessSignup = {
  businessName: string;
  contactName: string;
  phone: string;
  email?: string;
  address: string;
  locality?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  location?: GeoPoint;
  businessTypes: string[];
  /** Kept in memory only until server-side registration completes. */
  password?: string;
  /** Front-camera selfie of the contact; uploaded after OTP verifies. */
  selfie: PickedImage;
};

type OnboardingState = {
  role: UserRole | null;
  worker: WorkerSignup | null;
  business: BusinessSignup | null;
  setRole: (role: UserRole) => void;
  setWorker: (worker: WorkerSignup) => void;
  setBusiness: (business: BusinessSignup) => void;
  clearSignup: () => void;
};

/** Sign-up details held until the phone is verified and the account is created. */
export const useOnboardingStore = create<OnboardingState>(set => ({
  role: null,
  worker: null,
  business: null,
  setRole: role => set({ role }),
  setWorker: worker => set({ worker }),
  setBusiness: business => set({ business }),
  clearSignup: () => set({ role: null, worker: null, business: null }),
}));
