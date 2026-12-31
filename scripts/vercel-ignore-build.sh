#!/bin/sh
# Vercel "Ignored Build Step" for Evalora, set in vercel.json as ignoreCommand.
#
# Exit 0 = skip this build. Exit 1 = build. Any other outcome also builds.
#
# A build is skipped only when ALL of these hold:
#   - VERCEL_GIT_PREVIOUS_SHA is a full commit id: the last SUCCESSFUL deployment
#     of this branch, present in the clone, and not HEAD itself;
#   - the build runs from the repository root;
#   - some file differs between that deployment and HEAD (an empty commit is a
#     rebuild request, e.g. after an environment change, so it builds);
#   - no build input (list below) differs between that deployment and HEAD.
#
# The range is compared as trees, not as HEAD^..HEAD. Vercel builds only the last
# commit of a push, so an earlier app commit in the same push, a merge commit that
# brings app changes from its second parent, or a force push are all judged on
# everything that changed since the last deployment. Renames are reported as a
# delete plus an add, so a file moved out of an input folder is still seen.
#
# Every uncertain case builds: missing or malformed id, shallow clone (Vercel
# clones with --depth=10), git error, sub-directory build, empty change set.
#
# Keep the list below in step with what `next build` and
# scripts/verify-arena-build.mjs read. Everything else (docs/, evidence/,
# artifacts/, supabase/, .github/, android/, desktop/, scripts/ except the three
# files listed, root *.md and images) cannot change the deployed output.
# Tests: scripts/test-vercel-ignore-build.mjs.

set -u

build() {
  echo "ignore-build: $1 -> build"
  exit 1
}

base="${VERCEL_GIT_PREVIOUS_SHA:-}"
[ -n "$base" ] || build "no previous successful deployment on this branch"
case "$base" in
  *[!0-9a-f]*) build "previous deployment id is not a lowercase commit id" ;;
esac
case "${#base}" in
  40 | 64) ;;
  *) build "previous deployment id has an unexpected length" ;;
esac

git rev-parse --is-inside-work-tree >/dev/null 2>&1 || build "not inside a git work tree"
prefix=$(git rev-parse --show-prefix 2>/dev/null) || build "git cannot report the work-tree prefix"
[ -z "$prefix" ] || build "build runs from sub-directory '$prefix', pathspecs would not match"
git cat-file -e "$base^{commit}" 2>/dev/null || build "$base is not in the clone (shallow clone or unknown commit)"
head=$(git rev-parse --verify -q "HEAD^{commit}") || build "cannot resolve HEAD"
[ "$head" != "$base" ] || build "HEAD is the commit already deployed (rebuild requested)"

# Exit 0 = nothing changed at all, 1 = something changed, other = git error.
git diff --quiet --no-renames "$base" HEAD
rc=$?
case "$rc" in
  0) build "no file changed since $base (empty commit, rebuild requested)" ;;
  1) ;;
  *) build "git diff failed ($rc)" ;;
esac

# Build inputs. Plain names match that exact path; ':(glob)' patterns are
# anchored at the root unless they start with '**/'.
set -- \
  src public lockdown .vercel \
  package.json package-lock.json yarn.lock pnpm-lock.yaml bun.lock bun.lockb \
  next.config.ts next.config.mjs next.config.js tsconfig.json postcss.config.mjs \
  eslint.config.mjs vercel.json \
  scripts/build.mjs scripts/verify-arena-build.mjs scripts/vercel-ignore-build.sh \
  .npmrc .nvmrc .node-version .tool-versions .browserslistrc .babelrc .swcrc \
  .gitignore .gitattributes .vercelignore \
  ':(glob).env' ':(glob).env.*' \
  ':(glob)*.js' ':(glob)*.mjs' ':(glob)*.cjs' ':(glob)*.jsx' \
  ':(glob)*.json' ':(glob)*.jsonc' ':(glob)*.yml' ':(glob)*.yaml' ':(glob)*.toml' \
  ':(glob)**/*.ts' ':(glob)**/*.tsx' ':(glob)**/*.mts' ':(glob)**/*.cts'

git diff --quiet --no-renames "$base" HEAD -- "$@"
rc=$?
case "$rc" in
  0) echo "ignore-build: no build input changed since $base -> skip"; exit 0 ;;
  1) build "a build input changed since $base" ;;
  *) build "git diff failed ($rc)" ;;
esac
