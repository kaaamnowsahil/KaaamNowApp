export type Option = { id: string; label: string; names?: Record<string, string> };

export type PickedAddress = {
  address: string;
  lat: number;
  lng: number;
  street?: string;
  locality?: string;
  city?: string;
  state?: string;
  pinCode?: string;
};
