#!/bin/bash
set -euo pipefail

if [ $# -ne 2 ]; then
  echo "usage: $0 <official Orca.app> <new Unfold.app>" >&2
  exit 2
fi

official=${1:?}
target=${2:?}
patch=$(cd "$(dirname "$0")" && pwd)
archive=Contents/Resources/app.asar

if [ "$(shasum -a 256 "$official/$archive" | cut -d ' ' -f 1)" != "$(cat "$patch/official-archive.sha256")" ]; then
  echo "This patch was made for another version of Orca than $official." >&2
  exit 1
fi
if [ -e "$target" ]; then
  echo "$target already exists." >&2
  exit 1
fi

cp -RX "$official" "$target"
while IFS=$'\t' read -r from to; do
  mv "${target:?}/${from:?}" "${target:?}/${to:?}"
done <"$patch/renamed.txt"
while IFS= read -r path; do
  rm -f "${target:?}/${path:?}"
done <"$patch/removed.txt"
tar -xJf "$patch/written.tar.xz" -C "$target"
perl -e '
  my ($root, $list) = @ARGV;
  open(my $rows, "<", $list) or die "$list: $!";
  while (my $row = <$rows>) {
    chomp $row;
    my ($offset, $hex, $path) = split /\t/, $row, 3;
    open(my $file, "+<:raw", "$root/$path") or die "$path: $!";
    seek($file, $offset, 0) or die "$path: $!";
    print {$file} pack("H*", $hex);
    close($file) or die "$path: $!";
  }
' "$target" "$patch/changed-bytes.txt"
for emptied in \
  Contents/_CodeSignature \
  Contents/Helpers \
  Contents/Resources/app.asar.unpacked \
  Contents/Resources/node-compile-cache \
  Contents/Resources/runtime; do
  if [ -d "$target/$emptied" ]; then
    find "${target:?}/${emptied:?}" -type d -empty -delete
  fi
done

if ! (cd "$target" && shasum -a 256 -c "$patch/our-files.sha256" >/dev/null); then
  echo "The files in $target are not the ones that were built." >&2
  exit 1
fi

while IFS=$'\t' read -r identifier path; do
  case "$path" in
    *.framework) codesign --force --deep --sign - "$target/$path" ;;
    *)
      if [ "$identifier" = - ]; then
        codesign --force --sign - "$target/$path"
      else
        codesign --force --sign - --identifier "$identifier" "$target/$path"
      fi
      ;;
  esac
done <"$patch/sign.txt"
codesign --force --sign - "$target"
codesign --verify --deep --strict "$target"
echo "Made $target"
