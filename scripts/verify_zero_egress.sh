#!/usr/bin/env bash
# ScopeRivet (Codegeist 2026) — Static Zero-Egress, Free-Tier & UX Redline Audit Script
# Owner: 品保資安 (QA & Security Risk Director)
# Usage:
#   bash scripts/verify_zero_egress.sh [TARGET_DIR]
# Exit Codes:
#   0 = All checks PASSED
#   1 = One or more redline violations detected (or missing manifest)

set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEFAULT_TARGET_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
TARGET_DIR="${1:-$DEFAULT_TARGET_DIR}"

if [ ! -d "$TARGET_DIR" ]; then
  echo "[FAIL] Target directory does not exist: $TARGET_DIR" >&2
  exit 1
fi

TARGET_DIR="$(cd "$TARGET_DIR" && pwd)"
FAILURES=0

pass() {
  printf '[PASS] %s\n' "$1"
}

fail() {
  printf '[FAIL] %s\n' "$1" >&2
  FAILURES=$((FAILURES + 1))
}

info() {
  printf '[INFO] %s\n' "$1"
}

echo "============================================================"
echo "ScopeRivet Zero-Egress & Compliance Static Audit"
echo "Target: $TARGET_DIR"
echo "============================================================"

# Collect manifest files at project root
MANIFEST_FILES=()
for mf in "$TARGET_DIR"/manifest.yml "$TARGET_DIR"/manifest.yaml "$TARGET_DIR"/manifest.*.yml "$TARGET_DIR"/manifest.*.yaml; do
  if [ -f "$mf" ]; then
    MANIFEST_FILES+=("$mf")
  fi
done

# Collect source files under src/ (excluding node_modules, dist, build, .git)
SRC_FILES=()
if [ -d "$TARGET_DIR/src" ]; then
  while IFS= read -r -d '' f; do
    SRC_FILES+=("$f")
  done < <(find "$TARGET_DIR/src" \
    \( -name node_modules -o -name dist -o -name build -o -name .git \) -prune -o \
    -type f \( -name '*.ts' -o -name '*.tsx' -o -name '*.js' -o -name '*.jsx' -o -name '*.mjs' -o -name '*.cjs' -o -name '*.json' -o -name '*.css' \) \
    -print0 2>/dev/null)
fi

# Collect dependency manifests
PKG_FILES=()
for pf in "$TARGET_DIR/package.json" "$TARGET_DIR/package-lock.json"; do
  if [ -f "$pf" ]; then
    PKG_FILES+=("$pf")
  fi
done

# ------------------------------------------------------------
# Check 1: Manifest presence & app.rovo.tag == "scrivet" (<= 8 chars)
# ------------------------------------------------------------
if [ "${#MANIFEST_FILES[@]}" -eq 0 ]; then
  fail "Check 1 (Manifest & Rovo Tag): No manifest*.yml found in $TARGET_DIR (Fail-Closed)."
