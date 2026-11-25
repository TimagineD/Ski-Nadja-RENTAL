#!/bin/bash
# start.sh — Start the Ski Nadja Rental local server
# Double-click this file or run: bash start.sh

cd "$(dirname "$0")/server"

# Install dependencies if node_modules doesn't exist
if [ ! -d "node_modules" ]; then
  echo "📦 Installing dependencies (first run only)..."
  npm install
fi

echo ""
echo "⛷️  Starting Ski Nadja Rental server..."
echo ""
node index.js
