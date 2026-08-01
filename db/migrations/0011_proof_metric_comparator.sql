-- A typed comparator for proof metrics.
--
-- Proof stores one immutable metric per record, and the writer is told to state
-- it exactly. That works for "18 days" and breaks for "almost 2x": with nowhere
-- to put the qualifier, whoever enters it has to smuggle it into the unit, and
-- the email then either drops the hedge (claiming an exact 2x nobody reported)
-- or renders it twice.
--
-- Null means the number is exact, which is the existing behaviour for every row.
ALTER TABLE proof_units
  ADD COLUMN IF NOT EXISTS metric_comparator text
    CHECK (metric_comparator IN ('approximately', 'almost', 'at_least', 'up_to', 'more_than'));
