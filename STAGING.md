# Staging branch

Long-lived branch kept in sync with `main`, purely so Vercel's Preview deployment for it has a
fixed URL for manual testing: `sobie-git-staging-doilie.vercel.app`. Preview environment
variables already point at `sobie-dev`, unlike Production.

Not meant to be merged. When it needs to reflect the latest `main`, it gets force-updated rather
than merged, since it carries no commits of its own otherwise.
