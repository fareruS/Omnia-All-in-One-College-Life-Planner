-- Migration: 20261228001234_schedule_archives.sql
-- Adds per-semester schedule archiving (snapshot + atomic archive/restore RPCs).

CREATE TABLE IF NOT EXISTS public.schedule_archives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  semester_name TEXT NOT NULL CHECK (char_length(trim(semester_name)) BETWEEN 1 AND 120),
  classes_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  class_count INTEGER NOT NULL DEFAULT 0 CHECK (class_count >= 0),
  archived_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_schedule_archives_user_archived_at
  ON public.schedule_archives(user_id, archived_at DESC);

ALTER TABLE public.schedule_archives ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON TABLE public.schedule_archives TO authenticated;

DROP POLICY IF EXISTS "Users can view own schedule archives" ON public.schedule_archives;
CREATE POLICY "Users can view own schedule archives"
  ON public.schedule_archives FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own schedule archives" ON public.schedule_archives;
CREATE POLICY "Users can insert own schedule archives"
  ON public.schedule_archives FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own schedule archives" ON public.schedule_archives;
CREATE POLICY "Users can delete own schedule archives"
  ON public.schedule_archives FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.archive_current_schedule(p_semester_name TEXT)
RETURNS public.schedule_archives
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_name TEXT := trim(coalesce(p_semester_name, ''));
  v_snapshot JSONB;
  v_count INTEGER;
  v_archive public.schedule_archives%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Sign in to archive your schedule.';
  END IF;

  IF char_length(v_name) < 1 OR char_length(v_name) > 120 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Semester name must be 1 to 120 characters.';
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'nama_kelas', c.nama_kelas,
        'kode', coalesce(c.kode, ''),
        'instructor', c.instructor,
        'ruangan', c.ruangan,
        'hari', c.hari,
        'jam_mulai', left(c.jam_mulai::text, 5),
        'jam_selesai', CASE WHEN c.jam_selesai IS NOT NULL THEN left(c.jam_selesai::text, 5) ELSE NULL END,
        'tipe', coalesce(c.tipe, 'lecture'),
        'warna', coalesce(c.warna, '#1b4332')
      )
      ORDER BY c.hari, c.jam_mulai
    ),
    '[]'::jsonb
  )
  INTO v_snapshot
  FROM public.classes AS c
  WHERE c.user_id = v_user_id;

  v_count := jsonb_array_length(v_snapshot);
  IF v_count = 0 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'No active classes to archive.';
  END IF;

  INSERT INTO public.schedule_archives (user_id, semester_name, classes_snapshot, class_count)
  VALUES (v_user_id, v_name, v_snapshot, v_count)
  RETURNING * INTO v_archive;

  DELETE FROM public.session_exceptions WHERE user_id = v_user_id;
  DELETE FROM public.classes WHERE user_id = v_user_id;

  RETURN v_archive;
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_schedule_archive(
  p_archive_id UUID,
  p_replace_current BOOLEAN DEFAULT false
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_snapshot JSONB;
  v_item JSONB;
  v_restored INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Sign in to restore a schedule archive.';
  END IF;

  SELECT classes_snapshot
  INTO v_snapshot
  FROM public.schedule_archives
  WHERE id = p_archive_id
    AND user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'Schedule archive not found.';
  END IF;

  IF coalesce(p_replace_current, false) THEN
    DELETE FROM public.session_exceptions WHERE user_id = v_user_id;
    DELETE FROM public.classes WHERE user_id = v_user_id;
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(coalesce(v_snapshot, '[]'::jsonb)) LOOP
    INSERT INTO public.classes (
      user_id,
      nama_kelas,
      kode,
      instructor,
      ruangan,
      hari,
      jam_mulai,
      jam_selesai,
      tipe,
      warna
    )
    VALUES (
      v_user_id,
      coalesce(v_item->>'nama_kelas', 'Class'),
      coalesce(v_item->>'kode', ''),
      nullif(v_item->>'instructor', ''),
      nullif(v_item->>'ruangan', ''),
      coalesce(v_item->>'hari', 'senin'),
      (v_item->>'jam_mulai')::time,
      CASE
        WHEN nullif(v_item->>'jam_selesai', '') IS NOT NULL THEN (v_item->>'jam_selesai')::time
        ELSE NULL
      END,
      coalesce(nullif(v_item->>'tipe', ''), 'lecture'),
      coalesce(nullif(v_item->>'warna', ''), '#1b4332')
    );
    v_restored := v_restored + 1;
  END LOOP;

  RETURN v_restored;
END;
$$;

REVOKE ALL ON FUNCTION public.archive_current_schedule(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.archive_current_schedule(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.restore_schedule_archive(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_schedule_archive(UUID, BOOLEAN) TO authenticated;
