"use client";

import { createContext, useContext } from "react";
import type { Session } from "next-auth";

type CreditSummary = {
  freeRemaining: number;
  paidRemaining: number;
  plusActive: boolean;
  refreshAt: number;
};
type AuthContextValue = { user: Session["user"] | null; configured: boolean; credits: CreditSummary | null };
const AuthContext = createContext<AuthContextValue>({ user: null, configured: false, credits: null });

/** Only public session fields cross this boundary; OAuth secrets stay on the server. */
export function AuthProvider({ children, user, configured, credits }: AuthContextValue & { children: React.ReactNode }) {
  return <AuthContext.Provider value={{ user, configured, credits }}>{children}</AuthContext.Provider>;
}

export function useAuth() { return useContext(AuthContext); }
