/**
 * Role helpers for Payload access functions.
 *
 * Roles live on the `users` collection (`admin` | `editor`). Keep these helpers
 * dependency-free so they can be used from both collection configs and server code.
 */
export type StaffRole = 'admin' | 'editor';

export function hasRole(user: unknown, role: StaffRole): boolean {
  if (!user || typeof user !== 'object' || !('roles' in user)) return false;

  const roles = (user as { roles?: unknown }).roles;
  return Array.isArray(roles) && roles.includes(role);
}

export function isAdmin(user: unknown): boolean {
  return hasRole(user, 'admin');
}

export function isStaff(user: unknown): boolean {
  return hasRole(user, 'admin') || hasRole(user, 'editor');
}
