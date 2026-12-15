import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { getCatalog } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import type { CatalogOptions } from '../types';

let cache: CatalogOptions | null = null;
let inflight: Promise<CatalogOptions> | null = null;

/** Loads GET /api/catalog/options once per session and shares it across components. */
export function useCatalog(): { catalog: CatalogOptions | null; loading: boolean } {
  const [catalog, setCatalog] = useState<CatalogOptions | null>(cache);

  useEffect(() => {
    if (cache) return;
    let active = true;
    inflight ??= getCatalog();
    inflight
      .then((data) => {
        cache = data;
        if (active) setCatalog(data);
      })
      .catch((err) => {
        inflight = null;
        toast.error(getErrorMessage(err, 'Could not load catalog options'));
      });
    return () => {
      active = false;
    };
  }, []);

  return { catalog, loading: catalog === null };
}
