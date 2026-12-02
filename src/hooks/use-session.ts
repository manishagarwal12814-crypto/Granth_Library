import { useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

export interface SessionState {
  user: User | null;
  ready: boolean;
}

/**
 * Current signed-in user, read in the browser after hydration.
 * @returns the user and whether the check finished
 */
export function useUser(): SessionState {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      setReady(true);
      return data.user;
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return (): void => {
      data.subscription.unsubscribe();
    };
  }, []);
  const state: SessionState = { user, ready };
  return state;
}

export function useIsAdmin(userId: string | undefined): UseQueryResult<boolean> {
  return useQuery({
    queryKey: ["is-admin", userId],
    enabled: userId !== undefined,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId ?? "")
        .eq("role", "admin");
      if (error !== null) {
        throw error;
      }
      return data.length > 0;
    },
  });
}
