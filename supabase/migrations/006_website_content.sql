-- Website content for the venues' public sites (starting with The Vicar).
-- Edited from the WHP dashboard (Website section), read by each venue's
-- public website with the anon key.
--
-- Unlike the dashboard's other tables, these have RLS ON: the anon key is
-- shipped to the public website, so anonymous visitors may only READ
-- published content and INSERT enquiries. Signed-in dashboard users
-- (role "authenticated") can do everything.
--
-- Run once in Supabase -> SQL Editor (project hylartcppunjhpijqnkw).
-- Safe to re-run.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- What's On: weekly specials (kind = 'weekly', repeat on day_of_week) and
-- one-off events (kind = 'event', dated with starts_at).
-- ---------------------------------------------------------------------------
create table if not exists site_events (
  id uuid primary key default gen_random_uuid(),
  venue_slug text not null,
  kind text not null default 'event' check (kind in ('weekly', 'event')),
  title text not null,
  slug text not null,
  days smallint[] not null default '{}', -- weekly: days it runs, 0 = Sunday ... 6 = Saturday
  starts_at timestamptz,
  ends_at timestamptz,
  time_label text,   -- e.g. "From 7pm", "3–6pm"
  price_label text,  -- e.g. "$20 rump steak"
  summary text,      -- one or two lines for cards
  body text,         -- full description (plain text, blank line = new paragraph)
  image_url text,    -- absolute URL, or a path on the website like /images/events/trivia.jpg
  cta_label text,
  cta_url text,
  featured boolean not null default false,
  published boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (venue_slug, slug)
);
create index if not exists site_events_venue_idx on site_events (venue_slug, kind, published);

