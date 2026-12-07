/** Admin tokens carry this audience; app tokens never do, so neither works in the other's place. */
export const ADMIN_AUDIENCE = 'budtale-admin';
/** The passport strategy guarding the admin API. */
export const ADMIN_JWT = 'admin-jwt';
/** How long an admin sign-in lasts. */
export const ADMIN_TOKEN_TTL = '8h';

/** The signed-in admin, as the guard hands it to a route. */
export interface AdminPrincipal {
  id: string;
  email: string;
}

export interface AuthedAdminRequest {
  user: AdminPrincipal;
}
