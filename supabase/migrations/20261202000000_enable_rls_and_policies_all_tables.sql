-- ============================================================================
-- Phulwari Admin & Website: RLS Policies for the 18 Blocked Tables + Storage
--
-- Found via pg_tables / pg_policies audit:
--   These 18 tables had RLS enabled (`rowsecurity = true`) with 0 policies,
--   blocking all queries from phulwari-admin (which uses the publishable/anon
--   key and authenticates operators in app code):
--     1. announcements
--     2. attendance
--     3. batch_schedules
--     4. batches
--     5. bookings
--     6. cash_bank_book
--     7. cash_bank_register
--     8. classes
--     9. cms_content
--    10. enquiries
--    11. expense_categories
--    12. financial_audit_logs
--    13. financial_ledger
--    14. gallery
--    15. holidays
--    16. income_categories
--    17. reviews
--    18. student_documents
-- ============================================================================

-- 1. Ensure schema, table, and sequence privileges for anon & authenticated
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 2. Enable RLS (safe if already enabled) and create full-access policies
--    for the 18 tables that currently have 0 policies

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "announcements_all" ON public.announcements;
CREATE POLICY "announcements_all" ON public.announcements FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "attendance_all" ON public.attendance;
CREATE POLICY "attendance_all" ON public.attendance FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.batch_schedules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "batch_schedules_all" ON public.batch_schedules;
CREATE POLICY "batch_schedules_all" ON public.batch_schedules FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.batches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "batches_all" ON public.batches;
CREATE POLICY "batches_all" ON public.batches FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "bookings_all" ON public.bookings;
CREATE POLICY "bookings_all" ON public.bookings FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.cash_bank_book ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cash_bank_book_all" ON public.cash_bank_book;
CREATE POLICY "cash_bank_book_all" ON public.cash_bank_book FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.cash_bank_register ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cash_bank_register_all" ON public.cash_bank_register;
CREATE POLICY "cash_bank_register_all" ON public.cash_bank_register FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "classes_all" ON public.classes;
CREATE POLICY "classes_all" ON public.classes FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.cms_content ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cms_content_all" ON public.cms_content;
CREATE POLICY "cms_content_all" ON public.cms_content FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.enquiries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "enquiries_all" ON public.enquiries;
CREATE POLICY "enquiries_all" ON public.enquiries FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "expense_categories_all" ON public.expense_categories;
CREATE POLICY "expense_categories_all" ON public.expense_categories FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.financial_audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "financial_audit_logs_all" ON public.financial_audit_logs;
CREATE POLICY "financial_audit_logs_all" ON public.financial_audit_logs FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.financial_ledger ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "financial_ledger_all" ON public.financial_ledger;
CREATE POLICY "financial_ledger_all" ON public.financial_ledger FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.gallery ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "gallery_all" ON public.gallery;
CREATE POLICY "gallery_all" ON public.gallery FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "holidays_all" ON public.holidays;
CREATE POLICY "holidays_all" ON public.holidays FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.income_categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "income_categories_all" ON public.income_categories;
CREATE POLICY "income_categories_all" ON public.income_categories FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "reviews_all" ON public.reviews;
CREATE POLICY "reviews_all" ON public.reviews FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE public.student_documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "student_documents_all" ON public.student_documents;
CREATE POLICY "student_documents_all" ON public.student_documents FOR ALL TO public USING (true) WITH CHECK (true);

-- 3. Ensure Storage buckets & policies for `student-photos` and `gallery`
DO $$
BEGIN
  INSERT INTO storage.buckets (id, name, public)
  VALUES
    ('student-photos', 'student-photos', true),
    ('gallery', 'gallery', true)
  ON CONFLICT (id) DO UPDATE SET public = true;

  DROP POLICY IF EXISTS "allow_all_student_photos" ON storage.objects;
  DROP POLICY IF EXISTS "student_photos_all" ON storage.objects;
  CREATE POLICY "allow_all_student_photos"
    ON storage.objects FOR ALL TO public
    USING (bucket_id = 'student-photos')
    WITH CHECK (bucket_id = 'student-photos');

  DROP POLICY IF EXISTS "allow_all_gallery_bucket" ON storage.objects;
  CREATE POLICY "allow_all_gallery_bucket"
    ON storage.objects FOR ALL TO public
    USING (bucket_id = 'gallery')
    WITH CHECK (bucket_id = 'gallery');
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipping storage.buckets/storage.objects updates due to privilege: %', SQLERRM;
END $$;
