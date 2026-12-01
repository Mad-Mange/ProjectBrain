-- Agent review recommendations are advisory only. A human confirms or dismisses each one;
-- confirmation goes through the normal human review path and audit.
CREATE TABLE review_recommendations(
  id TEXT PRIMARY KEY,
  knowledge_id INTEGER NOT NULL REFERENCES knowledge_items(id) ON DELETE RESTRICT,
  content_version INTEGER NOT NULL,
  recommendation TEXT NOT NULL CHECK(recommendation IN ('approve','reject','deprecate','needs_human')),
  reason TEXT NOT NULL,
  checks_json TEXT NOT NULL DEFAULT '[]',
  submitted_by TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','dismissed','superseded')),
  decided_utc TEXT NULL,
  created_utc TEXT NOT NULL
);
CREATE INDEX ix_review_recommendations_item ON review_recommendations(knowledge_id, status, created_utc DESC);

-- Scanner-owned draft profiles are regenerated from current files in the same scan that marks their
-- evidence stale, so the flag was queue noise. Tested, reviewed or missing-project items keep it.
INSERT INTO audit(entity_id,actor,action,previous_json,new_json,reason,created_utc)
SELECT 'knowledge:'||k.id,'scanner','clear_regenerated_profile_flag',
  json_object('needsReview',k.needs_review,'needsRecheck',k.needs_recheck),json_object('needsReview',0,'needsRecheck',0),
  'Draft profile is regenerated from current files on every scan.',strftime('%Y-%m-%dT%H:%M:%fZ','now')
FROM knowledge_items k
WHERE k.kind='project_profile' AND k.proposed_by='scanner' AND k.review_status='draft' AND k.validation_status='untested'
  AND (k.needs_review=1 OR k.needs_recheck=1)
  AND EXISTS(SELECT 1 FROM projects p WHERE p.id=k.project_id AND p.status='available');
UPDATE knowledge_items SET needs_review=0,needs_recheck=0,content_version=content_version+1
WHERE kind='project_profile' AND proposed_by='scanner' AND review_status='draft' AND validation_status='untested'
  AND (needs_review=1 OR needs_recheck=1)
  AND EXISTS(SELECT 1 FROM projects p WHERE p.id=knowledge_items.project_id AND p.status='available');
