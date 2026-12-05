import { apiBaseUrl } from '@/services/auth/authApi';
import i18n from '@/services/i18n/i18n';
import type { Option } from '@/types';

import { apiRequest } from './apiClient';

/** Local media is served from the API host root (e.g. /media/avatars/x.jpg). */
export const mediaUrl = (url: string | null | undefined) => {
  if (!url) return null;
  if (/^https?:\/\//.test(url)) return url;
  return `${apiBaseUrl.replace(/\/api\/v\d+\/?$/, '')}${url}`;
};

export type MyWorkerProfile = {
  id: string;
  full_name: string;
  photo_url: string | null;
  phone: string;
  address_text: string | null;
  locality: string | null;
  city?: string | null;
  state?: string | null;
  pin_code?: string | null;
  latitude: number | null;
  longitude: number | null;
  category_slugs: string[];
  is_available: boolean;
  verification_status: 'pending' | 'verified' | 'rejected';
  verification_note?: string | null;
  rating_avg: number;
  rating_count: number;
  /** Account on hold: no new shifts until support lifts it. */
  banned_at?: string | null;
  /** Why this account is on hold. Empty when the hold came from strikes. */
  hold_reason?: string | null;
  /** Fewer shifts in the feed until then (strikes). */
  feed_limited_until?: string | null;
};

export type MyBusinessProfile = {
  id: string;
  business_name: string;
  logo_url: string | null;
  phone: string;
  verification_status: string;
  verification_note?: string | null;
  address_text: string | null;
  locality: string | null;
  city?: string | null;
  state?: string | null;
  pin_code?: string | null;
  latitude: number | null;
  longitude: number | null;
  business_type_slugs: string[];
  rating_avg: number;
  rating_count: number;
  /** Account on hold: no new shifts until support lifts it. */
  held_at?: string | null;
  /** Why this account is on hold. */
  hold_reason?: string | null;
};

export type MyAccount = {
  phone: string;
  full_name: string;
  photo_url: string | null;
  language_code: string;
  theme_preference: 'system' | 'light' | 'dark';
  business_profile?: {
    business_name: string;
    verification_status: string;
  } | null;
};

export type MyProfileResponse = {
  profile_type: string;
  account: MyAccount;
  worker?: MyWorkerProfile | null;
  business?: MyBusinessProfile | null;
};

export type ProfilePatch = {
  full_name?: string;
  language_code?: string;
  theme_preference?: 'system' | 'light' | 'dark';
  business_name?: string;
  business_type_slugs?: string[];
  category_slugs?: string[];
  address_text?: string;
  locality?: string | null;
  city?: string | null;
  state?: string | null;
  pin_code?: string | null;
  latitude?: number;
  longitude?: number;
};

export type PickedImage = { uri: string; type: string; fileName: string };

type LookupItem = {
  slug: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  names?: Record<string, string>;
};

const toOptions = (items: LookupItem[]): Option[] =>
  items
    .filter(item => item.is_active)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(item => {
      const code = (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0] ?? 'en';
      return { id: item.slug, label: item.names?.[code] || item.name, names: item.names };
    });

export const meApi = {
  profile: () => apiRequest<MyProfileResponse>('GET', '/me/profile'),
  updateProfile: (body: ProfilePatch) =>
    apiRequest<MyProfileResponse>('PATCH', '/me/profile', { body }),
  /** Worker photo or the primary Business / Work logo. */
  uploadProfileImage: (image: PickedImage) => {
    const form = new FormData();
    form.append('file', {
      uri: image.uri,
      type: image.type,
      name: image.fileName,
    } as never);
    return apiRequest<MyProfileResponse>('POST', '/me/profile/image', {
      body: form,
    });
  },
  /** Personal selfie after signup (same endpoint as web). */
  uploadSelfie: (image: PickedImage) => {
    const form = new FormData();
    form.append('file', {
      uri: image.uri,
      type: image.type,
      name: image.fileName || 'selfie.jpg',
    } as never);
    return apiRequest<MyProfileResponse>('POST', '/me/selfie', {
      body: form,
    });
  },
  workCategories: async () =>
    toOptions(await apiRequest<LookupItem[]>('GET', '/work-categories')),
  businessTypes: async () =>
    toOptions(await apiRequest<LookupItem[]>('GET', '/business-types')),
};
