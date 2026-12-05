-- The runs of a wishlist level: distinct ranges of whole percentages, from below to above, each with how many times it was reached.
-- CASE keeps its order, so the object checks run before anything reads the fields.
create function private.valid_runs(runs jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
    select case when jsonb_typeof(runs) = 'array' then (
        select count(*) <= 200
            and count(distinct (run->'from', run->'to')) = count(*)
            and coalesce(bool_and(case
                when jsonb_typeof(run) is distinct from 'object' then false
                when (select count(*) from jsonb_object_keys(run)) <> 3
                    or jsonb_typeof(run->'from') is distinct from 'number'
                    or jsonb_typeof(run->'to') is distinct from 'number'
                    or jsonb_typeof(run->'count') is distinct from 'number' then false
                else (run->>'from')::numeric = trunc((run->>'from')::numeric)
                    and (run->>'to')::numeric = trunc((run->>'to')::numeric)
                    and (run->>'count')::numeric = trunc((run->>'count')::numeric)
                    and (run->>'from')::numeric >= 0
                    and (run->>'from')::numeric < (run->>'to')::numeric
                    and (run->>'to')::numeric <= 100
                    and (run->>'count')::numeric between 1 and 1000000
            end), true)
        from jsonb_array_elements(runs) as run
    ) else false end;
$$;

grant execute on function private.valid_runs(jsonb) to anon, authenticated;

alter table public.wishlist_items
    add column runs jsonb not null default '[]' check (private.valid_runs(runs));
