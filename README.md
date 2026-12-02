# Granth — Library Management System

A full-stack web application for managing a college library: browse and search the catalog, borrow and return books, track due dates and late fines, and run the library from a librarian (admin) dashboard.

Major Project — Department of Computer Science & Engineering, Uttaranchal Institute of Technology, Uttaranchal University, Dehradun.

## Features

- Public catalog with live search (title, author, ISBN) and category filters
- Sign up / sign in with email + password or Google
- Borrow books (max 3 at a time, 14-day loan period)
- Return books with automatic late fine (₹5 per late day)
- "My Books" page: active loans, days left, history and fines
- Librarian dashboard: add/remove books, all loans, overdue count, fines assessed (no payment collection)
- Role-based access (admin / member) enforced by database Row-Level Security

## Tech stack

| Layer         | Technology                                                                |
| ------------- | ------------------------------------------------------------------------- |
| Frontend      | React 19, TypeScript, TanStack Router / Start, Tailwind CSS v4, shadcn/ui |
| Data fetching | TanStack Query                                                            |
| Backend       | PostgreSQL (Supabase / Lovable Cloud), PL/pgSQL stored functions          |
| Auth          | Supabase Auth (email/password, Google OAuth)                              |
| Testing       | Vitest                                                                    |

## Project structure

```
src/
  routes/            pages (index = catalog, auth, _authenticated/my-books, _authenticated/admin)
  components/library header and book cover components
  hooks/use-session  signed-in user and admin check
  lib/library-rules  business rules (loan limit, loan days, fine calculation)
  integrations/      generated database and auth clients
drizzle/migrations/  SQL schema: tables, RLS policies, borrow_book / return_book functions, seed data
src/test/            unit tests
```

## Run locally

```bash
bun install          # or npm install
cp .env.example .env # set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
bun run dev          # http://localhost:8080
bun run test         # unit tests
```

To reproduce the backend independently, apply both `drizzle/migrations/0000_library_schema.sql` and `0001_safe_library_mutations.sql` in numerical order to a PostgreSQL-backed authentication project compatible with the generated client. The first account that signs up becomes the librarian (admin). Complete email confirmation before signing in. Google sign-in on an independently hosted copy requires provider and redirect configuration; the managed helper is specific to Lovable-hosted origins.

## Team

M Kareishma (41), Maddela Harshith Pranav Raju (42), Magi Rohith (43), Mahi Sah (44), Maipala Satya Prasanthi (45), Manan Amla (46), Manglam Rathour (47), Manish Agarwal (48)

Faculty Coordinator: Mr. Rohit Rana, Assistant Professor, UIT
