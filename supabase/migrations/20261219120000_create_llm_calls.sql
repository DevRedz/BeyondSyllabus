-- One row per OpenAI request the app makes, written by the server.
-- Staff read it in the Prompt Chain Tool. Students and the browser cannot.
begin;

create table if not exists public.llm_calls (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete cascade,
  user_email text,
  feature text not null check (
    feature in ('role_check', 'syllabus_analysis', 'assignment_prepare', 'course_import')
  ),
  course_id uuid references public.courses (id) on delete set null,
  offering_id uuid references public.course_offerings (id) on delete set null,
  provider text not null default 'openai',
  model text not null,
  response_model text,
  system_prompt text not null default '',
  user_prompt text not null default '',
  request_params jsonb not null default '{}'::jsonb,
  response_text text,
  status text not null check (status in ('succeeded', 'failed')),
  http_status integer,
  error text,
  input_tokens integer,
  output_tokens integer,
  duration_ms integer
);

create index if not exists llm_calls_created_idx on public.llm_calls (created_at desc);
create index if not exists llm_calls_feature_idx on public.llm_calls (feature, created_at desc);
create index if not exists llm_calls_model_idx on public.llm_calls (model, created_at desc);
create index if not exists llm_calls_user_idx on public.llm_calls (user_id, created_at desc);

-- Row level security with no policies: only the service key can read or write.
alter table public.llm_calls enable row level security;
revoke all on public.llm_calls from anon, authenticated;
grant all on public.llm_calls to service_role;

comment on table public.llm_calls is
  'Every OpenAI request: prompts, model, response, tokens and timing. Server and staff only. Images are not stored.';

commit;
