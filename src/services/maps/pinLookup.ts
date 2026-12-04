export type PinPlace = {
  city: string;
  state: string;
};

type PostalOffice = {
  District?: string;
  State?: string;
};

type PostalResponse = {
  Status?: string;
  PostOffice?: PostalOffice[];
};

/** India Post: a 6-digit PIN determines the district (city) and state. */
export async function lookupPin(pin: string, signal?: AbortSignal): Promise<PinPlace | null> {
  const code = pin.replace(/\D/g, '');
  if (code.length !== 6) return null;
  const response = await fetch(`https://api.postalpincode.in/pincode/${code}`, { signal });
  if (!response.ok) return null;
  const body = (await response.json()) as PostalResponse[];
  const office = body[0]?.Status === 'Success' ? body[0].PostOffice?.[0] : undefined;
  const city = office?.District?.trim() ?? '';
  const state = office?.State?.trim() ?? '';
  if (!city && !state) return null;
  return { city, state };
}

/** PIN is required. City and state count only after that PIN is found. */
export function pinPlaceIssue(parts: { pinCode: string; city: string; state: string }) {
  if (!/^\d{6}$/.test(parts.pinCode.trim())) return 'pin' as const;
  if (!parts.city.trim() || !parts.state.trim()) return 'lookup' as const;
  return null;
}
