#!/bin/sh
# Add the prebuilt binaries pinned in binaries.lock to the package mirror, at
# public/unboxed/play/apk/bin/ (the guest's http://pkgs.local/bin/), with a
# SHA256SUMS that the guest's unboxed-get checks every download against.
# Run it after build-apk.sh, which replaces the mirror (and its manifest).
#
# usage: scripts/unboxed/build-bin.sh      (needs curl, tar and sha256sum)
set -eu
here=$(cd "$(dirname "$0")" && pwd)
out="$here/../../public/unboxed/play/apk/bin"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

rm -rf "$out"
mkdir -p "$out"
grep -v '^\s*#' "$here/binaries.lock" | grep -v '^\s*$' | while read -r name url sum member; do
  dl="$tmp/$(basename "$url")"
  curl -fsSL --retry 3 -o "$dl" "$url"
  echo "$sum  $dl" | sha256sum -c --quiet - || { echo "checksum mismatch: $url" >&2; exit 1; }
  case "$member" in
    -) cp "$dl" "$out/$name" ;;
    *)
      mkdir -p "$tmp/x"
      case "$url" in
        *.zip) unzip -q -o "$dl" "$member" -d "$tmp/x" ;;
        *) tar xzf "$dl" -C "$tmp/x" "$member" ;;
      esac
      cp "$tmp/x/$member" "$out/$name"
      rm -rf "$tmp/x"
      ;;
  esac
  echo "bin/$name"
done

(cd "$out" && sha256sum $(ls | LC_ALL=C sort) > SHA256SUMS)
# Into the committed manifest too, so a refresh's pull request shows binary changes.
sed 's#  #  bin/#' "$out/SHA256SUMS" | awk '{print $2, $1}' >> "$here/apk-manifest.txt"
echo "$(wc -l < "$out/SHA256SUMS") files, $(du -sh "$out" | cut -f1) in $out"
