"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "./supabase";
import { describeSessionError, getSessionWithRetry } from "./session-check";
import type { User } from "@supabase/supabase-js";

/**
 * Auth hook wrapping Supabase session management.
 *
 * - On mount, checks for an existing session
 * - Subscribes to auth state changes (login/logout)
 * - Provides signIn/signOut helpers
 * - Exposes authError + retryAuth for connection failures
 */
export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const failedChecks = useRef(0);

  const checkSession = useCallback(async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const result = await getSessionWithRetry(() => supabase.auth.getSession());
      failedChecks.current = 0;
      setUser(result.data.session?.user ?? null);
    } catch (err) {
      failedChecks.current += 1;
      setAuthError(describeSessionError(err, failedChecks.current));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSession();

    // Listen for auth changes (login, logout, token refresh)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      // A slow login renewal can still succeed after the check gave up
      if (session) {
        failedChecks.current = 0;
        setAuthError(null);
      }
    });

    return () => subscription.unsubscribe();
  }, [checkSession]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  };

  return { user, loading, authError, retryAuth: checkSession, signIn, signOut };
}
