-- Older course-import log rows hold the full text of uploaded transcripts,
-- including names, student IDs and grades. Remove that text for good.
-- New rows never contain it (see src/lib/llm-log.ts). Safe to run more than once.
update public.llm_calls
set user_prompt = '[transcript text removed]'
where feature = 'course_import'
  and user_prompt like '%Transcript PDF%'
  and user_prompt not like '%[document text omitted,%';
