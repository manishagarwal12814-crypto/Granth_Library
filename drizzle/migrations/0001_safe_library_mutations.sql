CREATE OR REPLACE FUNCTION public.borrow_book(_book_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _active int; _loan uuid; _avail int;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Please sign in to borrow books'; END IF;
  PERFORM id FROM public.profiles WHERE id = _uid FOR UPDATE;
  SELECT count(*) INTO _active FROM public.loans WHERE user_id = _uid AND returned_at IS NULL;
  IF _active >= 3 THEN RAISE EXCEPTION 'You can borrow at most 3 books at a time'; END IF;
  IF EXISTS (SELECT 1 FROM public.loans WHERE user_id = _uid AND book_id = _book_id AND returned_at IS NULL) THEN RAISE EXCEPTION 'You already have this book'; END IF;
  SELECT available_copies INTO _avail FROM public.books WHERE id = _book_id FOR UPDATE;
  IF _avail IS NULL THEN RAISE EXCEPTION 'Book not found'; END IF;
  IF _avail < 1 THEN RAISE EXCEPTION 'No copies available right now'; END IF;
  UPDATE public.books SET available_copies = available_copies - 1 WHERE id = _book_id;
  INSERT INTO public.loans (book_id, user_id) VALUES (_book_id, _uid) RETURNING id INTO _loan;
  RETURN _loan;
END $$;
CREATE FUNCTION public.guard_book_delete() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF EXISTS (SELECT 1 FROM public.loans WHERE book_id = OLD.id) THEN RAISE EXCEPTION 'This book has loan history and cannot be removed'; END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER preserve_loan_history BEFORE DELETE ON public.books FOR EACH ROW EXECUTE FUNCTION public.guard_book_delete();
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(740821);
 INSERT INTO public.profiles (id, full_name, email) VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''), COALESCE(NEW.email, ''));
 IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin'); END IF;
 INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'member');
 RETURN NEW;
END $$;