import { useEffect, useState } from 'react';

import { shiftsApi } from './shiftsApi';

export type LocalityPostingGate = {
  allowed: boolean;
  registered_workers: number;
  required_workers: number;
  radius_km: number;
  message: string | null;
};

/** Null while the workplace is unknown or the check has not returned. */
export function useLocalityPostingGate(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): LocalityPostingGate | null {
  const [gate, setGate] = useState<LocalityPostingGate | null>(null);

  useEffect(() => {
    if (latitude == null || longitude == null) {
      setGate(null);
      return;
    }
    let ignore = false;
    shiftsApi
      .postingGate(latitude, longitude)
      .then(result => {
        if (!ignore) setGate(result);
      })
      .catch(() => {
        if (!ignore) setGate(null);
      });
    return () => {
      ignore = true;
    };
  }, [latitude, longitude]);

  return gate;
}
