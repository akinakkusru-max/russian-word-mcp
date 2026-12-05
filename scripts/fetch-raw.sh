#!/bin/sh
# Download the OpenRussian CSV export (CC BY-SA 4.0) into raw/, then run `npm run build:dict`.
set -e
mkdir -p raw
for f in nouns verbs adjectives others LICENSE; do
  ext=.csv; [ "$f" = LICENSE ] && ext=
  curl -sfL -o "raw/$f$ext" "https://raw.githubusercontent.com/Badestrand/russian-dictionary/master/$f$ext"
done
echo "raw/ ready"
