-- The company the tenant's reps sell *for*, as they say it out loud.
--
-- Deliberately not `tenants.name`. That column is the workspace label, set when
-- the workspace is created, and in practice it holds whatever was typed at
-- signup: prod carries 'Platform', a person's name, and two email addresses.
-- The profile page already treats it honestly, showing it as "Workspace". Reusing
-- it as a company name would make every reader of this schema wrong about what is
-- stored, and would feed an email address to the speech recogniser.
--
-- The first consumer is Train: the seller's own company is the one proper noun a
-- rep says in every single call, and a general recogniser mangles it ("Neurobound"
-- came back as "Nearbound"). It joins the persona name, title, company and product
-- in the per-call Deepgram keyterm list. Nullable because a workspace that has not
-- filled it in must keep working -- an absent term is simply not sent.

ALTER TABLE tenants ADD COLUMN IF NOT EXISTS company_name text;
