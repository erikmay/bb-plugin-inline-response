Here is the plan for caching the catalog API.

**Keys:** Cache product and category reads in Redis, keyed by product ID and category, with JSON values.

**Invalidation:** Product and price writes delete the affected keys in the same transaction path, and a five-minute TTL acts as the safety net if a delete is missed. Category listings are the tricky part, so I would rebuild those on write instead of deleting them.

**Rollout:** Ship behind a feature flag to 10 percent of traffic, then ramp to 100 percent once the Postgres read load drops as expected. Measure hit rate for a week, and treat 90 percent as the target before we remove the old direct-read path.

Question for you: how often do prices and stock levels change during a normal day, since that decides whether five minutes is safe for them?