-- ---------------------------------------------------------------------------
-- Menus: PDF links per outlet (Bistro, Rosa's, Brunch, Drinks...).
-- ---------------------------------------------------------------------------
create table if not exists site_menus (
  id uuid primary key default gen_random_uuid(),
  venue_slug text not null,
  outlet text not null,  -- matches a section on the site: 'bistro' | 'rosas' | 'brunch' | 'group' | 'functions'
  title text not null,   -- button label, e.g. "Bistro Menu"
  pdf_url text not null, -- absolute URL, or a path on the website like /menus/bistro-menu.pdf
  published boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists site_menus_venue_idx on site_menus (venue_slug, outlet);

-- ---------------------------------------------------------------------------
-- Settings: one row per venue. hours is an ordered list of
--   { "label": "The Bistro", "lines": ["Lunch & dinner, 7 days", "11:30am – 9pm"] }
-- venue_hours drives the "Open today" bar:
--   [{ "day": 0, "open": "10:00", "close": "22:00" }, ...]  (0 = Sunday)
-- ---------------------------------------------------------------------------
create table if not exists site_settings (
  venue_slug text primary key,
  announcement_enabled boolean not null default false,
  announcement_text text,
  announcement_url text,
  booking_url text,
  hours jsonb not null default '[]'::jsonb,
  venue_hours jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Enquiries submitted from the website forms.
-- ---------------------------------------------------------------------------
create table if not exists site_enquiries (
  id uuid primary key default gen_random_uuid(),
  venue_slug text not null,
  kind text not null check (kind in ('function', 'contact', 'careers')),
  name text not null,
  email text not null,
  phone text,
  event_date date,
  guests text,
  occasion text,
  space text,
  message text,
  status text not null default 'new' check (status in ('new', 'in_progress', 'done', 'spam')),
  created_at timestamptz not null default now()
);
create index if not exists site_enquiries_venue_idx on site_enquiries (venue_slug, created_at desc);

-- updated_at triggers
create or replace function site_touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists site_events_touch on site_events;
create trigger site_events_touch before update on site_events for each row execute function site_touch_updated_at();
drop trigger if exists site_menus_touch on site_menus;
create trigger site_menus_touch before update on site_menus for each row execute function site_touch_updated_at();
drop trigger if exists site_settings_touch on site_settings;
create trigger site_settings_touch before update on site_settings for each row execute function site_touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table site_events enable row level security;
alter table site_menus enable row level security;
alter table site_settings enable row level security;
alter table site_enquiries enable row level security;

drop policy if exists "public read published events" on site_events;
create policy "public read published events" on site_events for select to anon using (published);
drop policy if exists "staff manage events" on site_events;
create policy "staff manage events" on site_events for all to authenticated using (true) with check (true);

drop policy if exists "public read published menus" on site_menus;
create policy "public read published menus" on site_menus for select to anon using (published);
drop policy if exists "staff manage menus" on site_menus;
create policy "staff manage menus" on site_menus for all to authenticated using (true) with check (true);

drop policy if exists "public read settings" on site_settings;
create policy "public read settings" on site_settings for select to anon using (true);
drop policy if exists "staff manage settings" on site_settings;
create policy "staff manage settings" on site_settings for all to authenticated using (true) with check (true);

drop policy if exists "public submit enquiries" on site_enquiries;
create policy "public submit enquiries" on site_enquiries for insert to anon with check (status = 'new');
drop policy if exists "staff manage enquiries" on site_enquiries;
create policy "staff manage enquiries" on site_enquiries for all to authenticated using (true) with check (true);

-- ---------------------------------------------------------------------------
-- Storage bucket for images uploaded from the dashboard (public read).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('site-media', 'site-media', true)
on conflict (id) do nothing;

drop policy if exists "staff upload site media" on storage.objects;
create policy "staff upload site media" on storage.objects for insert to authenticated with check (bucket_id = 'site-media');
drop policy if exists "staff update site media" on storage.objects;
create policy "staff update site media" on storage.objects for update to authenticated using (bucket_id = 'site-media');
drop policy if exists "staff delete site media" on storage.objects;
create policy "staff delete site media" on storage.objects for delete to authenticated using (bucket_id = 'site-media');

-- ---------------------------------------------------------------------------
-- Seed: The Vicar's current content (from thevicar.com.au, Dec 2026).
-- Only inserts rows that don't exist yet, so re-running won't overwrite
-- edits made in the dashboard.
-- ---------------------------------------------------------------------------
insert into site_settings (venue_slug, announcement_enabled, announcement_text, announcement_url, booking_url, hours, venue_hours)
values (
  'vicar',
  true,
  'Rosa''s Bottomless Brunch, every Saturday from 11:30am',
  '/whats-on/rosas-bottomless-brunch',
  'https://www.sevenrooms.com/explore/thevicarvenue/reservations/create/search/',
  '[
    {"label": "The Vicar", "lines": ["Mon – Sat 10am – midnight", "Sunday 10am – 10pm"]},
    {"label": "The Bistro", "lines": ["Lunch & dinner, 7 days", "11:30am – 9pm"]},
    {"label": "Rosa''s", "lines": ["Thu – Fri 5pm – 9pm", "Sat 12 – 3pm & 5 – 9pm", "Sun 12 – 3pm"]},
    {"label": "Bottle Shop", "lines": ["Sun – Thu 12pm – 8pm", "Fri – Sat 12pm – 10pm"]}
  ]'::jsonb,
  '[
    {"day": 0, "open": "10:00", "close": "22:00"},
    {"day": 1, "open": "10:00", "close": "24:00"},
    {"day": 2, "open": "10:00", "close": "24:00"},
    {"day": 3, "open": "10:00", "close": "24:00"},
    {"day": 4, "open": "10:00", "close": "24:00"},
    {"day": 5, "open": "10:00", "close": "24:00"},
    {"day": 6, "open": "10:00", "close": "24:00"}
  ]'::jsonb
)
on conflict (venue_slug) do nothing;

insert into site_events (venue_slug, kind, title, slug, days, time_label, price_label, summary, body, image_url, sort_order)
values
  ('vicar', 'weekly', 'Members Happy Hour', 'happy-hour', '{1,2,3,4,5}', '3 – 6pm', '$7 house beer & wine',
   '$7 house beer and wine for members, every weekday from 3pm.',
   'Members Happy Hour at The Vicar. Join us for $7 house beer and wine, weekdays from 3 to 6pm.', '/images/events/happy-hour.jpg', 10),
  ('vicar', 'weekly', 'Tuesday Rump Steak & Trivia', 'tuesday-trivia', '{2}', 'Steak all day · Trivia from 7pm', '$20 rump steak',
   'Dural''s best quiz night with a $20 rump steak special.',
   'Join us every Tuesday at 7pm for trivia night at The Vicar. Enjoy Dural''s best quiz paired with a $20 rump steak special, available all day.' || chr(10) || chr(10) || 'Gather your mates for an evening of fun and feasting.', '/images/events/trivia.jpg', 20),
  ('vicar', 'weekly', 'Schnitzel & Parmy Wednesday', 'wednesday-schnitzel-parmy', '{3}', 'All day', 'Schnitzel $20 · Parmy $25',
   'Chicken schnitzel $20 and chicken parmigiana $25. Midweek sorted.',
   'Wednesday specials at The Vicar. Chicken schnitzel $20 and chicken parmigiana $25, served with rocket salad, fries and a sauce of your choice.', '/images/events/parmy.jpg', 30),
  ('vicar', 'weekly', 'Line Dancing', 'line-dancing', '{3}', 'Every other Wednesday, 6:30 – 8pm', null,
   'Dust off your boots for a night of line dancing.',
   'Dust off your boots and join us every other Wednesday for a night of line dancing at The Vicar, Dural. Classes run from 6:30pm to 8pm.', '/images/events/line-dancing.jpg', 35),
  ('vicar', 'weekly', 'Pizza & Pints Thursday', 'thursday-pizza-pints', '{4}', 'From 5pm', '$20 pizza',
   'Pints for schooner prices from 5pm, $20 pizza and the Members Badge Draw.',
   'Thursday at The Vicar: pints for the price of schooners from 5pm, win in our Members Badge Draw and enjoy a $20 pizza.', '/images/events/pizza.jpg', 40),
  ('vicar', 'weekly', 'Thursday Nights Live', 'thursday-nights-live', '{4}', 'Doors from 8pm', null,
   'Live music from rotating local artists and bands.',
   'Live music at The Vicar. Rotating local artists and bands every Thursday, doors from 8pm.', '/images/events/live-music.jpg', 45),
  ('vicar', 'weekly', 'Joker Poker & Courtyard DJs', 'friday-joker-poker', '{5}', 'From 5pm', '$15 margaritas',
   '$15 margs, meat raffle, Joker Poker and courtyard DJs. The weekend starts here.',
   'Fridays at The Vicar. $15 margaritas, meat raffle, Joker Poker and courtyard DJs. The weekend starts here.', '/images/events/friday.jpg', 50),
  ('vicar', 'weekly', 'Rosa''s Bottomless Brunch', 'rosas-bottomless-brunch', '{6}', 'Saturdays from 11:30am', '$99pp',
   'Three-course sharing menu with a two-hour beverage package. Bookings essential.',
   'Settle in for a long lunch at Rosa''s: a three-course sharing menu and two-hour beverage package, every Saturday from 11:30am.' || chr(10) || chr(10) || '$99 per person. Minimum 4 guests. Bookings essential.', '/images/events/bottomless-brunch.jpg', 60),
  ('vicar', 'weekly', 'Saturday Cocktail Hour', 'saturday-cocktail-hour', '{6}', '4 – 6pm', '$30 jugs',
   '$30 jugs and courtyard DJs to start the weekend.',
   'Saturdays at The Vicar: Cocktail Hour from 4 to 6pm with $30 jugs and live beats from our courtyard DJs.', '/images/events/cocktail-hour.jpg', 65),
  ('vicar', 'weekly', 'The Vicar Sunday Roast', 'sunday-roast', '{0}', 'Sunday lunch & dinner', null,
   'Seasonal roast, house-made Yorkshire pudding, seasoned veg and red wine jus.',
   'The Vicar Sunday Roast, featuring a seasonal roast, house-made Yorkshire pudding, seasoned veg and red wine jus.', '/images/events/sunday-roast.jpg', 70)
on conflict (venue_slug, slug) do nothing;

insert into site_menus (venue_slug, outlet, title, pdf_url, sort_order)
select * from (values
  ('vicar', 'bistro', 'Bistro Menu', '/menus/bistro-menu.pdf', 10),
  ('vicar', 'rosas', 'Rosa''s Food Menu', '/menus/rosas-food-menu.pdf', 20),
  ('vicar', 'rosas', 'Rosa''s Wine List', '/menus/rosas-wine-list.pdf', 30),
  ('vicar', 'brunch', 'Bottomless Brunch Menu', '/menus/bottomless-brunch-menu.pdf', 40)
) as v(venue_slug, outlet, title, pdf_url, sort_order)
where not exists (select 1 from site_menus where venue_slug = 'vicar');
