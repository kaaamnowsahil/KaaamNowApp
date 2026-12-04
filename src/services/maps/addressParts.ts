import type { PickedAddress } from '@/types';

export type AddressParts = {
  street: string;
  locality: string;
  city: string;
  state: string;
  pinCode: string;
};

export const EMPTY_ADDRESS_PARTS: AddressParts = {
  street: '',
  locality: '',
  city: '',
  state: '',
  pinCode: '',
};

export const composeAddress = (parts: AddressParts) => {
  const seen: string[] = [];
  for (const part of [parts.street, parts.locality, parts.city, parts.state, parts.pinCode]) {
    const value = part.trim();
    if (value && !seen.some(item => item.toLowerCase() === value.toLowerCase())) seen.push(value);
  }
  return seen.join(', ');
};

export const streetFromSaved = (
  address: string,
  parts: Omit<AddressParts, 'street'>,
) => {
  let street = address.trim();
  for (const tail of [parts.pinCode, parts.state, parts.city, parts.locality]) {
    const value = tail.trim();
    if (!value) continue;
    const suffix = `, ${value}`;
    if (street.toLowerCase().endsWith(suffix.toLowerCase())) {
      street = street.slice(0, -suffix.length).trim();
    }
  }
  return street;
};

export const partsFromSaved = (
  address: string | null | undefined,
  saved: {
    locality?: string | null;
    city?: string | null;
    state?: string | null;
    pin_code?: string | null;
  },
): AddressParts => {
  const parts = {
    street: '',
    locality: saved.locality ?? '',
    city: saved.city ?? '',
    state: saved.state ?? '',
    pinCode: saved.pin_code ?? '',
  };
  parts.street = streetFromSaved(address ?? '', parts);
  return parts;
};

export const partsFromPicked = (picked: PickedAddress): AddressParts => {
  const parts: AddressParts = {
    street: picked.street ?? '',
    locality: picked.locality ?? '',
    city: picked.city ?? '',
    state: picked.state ?? '',
    pinCode: picked.pinCode ?? '',
  };
  if (!composeAddress(parts)) parts.street = picked.address;
  return parts;
};

export const withAddressPart = <T extends AddressParts & { address: string }>(
  form: T,
  key: keyof AddressParts,
  value: string,
): T => {
  const nextValue = key === 'pinCode' ? value.replace(/\D/g, '').slice(0, 6) : value;
  const parts: AddressParts = {
    street: form.street,
    locality: form.locality,
    city: form.city,
    state: form.state,
    pinCode: form.pinCode,
    [key]: nextValue,
  };
  return { ...form, ...parts, address: composeAddress(parts) };
};

export const withPickedAddress = <T extends AddressParts & { address: string }>(
  form: T,
  picked: PickedAddress,
): T => {
  const parts = partsFromPicked(picked);
  return { ...form, ...parts, address: composeAddress(parts) || picked.address };
};
