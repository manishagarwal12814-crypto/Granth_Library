CREATE TYPE public.app_role AS ENUM ('admin', 'member');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE TABLE public.books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  author text NOT NULL,
  isbn text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'General',
  description text NOT NULL DEFAULT '',
  total_copies integer NOT NULL DEFAULT 1 CHECK (total_copies >= 0),
  available_copies integer NOT NULL DEFAULT 1 CHECK (available_copies >= 0),
  published_year integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (available_copies <= total_copies)
);
CREATE INDEX books_category_idx ON public.books (category);
GRANT SELECT ON public.books TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.books TO authenticated;
GRANT ALL ON public.books TO service_role;
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can browse books" ON public.books FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins insert books" ON public.books FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins update books" ON public.books FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete books" ON public.books FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  borrowed_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  returned_at timestamptz,
  fine integer NOT NULL DEFAULT 0
);
CREATE INDEX loans_user_idx ON public.loans (user_id);
CREATE INDEX loans_book_idx ON public.loans (book_id);
GRANT SELECT ON public.loans TO authenticated;
GRANT ALL ON public.loans TO service_role;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members see own loans, admins all" ON public.loans FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- Signup: create profile; first user becomes admin, everyone gets member
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''), COALESCE(NEW.email, ''));
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin');
  END IF;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'member');
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.borrow_book(_book_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _active int; _loan uuid; _avail int;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Please sign in to borrow books'; END IF;
  SELECT count(*) INTO _active FROM public.loans WHERE user_id = _uid AND returned_at IS NULL;
  IF _active >= 3 THEN RAISE EXCEPTION 'You can borrow at most 3 books at a time'; END IF;
  IF EXISTS (SELECT 1 FROM public.loans WHERE user_id = _uid AND book_id = _book_id AND returned_at IS NULL) THEN
    RAISE EXCEPTION 'You already have this book';
  END IF;
  SELECT available_copies INTO _avail FROM public.books WHERE id = _book_id FOR UPDATE;
  IF _avail IS NULL THEN RAISE EXCEPTION 'Book not found'; END IF;
  IF _avail < 1 THEN RAISE EXCEPTION 'No copies available right now'; END IF;
  UPDATE public.books SET available_copies = available_copies - 1 WHERE id = _book_id;
  INSERT INTO public.loans (book_id, user_id) VALUES (_book_id, _uid) RETURNING id INTO _loan;
  RETURN _loan;
END $$;

CREATE OR REPLACE FUNCTION public.return_book(_loan_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _l public.loans; _fine int;
BEGIN
  SELECT * INTO _l FROM public.loans WHERE id = _loan_id FOR UPDATE;
  IF _l.id IS NULL THEN RAISE EXCEPTION 'Loan not found'; END IF;
  IF _l.user_id <> _uid AND NOT public.has_role(_uid, 'admin') THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF _l.returned_at IS NOT NULL THEN RAISE EXCEPTION 'Already returned'; END IF;
  _fine := GREATEST(0, CEIL(EXTRACT(EPOCH FROM (now() - _l.due_at)) / 86400.0))::int * 5;
  UPDATE public.loans SET returned_at = now(), fine = _fine WHERE id = _loan_id;
  UPDATE public.books SET available_copies = LEAST(total_copies, available_copies + 1) WHERE id = _l.book_id;
  RETURN _fine;
END $$;

REVOKE EXECUTE ON FUNCTION public.borrow_book(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.return_book(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.borrow_book(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.return_book(uuid) TO authenticated;

INSERT INTO public.books (title, author, isbn, category, description, total_copies, available_copies, published_year) VALUES
('Introduction to Algorithms', 'Thomas H. Cormen', '9780262046305', 'Computer Science', 'Comprehensive guide to algorithms and data structures.', 5, 5, 2022),
('Clean Code', 'Robert C. Martin', '9780132350884', 'Software Engineering', 'A handbook of agile software craftsmanship.', 3, 3, 2008),
('Operating System Concepts', 'Abraham Silberschatz', '9781119800361', 'Computer Science', 'The classic dinosaur book on operating systems.', 4, 4, 2021),
('Database System Concepts', 'Henry F. Korth', '9780078022159', 'Computer Science', 'Foundations of relational databases and SQL.', 4, 4, 2019),
('Computer Networks', 'Andrew S. Tanenbaum', '9780132126953', 'Networking', 'Layered approach to computer networking.', 3, 3, 2010),
('Artificial Intelligence: A Modern Approach', 'Stuart Russell', '9780134610993', 'Artificial Intelligence', 'The leading textbook in AI.', 2, 2, 2020),
('The Pragmatic Programmer', 'David Thomas', '9780135957059', 'Software Engineering', 'Your journey to mastery, 20th anniversary edition.', 2, 2, 2019),
('Introduction to the Theory of Computation', 'Michael Sipser', '9781133187790', 'Computer Science', 'Automata, computability and complexity.', 3, 3, 2012),
('Wings of Fire', 'A. P. J. Abdul Kalam', '9788173711466', 'Biography', 'Autobiography of Dr. A. P. J. Abdul Kalam.', 6, 6, 1999),
('Engineering Mathematics', 'B. S. Grewal', '9788174091956', 'Mathematics', 'Higher engineering mathematics for B.Tech students.', 5, 5, 2017),
('Let Us C', 'Yashavant Kanetkar', '9789355510426', 'Programming', 'Beginner friendly C programming.', 4, 4, 2022),
('Head First Java', 'Kathy Sierra', '9781491910771', 'Programming', 'A brain-friendly guide to Java.', 3, 3, 2022);