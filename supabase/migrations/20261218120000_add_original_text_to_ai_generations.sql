-- Keep the AI's original wording when a student edits a saved skill or
-- resume bullet. generated_text always holds the wording the student uses;
-- original_text is null when the student never changed it.
alter table public.ai_generations
  add column if not exists original_text text;

comment on column public.ai_generations.original_text is
  'AI-generated wording before the student edited it; null if unedited.';
