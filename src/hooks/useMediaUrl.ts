import { useEffect, useState } from 'react';
import { isMediaUri, resolveMediaUrl } from '../data/mediaStore';

export interface MediaUrlState {
  url: string | undefined;
  loading: boolean;
  missing: boolean;
}

export function useMediaUrl(src?: string): MediaUrlState {
  const isMedia = isMediaUri(src);
  const [resolved, setResolved] = useState<MediaUrlState>(() => ({
    url: isMedia ? undefined : src,
    loading: isMedia,
    missing: false,
  }));

  useEffect(() => {
    if (!src) {
      setResolved({ url: undefined, loading: false, missing: false });
      return;
    }
    if (!isMediaUri(src)) {
      setResolved({ url: src, loading: false, missing: false });
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;

    setResolved({ url: undefined, loading: true, missing: false });

    resolveMediaUrl(src)
      .then((nextUrl) => {
        if (cancelled) {
          if (nextUrl) URL.revokeObjectURL(nextUrl);
          return;
        }
        objectUrl = nextUrl;
        if (nextUrl) {
          setResolved({ url: nextUrl, loading: false, missing: false });
        } else {
          setResolved({ url: undefined, loading: false, missing: true });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResolved({ url: undefined, loading: false, missing: true });
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [src]);

  return resolved;
}