else
  ROVO_TAG_OK=1
  for mf in "${MANIFEST_FILES[@]}"; do
    # Verify app.rovo.tag via portable awk/python3 fallback
    TAG_RESULT="$(awk '
      /^[[:space:]]*#/ { next }
      /^app:[[:space:]]*$/ { in_app=1; in_rovo=0; next }
      /^[^[:space:]]/ && !/^app:/ { in_app=0; in_rovo=0 }
      in_app && /^[[:space:]]+rovo:[[:space:]]*$/ { in_rovo=1; next }
      in_app && in_rovo && /^[[:space:]]+tag:[[:space:]]*/ {
        val=$0
        sub(/^[[:space:]]+tag:[[:space:]]*/, "", val)
        sub(/[[:space:]]*#.*/, "", val)
        gsub(/^["\x27]|["\x27]$/, "", val)
        gsub(/[[:space:]]+$/, "", val)
        print val
      }
      in_app && /^[[:space:]]{2}[a-zA-Z0-9_-]+:/ && !/^[[:space:]]+rovo:/ { in_rovo=0 }
    ' "$mf")"

    # Also catch inline dotted notation app.rovo.tag if ever used
    if [ -z "$TAG_RESULT" ]; then
      TAG_RESULT="$(grep -E '^[[:space:]]*app\.rovo\.tag[[:space:]]*:' "$mf" | sed -E 's/.*:[[:space:]]*//; s/[[:space:]]*#.*//; s/^["'"'"']|["'"'"']$//g' | tr -d '[:space:]' || true)"
    fi

    if [ -z "$TAG_RESULT" ]; then
      fail "Check 1 (Rovo Tag): Missing app.rovo.tag in $(basename "$mf") (must be 'scrivet')."
      ROVO_TAG_OK=0
    elif [ "$TAG_RESULT" != "scrivet" ]; then
      fail "Check 1 (Rovo Tag): Invalid app.rovo.tag='$TAG_RESULT' in $(basename "$mf") (must be exactly 'scrivet')."
      ROVO_TAG_OK=0
    fi
  done
  if [ "$ROVO_TAG_OK" -eq 1 ]; then
    pass "Check 1 (Rovo Tag): All ${#MANIFEST_FILES[@]} manifest file(s) declare app.rovo.tag = scrivet."
  fi
fi

# ------------------------------------------------------------
# Check 2: Forbidden app.licensing (100% Free Marketplace redline)
# ------------------------------------------------------------
LICENSING_HITS=""
if [ "${#MANIFEST_FILES[@]}" -gt 0 ]; then
  LICENSING_HITS="$(grep -En '^[[:space:]]*(app\.)?licensing[[:space:]]*:' "${MANIFEST_FILES[@]}" 2>/dev/null || true)"
fi
if [ "${#SRC_FILES[@]}" -gt 0 ]; then
  SRC_LIC_HITS="$(grep -En 'app\.licensing' "${SRC_FILES[@]}" 2>/dev/null || true)"
  if [ -n "$SRC_LIC_HITS" ]; then
    LICENSING_HITS="${LICENSING_HITS}${LICENSING_HITS:+$'\n'}${SRC_LIC_HITS}"
  fi
fi

if [ -n "$LICENSING_HITS" ]; then
  fail "Check 2 (No app.licensing): Forbidden licensing config/reference detected:"
  printf '%s\n' "$LICENSING_HITS" >&2
else
  pass "Check 2 (No app.licensing): Zero licensing declarations found."
fi

# ------------------------------------------------------------
# Check 3: Forbidden external.fetch / permissions.external (Zero Egress)
# ------------------------------------------------------------
EXT_HITS=""
if [ "${#MANIFEST_FILES[@]}" -gt 0 ]; then
  EXT_HITS="$(grep -En 'external\.fetch|^[[:space:]]*external[[:space:]]*:' "${MANIFEST_FILES[@]}" 2>/dev/null || true)"
fi
if [ "${#SRC_FILES[@]}" -gt 0 ]; then
  SRC_EXT_HITS="$(grep -En 'permissions\.external|external\.fetch' "${SRC_FILES[@]}" 2>/dev/null || true)"
  if [ -n "$SRC_EXT_HITS" ]; then
    EXT_HITS="${EXT_HITS}${EXT_HITS:+$'\n'}${SRC_EXT_HITS}"
  fi
fi

if [ -n "$EXT_HITS" ]; then
  fail "Check 3 (No external.fetch): Forbidden external egress permission detected:"
  printf '%s\n' "$EXT_HITS" >&2
else
  pass "Check 3 (No external.fetch): Zero external egress permissions declared."
fi

# ------------------------------------------------------------
# Check 4: Forbidden @forge/llm dependency or import
# ------------------------------------------------------------
LLM_FILES=()
[ "${#MANIFEST_FILES[@]}" -gt 0 ] && LLM_FILES+=("${MANIFEST_FILES[@]}")
[ "${#PKG_FILES[@]}" -gt 0 ] && LLM_FILES+=("${PKG_FILES[@]}")
[ "${#SRC_FILES[@]}" -gt 0 ] && LLM_FILES+=("${SRC_FILES[@]}")

LLM_HITS=""
if [ "${#LLM_FILES[@]}" -gt 0 ]; then
  LLM_HITS="$(grep -En '@forge/llm' "${LLM_FILES[@]}" 2>/dev/null || true)"
fi

if [ -n "$LLM_HITS" ]; then
  fail "Check 4 (No @forge/llm): Forbidden @forge/llm reference detected:"
  printf '%s\n' "$LLM_HITS" >&2
else
  pass "Check 4 (No @forge/llm): Zero @forge/llm dependencies or imports found."
fi

# ------------------------------------------------------------
# Check 5: Forbidden external HTTP calls (fetch(, api.fetch(, axios, node-fetch, got, undici)
# ------------------------------------------------------------
HTTP_HITS=""
if [ "${#SRC_FILES[@]}" -gt 0 ]; then
  HTTP_HITS="$(grep -En '(^|[^A-Za-z0-9_])(fetch[[:space:]]*\(|axios([^A-Za-z0-9_]|$))|(window|globalThis|api)\.fetch[[:space:]]*\(|from[[:space:]]+["'"'"'](axios|node-fetch|got|undici|superagent)["'"'"']|require\([[:space:]]*["'"'"'](axios|node-fetch|got|undici|superagent)["'"'"']' "${SRC_FILES[@]}" 2>/dev/null || true)"
fi
if [ -f "$TARGET_DIR/package.json" ]; then
  PKG_HTTP_HITS="$(grep -En '"(axios|node-fetch|got|undici|superagent)"[[:space:]]*:' "$TARGET_DIR/package.json" 2>/dev/null || true)"
  if [ -n "$PKG_HTTP_HITS" ]; then
    HTTP_HITS="${HTTP_HITS}${HTTP_HITS:+$'\n'}${PKG_HTTP_HITS}"
  fi
fi

if [ -n "$HTTP_HITS" ]; then
  fail "Check 5 (No External HTTP Calls): Forbidden fetch()/axios/HTTP client usage detected:"
  printf '%s\n' "$HTTP_HITS" >&2
else
  pass "Check 5 (No External HTTP Calls): Zero fetch()/axios external HTTP calls found."
fi

# ------------------------------------------------------------
# Check 6: Forbidden Purple / Legacy UI Kit appearances (discovery / new)
# ------------------------------------------------------------
PURPLE_HITS=""
if [ "${#SRC_FILES[@]}" -gt 0 ]; then
  PURPLE_HITS="$(grep -En 'appearance[[:space:]]*=[[:space:]]*[{[:space:]]*["'"'"'](discovery|new)["'"'"']|appearance[[:space:]]*:[[:space:]]*["'"'"'](discovery|new)["'"'"']' "${SRC_FILES[@]}" 2>/dev/null || true)"
fi

if [ -n "$PURPLE_HITS" ]; then
  fail "Check 6 (No Purple appearance): Forbidden appearance=\"discovery\" or appearance=\"new\" detected:"
  printf '%s\n' "$PURPLE_HITS" >&2
else
  pass "Check 6 (No Purple appearance): Zero appearance=\"discovery\"/\"new\" usages found."
fi

# ------------------------------------------------------------
# Check 7: Dual App ID Isolation (manifest.app-a.yml vs manifest.app-b.yml)
# ------------------------------------------------------------
APP_A="$TARGET_DIR/manifest.app-a.yml"
APP_B="$TARGET_DIR/manifest.app-b.yml"
if [ -f "$APP_A" ] && [ -f "$APP_B" ]; then
  extract_app_id() {
    awk '
      /^[[:space:]]*#/ { next }
      /^app:[[:space:]]*$/ { in_app=1; next }
      /^[^[:space:]]/ && !/^app:/ { in_app=0 }
      in_app && /^[[:space:]]+id:[[:space:]]*/ {
        val=$0
        sub(/^[[:space:]]+id:[[:space:]]*/, "", val)
        sub(/[[:space:]]*#.*/, "", val)
        gsub(/^["\x27]|["\x27]$/, "", val)
        gsub(/[[:space:]]+$/, "", val)
        print val
        exit
      }
    ' "$1"
  }
  ID_A="$(extract_app_id "$APP_A")"
  ID_B="$(extract_app_id "$APP_B")"
  if [ -z "$ID_A" ] || [ -z "$ID_B" ]; then
    fail "Check 7 (Dual App ID Isolation): Missing app.id in manifest.app-a.yml ('$ID_A') or manifest.app-b.yml ('$ID_B')."
  elif [ "$ID_A" = "$ID_B" ]; then
    fail "Check 7 (Dual App ID Isolation): manifest.app-a.yml and manifest.app-b.yml share identical app.id ('$ID_A')."
  else
    pass "Check 7 (Dual App ID Isolation): App A and App B use distinct app.id values."
  fi
else
  info "Check 7 (Dual App ID Isolation): Skipped (manifest.app-a.yml and manifest.app-b.yml not both present yet)."
fi

# ------------------------------------------------------------
# Summary
# ------------------------------------------------------------
echo "============================================================"
if [ "$FAILURES" -gt 0 ]; then
  printf 'RESULT: FAIL (%d violation(s) detected)\n' "$FAILURES" >&2
  exit 1
else
  echo "RESULT: PASS (Zero Egress, 100% Free, Rovo tag & UX redlines verified)"
  exit 0
fi
