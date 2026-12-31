#!/bin/sh
# Vercel "Ignored Build Step" for Evalora, set in vercel.json as ignoreCommand.
#
# Exit 0 = skip this build. Exit 1 = build. Any other exit code also builds.
#
# A build is skipped only when no input of the Next.js build changed since the
# last SUCCESSFUL deployment of this branch (VERCEL_GIT_PREVIOUS_SHA). Comparing
# with HEAD^ is not enough: Vercel builds only the last commit of a push, so an
# earlier commit that changed the app would be skipped together with a docs
# commit on top of it. Every uncertain case builds:
#   - no previous successful deployment (first deploy of a branch);
#   - that commit is not in the clone (Vercel clones with --depth=10);
#   - git reports an error.
#
# The list below must match what `next build` and scripts/verify-arena-build.mjs
# read. Anything else (docs/, evidence/, artifacts/, supabase/, .github/, android/,
# desktop/, and test or seed scripts) cannot change the deployed output. The test
# scripts/test-vercel-ignore-build.mjs checks both sides.

set -u

base="${VERCEL_GIT_PREVIOUS_SHA:-}"
if [ -z "$base" ]; then
  echo "ignore-build: no previous successful deployment on this branch -> build"
  exit 1
fi
if ! git cat-file -e "${base}^{commit}" 2>/dev/null; then
  echo "ignore-build: $base is not in the clone -> build"
  exit 1
fi

# Positional parameters hold the pathspecs. No shell globbing is applied to them.
set -- \
  src public lockdown \
  package.json package-lock.json \
  next.config.ts tsconfig.json postcss.config.mjs eslint.config.mjs \
  vercel.json .gitignore .gitattributes .npmrc .nvmrc .node-version \
  scripts/build.mjs scripts/verify-arena-build.mjs scripts/vercel-ignore-build.sh \
  ':(glob)**/*.ts' ':(glob)**/*.tsx'

git diff --quiet "$base" HEAD -- "$@"
rc=$?
case "$rc" in
  0) echo "ignore-build: no build input changed since $base -> skip"; exit 0 ;;
  1) echo "ignore-build: a build input changed since $base -> build"; exit 1 ;;
  *) echo "ignore-build: git diff failed ($rc) -> build"; exit 1 ;;
esac
