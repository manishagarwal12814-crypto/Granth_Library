import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useIsAdmin } from "@/hooks/use-session";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin — Granth Library" },
      { name: "description", content: "Librarian dashboard: manage books and loans." },
      { property: "og:title", content: "Admin — Granth Library" },
      { property: "og:description", content: "Librarian dashboard: manage books and loans." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Admin,
});

const EMPTY = {
  title: "",
  author: "",
  isbn: "",
  category: "",
  description: "",
  copies: "1",
  year: "",
};

function Admin(): React.JSX.Element {
  const { userId } = Route.useRouteContext();
  const isAdmin = useIsAdmin(userId);
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY);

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
  const loans = useQuery({
    queryKey: ["loans", "all"],
    enabled: isAdmin.data === true,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("loans")
        .select("*, books(title), profiles(full_name, email)")
        .order("borrowed_at", { ascending: false });
      if (error !== null) {
        throw error;
      }
      return data;
    },
  });

  const addBook = useMutation({
    mutationFn: async () => {
      const copies = Math.max(1, Math.trunc(Number(form.copies)) || 1);
      const year = Math.trunc(Number(form.year));
      const { error } = await supabase.from("books").insert({
        title: form.title.trim(),
        author: form.author.trim(),
        isbn: form.isbn.trim(),
        category: form.category.trim() === "" ? "General" : form.category.trim(),
        description: form.description.trim(),
        total_copies: copies,
        available_copies: copies,
        published_year: Number.isNaN(year) || year === 0 ? null : year,
      });
      if (error !== null) {
        throw new Error(error.message);
      }
    },
    onSuccess: () => {
      toast.success("Book added to the catalog");
      setForm(EMPTY);
      void queryClient.invalidateQueries({ queryKey: ["books"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeBook = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("books").delete().eq("id", id);
      if (error !== null) {
        throw new Error(error.message);
      }
    },
    onSuccess: () => {
      toast.success("Book removed");
      void queryClient.invalidateQueries({ queryKey: ["books"] });
      void queryClient.invalidateQueries({ queryKey: ["loans"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isAdmin.isPending) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-12 text-muted-foreground">Checking access…</main>
    );
  }
  if (isAdmin.data !== true) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-semibold">Librarians only</h1>
        <p className="mt-2 text-muted-foreground">This page is for library staff.</p>
        <Button asChild className="mt-6">
          <Link to="/">Back to catalog</Link>
        </Button>
      </main>
    );
  }

  const allLoans = loans.data ?? [];
  const active = allLoans.filter((l) => l.returned_at === null);
  const overdue = active.filter((l) => new Date(l.due_at) < new Date());
  const fines = allLoans.reduce((s, l) => s + l.fine, 0);
  const set =
    (k: keyof typeof EMPTY) =>
    (e: React.ChangeEvent<HTMLInputElement>): void => {
      setForm({ ...form, [k]: e.target.value });
    };

  return (
    <main className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-display text-3xl font-semibold text-primary">Librarian Dashboard</h1>
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Titles", books.data?.length ?? 0],
          ["Books issued", active.length],
          ["Overdue", overdue.length],
          ["Fines assessed", `₹${fines}`],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-lg border border-border bg-card p-4">
            <p className="font-display text-2xl font-semibold text-primary">{value}</p>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      <section className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <form
          className="grid gap-3 rounded-lg border border-border bg-card p-5 self-start"
          onSubmit={(e) => {
            e.preventDefault();
            addBook.mutate();
          }}
        >
          <h2 className="text-lg font-semibold">Add a book</h2>
          <div className="grid gap-1">
            <Label htmlFor="title">Title</Label>
            <Input id="title" required value={form.title} onChange={set("title")} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="author">Author</Label>
            <Input id="author" required value={form.author} onChange={set("author")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1">
              <Label htmlFor="isbn">ISBN</Label>
              <Input id="isbn" value={form.isbn} onChange={set("isbn")} />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="category">Category</Label>
              <Input id="category" value={form.category} onChange={set("category")} />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="copies">Copies</Label>
              <Input
                id="copies"
                type="number"
                min={1}
                value={form.copies}
                onChange={set("copies")}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="year">Year</Label>
              <Input id="year" type="number" value={form.year} onChange={set("year")} />
            </div>
          </div>
          <div className="grid gap-1">
            <Label htmlFor="description">Description</Label>
            <Input id="description" value={form.description} onChange={set("description")} />
          </div>
          <Button type="submit" disabled={addBook.isPending}>
            Add book
          </Button>
        </form>

        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Available</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {(books.data ?? []).map((b) => (
                <TableRow key={b.id}>
                  <TableCell>
                    <p className="font-medium">{b.title}</p>
                    <p className="text-xs text-muted-foreground">{b.author}</p>
                  </TableCell>
                  <TableCell>{b.category}</TableCell>
                  <TableCell>
                    {b.available_copies}/{b.total_copies}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${b.title}`}
                      onClick={() => {
                        removeBook.mutate(b.id);
                      }}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <h2 className="mt-12 text-lg font-semibold">All loans</h2>
      <div className="mt-4 overflow-x-auto rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Book</TableHead>
              <TableHead>Member</TableHead>
              <TableHead>Issued</TableHead>
              <TableHead>Due</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {allLoans.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  No loans yet.
                </TableCell>
              </TableRow>
            ) : null}
            {allLoans.map((l) => (
              <TableRow key={l.id}>
                <TableCell>{l.books?.title ?? "—"}</TableCell>
                <TableCell>
                  {l.profiles?.full_name !== undefined && l.profiles.full_name !== ""
                    ? l.profiles.full_name
                    : (l.profiles?.email ?? "—")}
                </TableCell>
                <TableCell>{format(new Date(l.borrowed_at), "d MMM")}</TableCell>
                <TableCell>{format(new Date(l.due_at), "d MMM")}</TableCell>
                <TableCell>
                  {l.returned_at === null
                    ? new Date(l.due_at) < new Date()
                      ? "Overdue"
                      : "Issued"
                    : `Returned${l.fine > 0 ? ` · ₹${l.fine}` : ""}`}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </main>
  );
}
