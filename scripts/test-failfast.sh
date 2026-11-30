#!/usr/bin/env bash
# Verify the permanent data-safety guard in src/lib/db.ts:
#   - production + NO Turso env  -> app MUST refuse to start (FATAL log, no 200)
#   - production + WITH Turso    -> app connects and serves 69 users
# Hides ALL .env files to simulate a serverless deploy without Turso env vars.
set -u
cd /home/z/my-project
STANDALONE_ENV=.next/standalone/.env.local
ROOT_ENV=.env.local
BAK1="$STANDALONE_ENV.testbak"
BAK2="$ROOT_ENV.testbak"

restore() {
  [ -f "$BAK1" ] && mv "$BAK1" "$STANDALONE_ENV" 2>/dev/null
  [ -f "$BAK2" ] && mv "$BAK2" "$ROOT_ENV" 2>/dev/null
  pkill -f "node .next/standalone/server.js" 2>/dev/null
}
trap restore EXIT

echo "=== TEST 1: production + NO Turso env anywhere -> MUST crash with FATAL ==="
[ -f "$STANDALONE_ENV" ] && mv "$STANDALONE_ENV" "$BAK1"
[ -f "$ROOT_ENV" ] && mv "$ROOT_ENV" "$BAK2"
(HOSTNAME=127.0.0.1 PORT=3005 NODE_ENV=production node .next/standalone/server.js > /tmp/ff1.log 2>&1 &)
sleep 5
echo "--- HTTP response (expect non-200 or connection refused) ---"
curl -s -o /dev/null -w "HTTP %{http_code}\n" -m 5 http://127.0.0.1:3005/api/users 2>&1 || echo "(connection failed - server crashed, GOOD)"
echo "--- log (expect FATAL refusal) ---"
grep -E "\[db\]|FATAL|production started without" /tmp/ff1.log | head -5
pkill -f "node .next/standalone/server.js" 2>/dev/null
sleep 1
# restore env files for test 2
[ -f "$BAK1" ] && mv "$BAK1" "$STANDALONE_ENV" 2>/dev/null
[ -f "$BAK2" ] && mv "$BAK2" "$ROOT_ENV" 2>/dev/null

echo ""
echo "=== TEST 2: production + WITH Turso (.env.local present) -> MUST connect (69 users) ==="
(HOSTNAME=127.0.0.1 PORT=3006 NODE_ENV=production node .next/standalone/server.js > /tmp/ff2.log 2>&1 &)
sleep 6
echo "--- /api/users (expect 69) ---"
curl -s -m 10 http://127.0.0.1:3006/api/users 2>&1 | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{const j=JSON.parse(d);console.log('users:', Array.isArray(j)?j.length:'not-array')}catch(e){console.log('parse-fail:', d.slice(0,80))}})"
echo "--- log (expect Turso) ---"
grep "\[db\]" /tmp/ff2.log | head -2
pkill -f "node .next/standalone/server.js" 2>/dev/null
echo "done"
