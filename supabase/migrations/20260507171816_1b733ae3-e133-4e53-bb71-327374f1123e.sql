
-- =========================
-- PROFILES (no email column to avoid PII leak; email lives in auth.users)
-- =========================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- =========================
-- BOARDS
-- =========================
CREATE TABLE public.boards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.boards ENABLE ROW LEVEL SECURITY;

-- =========================
-- BOARD MEMBERS (with role)
-- =========================
CREATE TYPE public.board_role AS ENUM ('admin', 'member');

CREATE TABLE public.board_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id UUID NOT NULL REFERENCES public.boards(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.board_role NOT NULL DEFAULT 'member',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(board_id, user_id)
);
ALTER TABLE public.board_members ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_board_members_user ON public.board_members(user_id);
CREATE INDEX idx_board_members_board ON public.board_members(board_id);

-- =========================
-- LISTS
-- =========================
CREATE TABLE public.lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id UUID NOT NULL REFERENCES public.boards(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  position INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.lists ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_lists_board ON public.lists(board_id);

-- =========================
-- TASKS
-- =========================
CREATE TABLE public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id UUID NOT NULL REFERENCES public.lists(id) ON DELETE CASCADE,
  board_id UUID NOT NULL REFERENCES public.boards(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  assignee_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  due_date TIMESTAMPTZ,
  position INT NOT NULL DEFAULT 0,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_tasks_list ON public.tasks(list_id);
CREATE INDEX idx_tasks_board ON public.tasks(board_id);

-- =========================
-- SECURITY DEFINER helpers (avoid RLS recursion)
-- =========================
CREATE OR REPLACE FUNCTION public.is_board_member(_board_id UUID, _user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.board_members
    WHERE board_id = _board_id AND user_id = _user_id
  ) OR EXISTS (
    SELECT 1 FROM public.boards WHERE id = _board_id AND owner_id = _user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_board_admin(_board_id UUID, _user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.boards WHERE id = _board_id AND owner_id = _user_id
  ) OR EXISTS (
    SELECT 1 FROM public.board_members
    WHERE board_id = _board_id AND user_id = _user_id AND role = 'admin'
  );
$$;

-- Returns user_ids that share at least one board with the requesting user
CREATE OR REPLACE FUNCTION public.shares_board_with(_other_user UUID, _user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _other_user = _user_id
  OR EXISTS (
    SELECT 1
    FROM public.board_members bm1
    JOIN public.board_members bm2 ON bm1.board_id = bm2.board_id
    WHERE bm1.user_id = _user_id AND bm2.user_id = _other_user
  )
  OR EXISTS (
    SELECT 1 FROM public.boards b
    JOIN public.board_members bm ON bm.board_id = b.id
    WHERE (b.owner_id = _user_id AND bm.user_id = _other_user)
       OR (b.owner_id = _other_user AND bm.user_id = _user_id)
  );
$$;

-- =========================
-- PROFILES policies (only see profiles of people who share a board)
-- =========================
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid());

CREATE POLICY "Users can view profiles sharing boards"
  ON public.profiles FOR SELECT TO authenticated
  USING (public.shares_board_with(id, auth.uid()));

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid());

CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

-- =========================
-- BOARDS policies
-- =========================
CREATE POLICY "Members can view boards"
  ON public.boards FOR SELECT TO authenticated
  USING (public.is_board_member(id, auth.uid()));

CREATE POLICY "Authenticated users can create boards"
  ON public.boards FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Admins can update boards"
  ON public.boards FOR UPDATE TO authenticated
  USING (public.is_board_admin(id, auth.uid()));

CREATE POLICY "Owner can delete board"
  ON public.boards FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

-- =========================
-- BOARD_MEMBERS policies (only admins can add members; no self-insert)
-- =========================
CREATE POLICY "Members can view board members"
  ON public.board_members FOR SELECT TO authenticated
  USING (public.is_board_member(board_id, auth.uid()));

CREATE POLICY "Only admins can add members"
  ON public.board_members FOR INSERT TO authenticated
  WITH CHECK (public.is_board_admin(board_id, auth.uid()));

CREATE POLICY "Only admins can update members"
  ON public.board_members FOR UPDATE TO authenticated
  USING (public.is_board_admin(board_id, auth.uid()));

CREATE POLICY "Admins or self can remove member"
  ON public.board_members FOR DELETE TO authenticated
  USING (public.is_board_admin(board_id, auth.uid()) OR user_id = auth.uid());

-- =========================
-- LISTS policies
-- =========================
CREATE POLICY "Members can view lists"
  ON public.lists FOR SELECT TO authenticated
  USING (public.is_board_member(board_id, auth.uid()));

CREATE POLICY "Members can create lists"
  ON public.lists FOR INSERT TO authenticated
  WITH CHECK (public.is_board_member(board_id, auth.uid()));

CREATE POLICY "Members can update lists"
  ON public.lists FOR UPDATE TO authenticated
  USING (public.is_board_member(board_id, auth.uid()));

CREATE POLICY "Members can delete lists"
  ON public.lists FOR DELETE TO authenticated
  USING (public.is_board_member(board_id, auth.uid()));

-- =========================
-- TASKS policies
-- =========================
CREATE POLICY "Members can view tasks"
  ON public.tasks FOR SELECT TO authenticated
  USING (public.is_board_member(board_id, auth.uid()));

CREATE POLICY "Members can create tasks"
  ON public.tasks FOR INSERT TO authenticated
  WITH CHECK (public.is_board_member(board_id, auth.uid()) AND created_by = auth.uid());

CREATE POLICY "Members can update tasks"
  ON public.tasks FOR UPDATE TO authenticated
  USING (public.is_board_member(board_id, auth.uid()));

CREATE POLICY "Members can delete tasks"
  ON public.tasks FOR DELETE TO authenticated
  USING (public.is_board_member(board_id, auth.uid()));

-- =========================
-- TRIGGERS: auto-create profile, default lists, owner as admin, updated_at
-- =========================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1))
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.handle_new_board()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Add owner as admin member
  INSERT INTO public.board_members (board_id, user_id, role)
  VALUES (NEW.id, NEW.owner_id, 'admin');

  -- Create default lists
  INSERT INTO public.lists (board_id, title, position) VALUES
    (NEW.id, 'Todo', 0),
    (NEW.id, 'In Progress', 1),
    (NEW.id, 'Done', 2);

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_board_created
  AFTER INSERT ON public.boards
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_board();

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_boards_updated BEFORE UPDATE ON public.boards FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_tasks_updated BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =========================
-- REALTIME
-- =========================
ALTER TABLE public.boards REPLICA IDENTITY FULL;
ALTER TABLE public.lists REPLICA IDENTITY FULL;
ALTER TABLE public.tasks REPLICA IDENTITY FULL;
ALTER TABLE public.board_members REPLICA IDENTITY FULL;

ALTER PUBLICATION supabase_realtime ADD TABLE public.boards;
ALTER PUBLICATION supabase_realtime ADD TABLE public.lists;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks;
ALTER PUBLICATION supabase_realtime ADD TABLE public.board_members;

-- RPC: invite user by email (admin only) – uses SECURITY DEFINER to look up auth.users
CREATE OR REPLACE FUNCTION public.invite_member_by_email(_board_id UUID, _email TEXT)
RETURNS public.board_members
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _user_id UUID;
  _result public.board_members;
BEGIN
  IF NOT public.is_board_admin(_board_id, auth.uid()) THEN
    RAISE EXCEPTION 'Only board admins can invite members';
  END IF;

  SELECT id INTO _user_id FROM auth.users WHERE email = lower(_email) LIMIT 1;
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'No user found with that email';
  END IF;

  INSERT INTO public.board_members (board_id, user_id, role)
  VALUES (_board_id, _user_id, 'member')
  ON CONFLICT (board_id, user_id) DO UPDATE SET role = board_members.role
  RETURNING * INTO _result;

  RETURN _result;
END;
$$;
