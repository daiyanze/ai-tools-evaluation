#!/bin/sh
# Copy the scanner modules the Worker shares with the GitHub Actions scan into worker/src.
set -e
cd "$(dirname "$0")"
for f in cws.py terms.py check.py judge.py seeds.py extra_terms.txt watch_terms.txt; do cp "../$f" "src/$f"; done
