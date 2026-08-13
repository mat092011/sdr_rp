-- Inbound client applications from the public marketing pages.
--
-- Pricing is negotiated on a call, so the pricing page no longer sells a plan:
-- it collects an application. A visitor filling this form has no account and no
-- workspace, which makes this the only write path in the app that is not scoped
-- to a tenant. The usual "every query carries its own tenant_id predicate" rule
-- does not apply here because there is nothing to scope to -- reads are
-- super-admin only, which is what keeps the table from leaking anywhere.
--
-- Stored before the notification email is sent. A Resend outage must cost a
-- notification, never the lead itself.

CREATE TABLE IF NOT EXISTS lead_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  full_name text NOT NULL,
  email text NOT NULL,
  company text NOT NULL,
  team_size text NOT NULL CHECK (team_size IN ('1-10', '11-50', '51-200', '200+')),
  phone text,
  message text NOT NULL,

  -- Provenance: which page and which translation converted. Both are supplied by
  -- the browser, so neither is trusted for anything but attribution.
  locale text,
  page_url text,
  -- Kept for abuse triage only; the route is per-IP rate limited already.
  source_ip text,

  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'contacted', 'qualified', 'won', 'lost')),

  created_at timestamptz NOT NULL DEFAULT now()
);

-- The only read: the super-admin list, newest first.
CREATE INDEX lead_applications_created_idx ON lead_applications (created_at DESC);
