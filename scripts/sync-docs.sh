#!/usr/bin/env bash
# Usage: scripts/sync-docs.sh check|push <section> <source-repo-dir> <version>
# check: builds the portal on the current main, pushes nothing, writes that main's sha as `portal-sha` to $GITHUB_OUTPUT.
#        It runs npm code, so its job must hold no write token of this repo.
# push:  publishes onto the main PORTAL_SHA names; fails if main has moved since.
# Env: DOCS_DENYLIST (newline-separated ERE patterns), NPM_TOKEN (check only: private @l2nx packages for the build),
#      PORTAL_SHA (push only: the check's portal-sha).
set -euo pipefail

die() {
  echo "::error::$*"
  exit 1
}

usage="usage: scripts/sync-docs.sh check|push <section> <source-repo-dir> <version>"
[ "$#" -eq 4 ] || die "$usage"
mode=$1
section=$2
version=$4
[ "$mode" = check ] || [ "$mode" = push ] || die "$usage"
[ -n "$version" ] || die "version is required"
[ -d "$3" ] || die "source repo dir not found: $3"
source_dir=$(cd "$3" && pwd)

case "$section" in
  adapter) excludes=(changelog.mdx) ;;
  top) excludes=() ;;
  core) excludes=() ;;
  wiki) excludes=() ;;
  guide) excludes=() ;;
  *) die "unknown docs section: $section" ;;
esac

[ -n "${DOCS_DENYLIST:-}" ] || die "DOCS_DENYLIST is empty or unset: the denylist guard cannot be skipped"
[ "$mode" = push ] || [ -n "${NPM_TOKEN:-}" ] || die "NPM_TOKEN is empty or unset: the portal build needs the private @l2nx packages"
[ "$mode" = check ] || [ -n "${PORTAL_SHA:-}" ] || die "PORTAL_SHA is empty or unset: push publishes only onto the main a check built on"

cd "$(dirname "${BASH_SOURCE[0]}")/.."

src_en=$source_dir/docs/public/en
src_ru=$source_dir/docs/public/ru
dst_en=src/content/docs/$section
dst_ru=src/content/docs/ru/$section
[ -d "$src_en" ] || die "missing $src_en"
[ -d "$src_ru" ] || die "missing $src_ru"

src_sha=$(git -C "$source_dir" rev-parse HEAD)
sha_file=.docs-sources/$section

# Skips only a strictly older source (rollback, old tag); a source on another line (hotfix off main) is synced.
guard() {
  [ -f "$sha_file" ] || return 0
  local old_sha
  old_sha=$(<"$sha_file")
  [ "$old_sha" != "$src_sha" ] || return 0
  if ! git -C "$source_dir" cat-file -e "$old_sha^{commit}" 2>/dev/null; then
    # A re-pushed tag or a deleted branch leaves it unreachable; the release at hand is the newest one we know of.
    echo "::warning::last synced $old_sha is unknown to the source; syncing without the regress guard"
    return 0
  fi
  if git -C "$source_dir" merge-base --is-ancestor "$src_sha" "$old_sha"; then
    echo "::notice::skip: older source ($src_sha is an ancestor of the last synced $old_sha)"
    exit 0
  fi
}

is_excluded() {
  local rel=$1 ex
  for ex in "${excludes[@]}"; do
    [ "$rel" = "$ex" ] && return 0
  done
  return 1
}

mirror() {
  local src=$1 dst=$2 rel ex
  for ex in "${excludes[@]}"; do
    [ ! -e "$src/$ex" ] || die "$src/$ex is owned by the portal and must not be in the source"
  done
  mkdir -p "$dst"
  while IFS= read -r -d '' rel; do
    rel=${rel#./}
    is_excluded "$rel" || rm -f "$dst/$rel"
  done < <(cd "$dst" && find . -mindepth 1 ! -type d -print0)
  cp -R "$src/." "$dst/"
  find "$dst" -mindepth 1 -type d -empty -delete
}

denylist() {
  bash scripts/check-denylist.sh "$dst_en" "$dst_ru" ||
    die "denylist match in synced $section docs; fix the pages (or file names) in the source repo"
}

# Exits 0 when there is nothing to publish.
sync_tree() {
  git reset -q --hard "$base"
  git clean -fdq -- src/content/docs .docs-sources
  guard
  mirror "$src_en" "$dst_en"
  mirror "$src_ru" "$dst_ru"
  denylist
  if [ -f "$sha_file" ] && [ -z "$(git status --porcelain -- "$dst_en" "$dst_ru")" ]; then
    # No sha-only commit (it would redeploy the portal); the first sync records the sha anyway, or the guard stays off.
    echo "::notice::docs of $section unchanged"
    exit 0
  fi
}

git fetch -q origin main
if [ "$mode" = check ]; then
  base=$(git rev-parse origin/main)
  echo "portal-sha=$base" >>"$GITHUB_OUTPUT"
  sync_tree
  # The runner is itself a container, so the build check uses the BuildKit secret instead of bind-mounting the tree.
  npmrc_file=$(mktemp)
  trap 'rm -f "$npmrc_file"' EXIT
  printf '@l2nx:registry=https://npm.pkg.github.com\n//npm.pkg.github.com/:_authToken=%s\n' "$NPM_TOKEN" >"$npmrc_file"
  docker buildx build --secret id=npmrc,src="$npmrc_file" --target builder --output type=cacheonly . ||
    die "portal build failed with the synced $section docs"
  exit 0
fi

# No rebase onto a newer main: that tree was never built. A moved main that already holds these docs is a no-op
# (module tags of one release sync the same source); otherwise the whole sync is re-run.
moved() {
  base=$(git rev-parse origin/main)
  sync_tree
  die "main moved since the check built on $checked: re-run this docs sync with its check job"
}

checked=$PORTAL_SHA
base=$checked
sync_tree
[ "$(git rev-parse origin/main)" = "$checked" ] || moved
mkdir -p .docs-sources
echo "$src_sha" >"$sha_file"
git config user.name "ci${GITHUB_REPOSITORY:+-$GITHUB_REPOSITORY}"
git config user.email ci@l2nx.invalid
git add -A -- "$dst_en" "$dst_ru" "$sha_file"
git commit -q -m "docs($section): sync $version"
git push -q origin HEAD:main && exit 0
git fetch -q origin main
[ "$(git rev-parse origin/main)" = "$checked" ] || moved
die "push of $section docs failed"
