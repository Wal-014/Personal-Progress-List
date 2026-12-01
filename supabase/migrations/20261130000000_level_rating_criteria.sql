-- The overall rating is the mean of four one-decimal scores, so it needs up to three decimals.
alter table public.levels
    alter column liking type numeric(5,3),
    add column rating_gameplay numeric(3,1) check (rating_gameplay between 0 and 10),
    add column rating_creativity numeric(3,1) check (rating_creativity between 0 and 10),
    add column rating_song numeric(3,1) check (rating_song between 0 and 10),
    add column rating_decoration numeric(3,1) check (rating_decoration between 0 and 10);
