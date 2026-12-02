import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BookSpine } from "@/components/library/book-spine";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUser } from "@/hooks/use-session";
import { supabase } from "@/integrations/supabase/client";
import { LOAN_DAYS, MAX_ACTIVE_LOANS } from "@/lib/library-rules";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Catalog — Granth Library Management System" },
      {
        name: "description",
        content: "Browse, search and borrow books from the Granth digital library.",
      },
      { property: "og:title", content: "Granth Library — Catalog" },
      { property: "og:description", content: "Browse, search and borrow books online." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Catalog,
});

function Catalog(): React.JSX.Element {
  const { user } = useUser();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");

  const books = useQuery({
    queryKey: ["books"],
    queryFn: async () => {
      const { data, error } = await supabase.from("books").select("*").order("title");
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });

  const borrow = useMutation({
    mutationFn: async (bookId: string) => {
      const { error } = await supabase.rpc("borrow_book", { _book_id: bookId });
      if (error !== null) {
        throw new Error(error.message);
      }
    },
    onSuccess: () => {
      toast.success(`Book issued! Return it within ${LOAN_DAYS} days.`);
      void queryClient.invalidateQueries({ queryKey: ["books"] });
      void queryClient.invalidateQueries({ queryKey: ["loans"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const list = books.data ?? [];
  const categories = ["All", ...Array.from(new Set(list.map((b) => b.category))).toSorted()];
  const q = search.trim().toLowerCase();
  const filtered = list.filter(
    (b) =>
      (category === "All" || b.category === category) &&
      (q === "" ||
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.includes(q)),
  );
  const totalCopies = list.reduce((s, b) => s + b.total_copies, 0);
  const available = list.reduce((s, b) => s + b.available_copies, 0);

  return (
    <main className="mx-auto max-w-6xl px-4 pb-16">
      <section className="grid gap-8 py-12 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:items-end">
        <div>
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-secondary-foreground">
            Uttaranchal Institute of Technology
          </p>
          <h1 className="mt-3 font-display text-4xl font-semibold leading-tight text-primary sm:text-5xl">
            Every book in the library, one search away.
          </h1>
          <p className="mt-4 max-w-xl text-muted-foreground">
            Find a title, check live availability and issue it in one click. Up to{" "}
            {MAX_ACTIVE_LOANS} books at a time, {LOAN_DAYS} days each.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[
            ["Titles", list.length],
            ["Copies", totalCopies],
            ["On shelf", available],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-lg border border-border bg-card p-4">
              <p className="font-display text-3xl font-semibold text-primary">{value}</p>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search books"
            placeholder="Search by title, author or ISBN"
            className="pl-9"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <Button
              key={c}
              size="sm"
              variant={c === category ? "default" : "outline"}
              onClick={() => {
                setCategory(c);
              }}
            >
              {c}
            </Button>
          ))}
        </div>
      </div>

      {books.isPending ? <p className="mt-10 text-muted-foreground">Loading books…</p> : null}
      {books.isError ? (
        <p className="mt-10 text-destructive">Could not load books. Please refresh.</p>
      ) : null}
      {books.isSuccess && filtered.length === 0 ? (
        <p className="mt-10 text-muted-foreground">No books match your search.</p>
      ) : null}

      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {filtered.map((b) => (
          <article key={b.id} className="flex flex-col gap-3" data-testid="book-card">
            <BookSpine title={b.title} author={b.author} />
            <Badge variant="secondary" className="w-fit">
              {b.category}
            </Badge>
            <div className="min-w-0">
              <h2 className="font-semibold leading-snug">{b.title}</h2>
              <p className="text-sm text-muted-foreground">{b.author}</p>
            </div>
            <p className="text-sm text-muted-foreground line-clamp-2">{b.description}</p>
            <div className="mt-auto flex items-center justify-between gap-2">
              <span
                className={
                  b.available_copies === 0 ? "text-sm text-destructive" : "text-sm text-primary"
                }
              >
                {b.available_copies} of {b.total_copies} available
              </span>
              {user === null ? (
                <Button size="sm" variant="outline" asChild>
                  <Link to="/auth">Sign in to borrow</Link>
                </Button>
              ) : (
                <Button
                  size="sm"
                  disabled={b.available_copies < 1 || borrow.isPending}
                  onClick={() => {
                    borrow.mutate(b.id);
                  }}
                >
                  Borrow
                </Button>
              )}
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
