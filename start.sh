#!/bin/bash
# Starts Ski Nadja Rental on Linux or Mac: bash start.sh
cd "$(dirname "$0")" && exec node server.js --open
