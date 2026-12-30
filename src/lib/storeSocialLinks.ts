export type StoreSocialLinks = {
  instagramUrl: string | null;
  facebookUrl: string | null;
};

function isFacebookUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;

  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    return (
      hostname === "facebook.com" ||
      hostname.endsWith(".facebook.com") ||
      hostname === "fb.com" ||
      hostname.endsWith(".fb.com") ||
      hostname === "fb.watch"
    );
  } catch {
    return false;
  }
}

/**
 * Older stores sometimes saved a Facebook page in the only available
 * Instagram field. Classify that link correctly without losing it.
 */
export function resolveStoreSocialLinks(
  instagramUrl: string | null | undefined,
  facebookUrl: string | null | undefined,
): StoreSocialLinks {
  const instagram = instagramUrl?.trim() || null;
  const facebook = facebookUrl?.trim() || null;

  if (instagram && isFacebookUrl(instagram)) {
    return {
      instagramUrl: null,
      facebookUrl: facebook ?? instagram,
    };
  }

  return {
    instagramUrl: instagram,
    facebookUrl: facebook,
  };
}
