import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { type AuthResponse, type RoleName } from '@/shared/api/schemas';

export interface Session {
  token: string;
  username: string;
  email: string;
  role: string;
  /** ISO instant — JWT lifetime is 60 min and there is no refresh endpoint. */
  expiresAt: string;
}

interface SessionState {
  session: Session | null;
  signIn: (auth: AuthResponse) => void;
  signOut: () => void;
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      session: null,
      signIn: (auth) =>
        set({
          session: {
            token: auth.token,
            username: auth.username,
            email: auth.email,
            role: auth.role.toLowerCase(),
            expiresAt: auth.expiresAt,
          },
        }),
      signOut: () => set({ session: null }),
    }),
    { name: 'windguard-session' },
  ),
);

export function isExpired(session: Session | null): boolean {
  if (!session) return true;
  return Date.parse(session.expiresAt) <= Date.now();
}

/** Conceptual hierarchy (mirrors backend ACL lists): admin > operator > viewer. */
const RANK: Record<RoleName, number> = { viewer: 0, operator: 1, admin: 2 };

export function hasRole(session: Session | null, min: RoleName): boolean {
  if (!session) return false;
  const rank = RANK[session.role as RoleName];
  return rank !== undefined && rank >= RANK[min];
}

/** Token getter for the API client (avoids importing React state into fetch code). */
export function getToken(): string | null {
  const { session } = useSession.getState();
  if (!session || isExpired(session)) return null;
  return session.token;
}

export function clearSession(): void {
  useSession.getState().signOut();
}
