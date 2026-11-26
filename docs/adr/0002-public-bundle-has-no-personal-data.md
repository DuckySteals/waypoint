# The public bundle has no personal data

The deployed site is public, so the bundle ships only generic starter data and an empty `MIGRATIONS` list. Real figures (pay, rent, class sections, statements) never go into source, seeds or migrations. They reach a device only through Settings → Import or a restore link. The personal migrations that existed early on were removed and are kept only in git history (commit 4512750). Specs and tickets under `.scratch/` follow the same rule and use made-up numbers.
