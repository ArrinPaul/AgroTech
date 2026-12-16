// Stand-in for "convex/react" in demo mode: queries return fixtures, mutations do nothing.
import type { ReactNode } from "react";
import { getFunctionName } from "convex/server";
import { byFunction } from "./fixtures";

export function useQuery(ref: unknown, args?: unknown): unknown {
  if (args === "skip") return undefined;
  const name = getFunctionName(ref as never);
  if (name in byFunction) return byFunction[name];
  return [];
}
export function useMutation() { return async () => null; }
export function useAction() { return async () => null; }
export function useConvexAuth() { return { isLoading: false, isAuthenticated: true }; }
export function ConvexProviderWithAuth({ children }: { children: ReactNode }) { return <>{children}</>; }
export class ConvexReactClient {}
