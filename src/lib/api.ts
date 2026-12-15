const rawApiBase =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') ?? '';

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!rawApiBase) {
    return normalizedPath;
  }
  return `${rawApiBase}${normalizedPath}`;
}
