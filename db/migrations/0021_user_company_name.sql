-- The company this person sells for, as they say it out loud.
--
-- Per user, not per tenant. The company is usually the same across a workspace, so
-- this stores N copies of one string and they can drift -- accepted deliberately:
-- the field is the rep's own, each person sets only theirs, and nobody needs an
-- admin to fix how their own company name is spelled.
--
-- Deliberately not `tenants.name`. That column is the workspace label, set when the
-- workspace is created, and in practice it holds whatever was typed at signup: prod
-- carries 'Platform', a person's name, and two email addresses. The profile page
-- already treats it honestly, showing it as "Workspace".
--
-- The first consumer is Train: the seller's own company is the one proper noun a rep
-- says in every single call, and a general recogniser mangles it ("Neurobound" came
-- back as "Nearbound"). It joins the persona name, title, company and product in the
-- per-call Deepgram keyterm list. Nullable because a rep who has not filled it in
-- must keep working -- an absent term is simply not sent.

ALTER TABLE users ADD COLUMN IF NOT EXISTS company_name text;
