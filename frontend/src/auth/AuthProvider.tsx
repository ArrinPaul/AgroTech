import { useCallback, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { ConvexProviderWithAuth, type ConvexReactClient } from "convex/react";
import { AuthContext, useAuth } from "./authContext";
import * as authClient from "./authClient";

function useSignedIn(): boolean {
  return useSyncExternalStore(authClient.subscribeSession, authClient.hasSession, () => false);
}

/** Adapter in the shape ConvexProviderWithAuth expects. */
function useConvexAuth() {
  const { isSignedIn } = useAuth();
  const fetchAccessToken = useCallback(
    async ({ forceRefreshToken }: { forceRefreshToken: boolean }) => authClient.fetchAccessToken(forceRefreshToken),
    []
  );
  return useMemo(
    () => ({ isLoading: false, isAuthenticated: isSignedIn, fetchAccessToken }),
    [isSignedIn, fetchAccessToken]
  );
}

export function AuthProvider({ client, children }: { client: ConvexReactClient; children: ReactNode }) {
  const isSignedIn = useSignedIn();
  const value = useMemo(
    () => ({
      isLoaded: true,
      isSignedIn,
      signIn: authClient.signIn,
      signOut: authClient.signOut,
    }),
    [isSignedIn]
  );
  return (
    <AuthContext.Provider value={value}>
      <ConvexProviderWithAuth client={client} useAuth={useConvexAuth}>
        {children}
      </ConvexProviderWithAuth>
    </AuthContext.Provider>
  );
}
