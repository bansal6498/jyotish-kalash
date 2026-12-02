import type { AuthTokens } from '@/lib/session';

export type AdminRole = 'owner' | 'astrologer';

export interface AdminProfile {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  astrologerId: string | null;
}

export interface AdminLoginResponse {
  tokens: AuthTokens;
  admin: AdminProfile;
}
