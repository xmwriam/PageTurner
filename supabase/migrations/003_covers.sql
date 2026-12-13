-- Adds a place to remember each book's cover image. The image files themselves live in the
-- same private "books" storage bucket as the book text (inside each person's own folder), so
-- the existing storage security rules already cover them.

alter table public.books add column if not exists cover_path text;
