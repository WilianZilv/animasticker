#!/bin/sh
set -e

echo "Running migrations..."
npx knex migrate:latest

echo "Starting application..."
exec "$@"
