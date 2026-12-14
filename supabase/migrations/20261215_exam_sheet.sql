-- Optional timed answer sheet. Existing rows and exam ownership policies are retained.
alter table public.exams add column if not exists sheet jsonb;
