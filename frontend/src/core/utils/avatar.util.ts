/**
 * Resolves avatar identifier/path from profiles table or selection to an accessible URL.
 * Handles database defaults ('guest_avatar'), asset folder images, and full external URLs.
 */
export function resolveAvatarUrl(rawUrl?: string | null): string {
  if (!rawUrl) {
    return '/avatar/avatar.webp';
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return '/avatar/avatar.webp';
  }
  // Database column default: 'guest_avatar'
  if (
    trimmed === 'guest_avatar' ||
    trimmed === 'guest_avatar.webp' ||
    trimmed === '/avatar/guest_avatar.webp' ||
    trimmed === '/assets/avatar/guest_avatar.webp' ||
    trimmed === 'assets/avatar/guest_avatar.webp'
  ) {
    return '/avatar/guest_avatar.webp';
  }
  // Cool donkey avatar
  if (
    trimmed === 'avatar' ||
    trimmed === 'avatar.webp' ||
    trimmed === '/avatar/avatar.webp' ||
    trimmed === '/assets/avatar/avatar.webp' ||
    trimmed === 'assets/avatar/avatar.webp' ||
    trimmed === 'avatar.jpeg' ||
    trimmed === '/avatar/avatar.jpeg' ||
    trimmed === 'avatar.jpg' ||
    trimmed === '/avatar/avatar.jpg'
  ) {
    return '/avatar/avatar.webp';
  }
  // Ignore external Google profile picture URLs (do not use Google info)
  if (trimmed.includes('googleusercontent.com') || trimmed.includes('google.com')) {
    return '/avatar/avatar.webp';
  }
  // External URLs (non-Google)
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  // Absolute paths
  if (trimmed.startsWith('/')) {
    return trimmed;
  }
  // Relative asset/avatar paths
  if (trimmed.startsWith('assets/') || trimmed.startsWith('avatar/')) {
    return `/${trimmed}`;
  }
  return `/avatar/${trimmed}`;
}
