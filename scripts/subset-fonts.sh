#!/usr/bin/env bash
#
# Subset every font to exactly the characters that appear in the verse corpus.
#
# The corpus is fixed and known at build time, which makes this safe in a way it
# would not be for user-generated text. Noto Serif SC ships around 10MB of CJK;
# the few hundred Han characters our verses actually use come to tens of
# kilobytes. On a conference wifi connection that is the difference between a
# demo that opens instantly and one that shows boxes for ten seconds.
#
# Requires: python3 -m pip install "fonttools[woff]" brotli
#
# Re-run after any change to data/verses.json. The corpus-check skill does this.

set -euo pipefail
cd "$(dirname "$0")/.."

CORPUS="data/verses.json"
OUT="src/fonts"
SRC="${FONT_SOURCE_DIR:-vendor/fonts}"

if [[ ! -f "$CORPUS" ]]; then
  echo "No $CORPUS yet. Drop the organisers' verse file there first." >&2
  exit 1
fi

if ! python3 -c "import fontTools" 2>/dev/null; then
  echo "fonttools is not installed. Run:" >&2
  echo '  python3 -m pip install "fonttools[woff]" brotli' >&2
  exit 1
fi

mkdir -p "$OUT"

# Pull every distinct character out of the corpus, per script range.
extract() {
  python3 - "$CORPUS" "$1" <<'PY'
import json, sys, re
corpus, lang = sys.argv[1], sys.argv[2]
verses = json.load(open(corpus, encoding="utf-8"))
chars = set()
for v in verses:
    for field in ("text", "reference"):
        value = v.get(field, {}).get(lang)
        if value:
            chars.update(value)
# Always keep the basics: digits, space, and common punctuation.
chars.update(" 0123456789.,;:!?'\"()[]-—’“”")
print(",".join(f"U+{ord(c):04X}" for c in sorted(chars)))
PY
}

subset() {
  local face="$1" lang="$2" out="$3" flags="${4:-}"
  local src="$SRC/$face"
  if [[ ! -f "$src" ]]; then
    echo "  skip $out (missing $src)" >&2
    return
  fi
  local unicodes
  unicodes="$(extract "$lang")"
  # shellcheck disable=SC2086
  python3 -m fontTools.subset "$src" \
    --unicodes="$unicodes" \
    --layout-features='*' \
    --flavor=woff2 \
    --output-file="$OUT/$out" \
    $flags
  echo "  $out  $(du -h "$OUT/$out" | cut -f1)"
}

echo "Subsetting fonts to the corpus:"
# Variable faces keep their axes; static faces do not need the flag.
subset "Newsreader[opsz,wght].ttf"        en "newsreader-subset.woff2"          "--keep-everything-in-name-table"
subset "NotoNaskhArabic[wght].ttf"        ar "noto-naskh-arabic-subset.woff2"
subset "TiroDevanagariHindi-Regular.ttf"  hi "tiro-devanagari-subset.woff2"
subset "NotoSerifSC[wght].ttf"            zh "noto-serif-sc-subset.woff2"
echo "Done. Source fonts are expected in $SRC (set FONT_SOURCE_DIR to override)."
