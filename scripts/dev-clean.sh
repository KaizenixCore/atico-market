#!/bin/bash
# Cleanly restart all dev servers for the monorepo
set -e

echo "=== Dev Clean Restart ==="

# Kill processes on specific ports
for port in 9000 8000 3001; do
  pid=$(lsof -t -i:$port 2>/dev/null || true)
  if [ -n "$pid" ]; then
    echo "Killing process on port $port (PID=$pid)..."
    kill -9 $pid 2>/dev/null || true
  fi
done

# Kill medusa/next/turbo/vite/node processes related to this project
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
for proc in medusa next turbo vite; do
  pids=$(pgrep -f "$proc" 2>/dev/null || true)
  for pid in $pids; do
    # Only kill if running from our project directory
    if lsof -p $pid 2>/dev/null | grep -q "$PROJECT_DIR" 2>/dev/null; then
      echo "Killing $proc (PID=$pid)..."
      kill -9 $pid 2>/dev/null || true
    fi
  done
done

sleep 2

# Verify ports are free
for port in 9000 8000 3001; do
  if lsof -t -i:$port >/dev/null 2>&1; then
    echo "ERROR: Port $port is still in use!"
    exit 1
  fi
  echo "Port $port is free."
done

echo "=== All ports free. Ready to start. ==="