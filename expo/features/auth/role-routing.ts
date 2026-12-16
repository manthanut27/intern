import type { MobileUserRole, UserRole } from '@/types/api';

export type RoleRouteGroup =
  | '/(hospital)/dashboard'
  | '/(medical)/dashboard'
  | '/(claims)/dashboard'
  | '/(member)/dashboard';

const ROLE_HOME_ROUTES: Record<MobileUserRole, RoleRouteGroup> = {
  HOSPITAL_DESK: '/(hospital)/dashboard',
  MEDICAL_OFFICER: '/(medical)/dashboard',
  CLAIMS_MANAGER: '/(claims)/dashboard',
  MEMBER: '/(member)/dashboard',
};

export function getHomeRouteForRole(role: UserRole): RoleRouteGroup | '/(auth)/login' {
  if (role === 'ADMIN') {
    return '/(auth)/login';
  }
  return ROLE_HOME_ROUTES[role];
}

export function getRoleDisplayName(role: UserRole): string {
  switch (role) {
    case 'HOSPITAL_DESK':
      return 'Hospital Desk';
    case 'MEDICAL_OFFICER':
      return 'Medical Officer';
    case 'CLAIMS_MANAGER':
      return 'Claims Manager';
    case 'MEMBER':
      return 'Member';
    case 'ADMIN':
      return 'Admin (Web Only)';
  }
}
