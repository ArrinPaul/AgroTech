import { useEffect, useRef } from 'react';
import { useUser } from '@clerk/clerk-react';
import { useConvexAuth, useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';

/**
 * Creates the Convex user record (and a personal organization) on first sign-in.
 * Runs only once Convex has accepted the Clerk JWT, so the backend can trust
 * the identity. No webhook is required, although one is supported (convex/http.ts).
 */
export function UserSync() {
  const { user } = useUser();
  const { isAuthenticated } = useConvexAuth();
  const createOrGetUser = useMutation(api.auth.createOrGetUser);
  const syncedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !user || syncedFor.current === user.id) return;
    syncedFor.current = user.id;

    const email = user.primaryEmailAddress?.emailAddress ?? '';
    const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || email;

    createOrGetUser({ email, name }).catch((err) => {
      console.error('Failed to sync user to Convex:', err);
      syncedFor.current = null; // allow retry on next render
    });
  }, [isAuthenticated, user, createOrGetUser]);

  return null;
}
