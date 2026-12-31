set -euo pipefail

version=$1
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-(alpha|rc)\.[1-9][0-9]*)?$ ]]
repository=unfold-hq/unfold-client
target="ghcr.io/$repository:$version"
source="https://github.com/$repository"
release="$source/releases/tag/v$version"
work=$(mktemp -d)
trap 'rm -r "$work"' EXIT
cd "$work"
gh api "repos/$repository/releases/tags/v$version" > release.json
jq -e --arg url "$release" '.draft == false and .published_at != null and .html_url == $url' release.json >/dev/null

base="Unfold-Desktop-$version"
files=("$base-mac-arm64.zip" "$base-windows.exe" "$base-linux.AppImage" "$base-linux.deb" "$base-linux.rpm" "unfold-remote-$version-arm64-v8a.apk")
if jq -e --arg dmg "$base-mac-arm64.dmg" 'any(.assets[]; .name == $dmg)' release.json >/dev/null; then
  files+=("$base-mac-arm64.dmg")
fi
assets=("${files[@]}" SHA256SUMS)
test "$(jq '.assets | length' release.json)" -eq "${#assets[@]}"
mkdir installers
cd installers
patterns=()
for name in "${assets[@]}"; do
  patterns+=(--pattern "$name")
done
gh release download "v$version" --repo "$repository" "${patterns[@]}"
sha256sum -- "${files[@]}" | LC_ALL=C sort > ../expected
LC_ALL=C sort SHA256SUMS | diff -u ../expected -
sha256sum -- "${assets[@]}" | LC_ALL=C sort > ../digests
jq -er '.assets[] | select(.state == "uploaded" and .size > 0) | (.digest | sub("^sha256:"; "")) + "  " + .name' ../release.json | LC_ALL=C sort | diff -u ../digests -

printf '%s' "$GH_TOKEN" | oras push --username "$GITHUB_ACTOR" --password-stdin --concurrency 2 --artifact-type application/vnd.unfold.client.installers.v1 \
  --annotation "org.opencontainers.image.source=$source" \
  --annotation "org.opencontainers.image.url=$release" \
  --annotation "org.opencontainers.image.version=$version" \
  --annotation "org.opencontainers.image.created=$(jq -r .published_at ../release.json)" \
  "$target" "${assets[@]}"

for delay in 2 4 8 16 32 0; do
  if printf '%s' "$GH_TOKEN" | oras manifest fetch --username "$GITHUB_ACTOR" --password-stdin "$target" > ../manifest.json; then
    break
  fi
  if (( delay == 0 )); then exit 1; fi
  sleep "$delay"
done
jq -er '.layers[] | (.digest | sub("^sha256:"; "")) + "  " + .annotations["org.opencontainers.image.title"]' ../manifest.json | LC_ALL=C sort | diff -u ../digests -
echo "Verified ${#assets[@]} files in $target"
