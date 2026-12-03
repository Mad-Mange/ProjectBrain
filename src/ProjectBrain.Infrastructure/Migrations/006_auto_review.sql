-- Who made the current review decision. 'policy' is the owner's own auto-review rule; it never counts as human review.
ALTER TABLE knowledge_items ADD COLUMN reviewed_by TEXT NULL CHECK(reviewed_by IN ('human','policy'));
UPDATE knowledge_items SET reviewed_by='human' WHERE review_status IN ('approved','rejected','deprecated');
ALTER TABLE review_recommendations ADD COLUMN decided_by TEXT NULL CHECK(decided_by IN ('human','policy'));
UPDATE review_recommendations SET decided_by='human' WHERE status IN ('confirmed','dismissed');

-- A scanner draft for a project that no longer exists has no source left to check, so it was queue noise.
-- Reviewed, tested, human-authored or human-flagged items keep their place in the queue.
INSERT INTO audit(entity_id,actor,action,previous_json,new_json,reason,created_utc)
SELECT 'knowledge:'||k.id,'scanner','clear_missing_profile_flag',
  json_object('needsReview',k.needs_review,'needsRecheck',k.needs_recheck),json_object('needsReview',0,'needsRecheck',0),
  'The project is missing and its draft profile was never reviewed.',strftime('%Y-%m-%dT%H:%M:%fZ','now')
FROM knowledge_items k
WHERE k.kind='project_profile' AND k.proposed_by='scanner' AND k.review_status='draft' AND k.validation_status='untested' AND k.intent_flag='none'
  AND (k.needs_review=1 OR k.needs_recheck=1)
  AND EXISTS(SELECT 1 FROM projects p WHERE p.id=k.project_id AND p.status='missing');
UPDATE knowledge_items SET needs_review=0,needs_recheck=0,content_version=content_version+1
WHERE kind='project_profile' AND proposed_by='scanner' AND review_status='draft' AND validation_status='untested' AND intent_flag='none'
  AND (needs_review=1 OR needs_recheck=1)
  AND EXISTS(SELECT 1 FROM projects p WHERE p.id=knowledge_items.project_id AND p.status='missing');
