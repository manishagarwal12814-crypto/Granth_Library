import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { computeFine, daysLeft, MAX_ACTIVE_LOANS } from "@/lib/library-rules";

export const Route = createFileRoute("/_authenticated/my-books")({
  head: () => ({
    meta: [
      { title: "My Books — Granth Library" },
      { name: "description", content: "Your borrowed books, due dates and fines." },
      { property: "og:title", content: "My Books — Granth Library" },
      { property: "og:description", content: "Your borrowed books, due dates and fines." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MyBooks,
});

function MyBooks(): React.JSX.Element {
  const { userId } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const loans = useQuery({
    queryKey: ["loans", "mine", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("loans")
        .select("*, books(title, author)")
        .eq("user_id", userId)
        .order("borrowed_at", { ascending: false });
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });

  const giveBack = useMutation({
    mutationFn: async (loanId: string) => {
      const { data, error } = await supabase.rpc("return_book", { _loan_id: loanId });
      if (error !== null) {
        throw new Error(error.message);
      }
      return data;
    },
    onSuccess: (fine) => {
      toast.success(fine > 0 ? `Returned. Late fine: ₹${fine}` : "Returned on time. Thank you!");
      void queryClient.invalidateQueries({ queryKey: ["loans"] });
      void queryClient.invalidateQueries({ queryKey: ["books"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const all = loans.data ?? [];
  const active = all.filter((l) => l.returned_at === null);
  const history = all.filter((l) => l.returned_at !== null);
  const now = new Date();
  const totalFines = history.reduce((s, l) => s + l.fine, 0);

  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="font-display text-3xl font-semibold text-primary">My Books</h1>
      <p className="mt-1 text-muted-foreground">
        {active.length} of {MAX_ACTIVE_LOANS} borrowing slots used · Fines assessed: ₹{totalFines}
      </p>

      <h2 className="mt-10 text-lg font-semibold">Currently borrowed</h2>
      {loans.isPending ? <p className="mt-3 text-muted-foreground">Loading…</p> : null}
      {loans.isSuccess && active.length === 0 ? (
        <p className="mt-3 text-muted-foreground">
          You have no books right now. Pick one from the catalog.
        </p>
      ) : null}
      <ul className="mt-4 grid gap-3">
        {active.map((l) => {
          const due = new Date(l.due_at);
          const left = daysLeft(due, now);
          const fine = computeFine(due, now);
          return (
            <li
              key={l.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-lg border border-border bg-card p-4"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold">{l.books?.title ?? "Book"}</p>
                <p className="text-sm text-muted-foreground">
                  Due {format(due, "d MMM yyyy")} ·{" "}
                  {left >= 0 ? (
                    `${left} day(s) left`
                  ) : (
                    <span className="text-destructive">Overdue, fine ₹{fine}</span>
                  )}
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  giveBack.mutate(l.id);
                }}
                disabled={giveBack.isPending}
              >
                Return
              </Button>
            </li>
          );
        })}
      </ul>

      <h2 className="mt-10 text-lg font-semibold">History</h2>
      {loans.isSuccess && history.length === 0 ? (
        <p className="mt-3 text-muted-foreground">No returned books yet.</p>
      ) : null}
      <ul className="mt-4 grid gap-2">
        {history.map((l) => (
          <li
            key={l.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-border py-2 text-sm"
          >
            <span className="truncate">{l.books?.title ?? "Book"}</span>
            <Badge variant={l.fine > 0 ? "destructive" : "secondary"}>
              {l.fine > 0 ? `Fine ₹${l.fine}` : "On time"}
            </Badge>
          </li>
        ))}
      </ul>
    </main>
  );
}
