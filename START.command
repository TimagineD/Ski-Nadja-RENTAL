#!/bin/bash
# Double-click this file on Mac to start the Ski Nadja Rental server.
# It will open your browser automatically.

cd "$(dirname "$0")"

echo "Starting Ski Nadja Rental..."

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
  echo "Installing dependencies (first run only)..."
  npm install
fi

# Open browser after a short delay
(sleep 2 && open "http://localhost:3000") &

# Start the server
node server.js
