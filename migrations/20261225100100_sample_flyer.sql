-- Made by scripts/make-sample.mjs. The sample flyer is ours, and so are its 13 mistakes.
insert into public.pages (id, title, body, is_demo, page_hash, owner_hash) values
  ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 'Spring Fair flyer', '# Spring Fair & Plant Sale
## Saturday, April 18, 2027, 10 am to 3 pm
Maple Street School, 214 Maple Street

Join us for our biggest fundraiser of the year. All the money raised goes toward new libary books and a shade cover for the the playground.

## What''s on
- Face painting and a bouncy castle, all day
- Plant stall with tomatos, herbs and hanging baskets
- Cake table run by the fifth grade, who have been baking all weak
- Live music form the school band at 11 am and 2 pm
- Grand raffle draw at 3:30 pm

## Tickets
Adults $5, children $3. Family ticket for two adults and two children: $18. Children under five get in free but must come with there parents.

## Good to know
Parking is available accross the road at the library. Every volunteer will recieve a free lunch. If it rains, the fair will move the gym.

Its always a great day out. To help, call Dana Reyes at 555-0142 by Friday, April 9.', true, 'a9a379c45093e5f5c52981911b4d24a3a44b5f862eb6ed148c5c2ca1ea6c74a1', 'nobody');
insert into public.answers (page_id, n, words, wrong, fix, why) values
  ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 0, '{5,6,7,8}', 'Saturday, April 18, 2027', 'Saturday, April 17', 'April 18, 2027 is a Sunday.'),
  ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 1, '{36}', 'libary', 'library', 'Spelling.'),
  ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 2, '{43,44}', 'the the', 'the', 'The word is printed twice.'),
  ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 3, '{59}', 'tomatos', 'tomatoes', 'Spelling.'),
  ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 4, '{76}', 'weak', 'week', 'A real word, but the wrong one.'),
  ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 5, '{79}', 'form', 'from', 'A real word, but the wrong one.'),
  ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 6, '{89,90,91,92,93,94}', 'Grand raffle draw at 3:30 pm', 'before 3 pm', 'The fair closes at 3 pm.'),
  ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 7, '{100,101,102,103,104,105,106,107,108}', 'Family ticket for two adults and two children: $18', 'less than $16', 'Two adults and two children cost $16 without the family ticket.'),
  ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 8, '{119}', 'there', 'their', 'A real word, but the wrong one.'),
  ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 9, '{127}', 'accross', 'across', 'Spelling.'),
  ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 10, '{136}', 'recieve', 'receive', 'Spelling.'),
  ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 11, '{145,146,147,148}', 'will move the gym', 'move to the gym', 'A word is missing.'),
  ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 12, '{149}', 'Its', 'It''s', 'Missing apostrophe.');
with r as (insert into public.reads (page_id, label, reader_hash, hits) values ('1f6d5759-f399-4b2a-9ef8-de06fde469e9', 'An AI proofreader (GLM-5)', 'recorded:An AI proofreader (GLM-5)', '{1,2,3,4,5,8,9,10,11,12}') returning id)
  insert into public.marks select r.id, w from r, unnest('{36,44,59,76,79,119,127,136,147,149}'::int[]) w;
