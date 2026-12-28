#!/bin/bash
# Double-click this file on Mac to start Ski Nadja Rental.
cd "$(dirname "$0")"

if ! command -v node >/dev/null; then
  echo "Node.js is not installed. Install the LTS version from https://nodejs.org and try again."
  read -r -p "Press Enter to close."
  exit 1
fi

node server.js --open || read -r -p "Press Enter to close."
