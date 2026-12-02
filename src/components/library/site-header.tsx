import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useIsAdmin, useUser } from "@/hooks/use-session";

export function SiteHeader(): React.JSX.Element {
  const { user } = useUser();
  const isAdmin = useIsAdmin(user?.id);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function handleSignOut(): Promise<void> {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  return (
    <header className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-20">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center">
        <Link
          to="/"
          className="flex items-center gap-2 font-display text-xl font-semibold text-primary"
        >
          <BookOpen className="size-6 shrink-0" />
          <span className="truncate">Granth Library</span>
        </Link>
        <nav className="flex flex-wrap items-center gap-1 text-sm sm:gap-3">
          <Link
            to="/"
            className="rounded-md px-2 py-1 hover:bg-accent"
            activeProps={{ className: "font-semibold text-primary" }}
            activeOptions={{ exact: true }}
          >
            Catalog
          </Link>
          {user === null ? (
            <Button asChild size="sm">
              <Link to="/auth">Sign in</Link>
            </Button>
          ) : (
            <>
              <Link
                to="/my-books"
                className="rounded-md px-2 py-1 hover:bg-accent"
                activeProps={{ className: "font-semibold text-primary" }}
              >
                My Books
              </Link>
              {isAdmin.data === true ? (
                <Link
                  to="/admin"
                  className="rounded-md px-2 py-1 hover:bg-accent"
                  activeProps={{ className: "font-semibold text-primary" }}
                >
                  Admin
                </Link>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void handleSignOut()}
                aria-label="Sign out"
              >
                <LogOut className="size-4" />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
