#!/usr/bin/env bash
# Scaffolds one combination of a stack from this checkout and checks what it generates:
#   1. `dude init` with the given flags, into a temporary directory;
#   2. lockfiles (uv lock, pnpm install --lockfile-only in each project directory, the
#      root included when it is a pnpm project; cargo generate-lockfile for each Rust
#      crate), so the checks see resolved versions;
#   3. Renovate, lookup only (--platform=local): the updates the templates should take;
#   4. `dude security scan` on the code and dependencies, then on each production image.
# Then collect.mjs writes <out-dir>/result.json, every item traced to its template file.
#
#   scripts/template-health/scan.sh <stack> <label> "<overlays>" <out-dir> <init flags…>
#
# <overlays> are the overlays the flags apply, in order (base first): a generated file
# is traced to the last of them that holds it. Needs Docker, uv, pnpm, cargo (for a
# stack that generates a Rust crate) and a built CLI and stack
# (pnpm --filter @cubocicloide/dude --filter @cubocicloide/stack-<stack> build).
# RENOVATE_GITHUB_COM_TOKEN, when set, lets Renovate look up GitHub-hosted versions
# (actions, the Terraform CLI) without hitting the anonymous rate limit.
set -euo pipefail

if [ $# -lt 4 ]; then
  sed -n '2,/^set /p' "$0" | sed '$d; s/^# \{0,1\}//'
  exit 2
fi

stack=$1
label=$2
overlays=$3
out=$4
shift 4
flags="$*"

repo=$(cd "$(dirname "$0")/../.." && pwd)
renovate_image=${RENOVATE_IMAGE:-ghcr.io/renovatebot/renovate:45}
work=$(mktemp -d)
project="$work/project"
images=()
cleanup() {
  [ ${#images[@]} -eq 0 ] || docker image rm -f "${images[@]}" > /dev/null 2>&1 || true
  rm -rf "$work" 2> /dev/null || true
}
trap cleanup EXIT

mkdir -p "$out"
out=$(cd "$out" && pwd)

dude=(node "$repo/packages/dude/bin/dude.mjs")

# `dude security scan` exits 1 on findings, which is what this check reports, and 2
# when a scanner left no report, which must fail it. A crash of the CLI exits 1 too:
# the previous report is removed first, so a crashed scan leaves no findings.json to
# copy and fails here instead of passing off the previous scan's report as its own.
scan() {
  local name=$1
  shift
  local status=0
  local latest="$project/private/sast-reports/latest"
  rm -rf "$latest"
  (cd "$project" && "$@") > "$out/$name.log" 2>&1 || status=$?
  if [ "$status" -gt 1 ]; then
    cat "$out/$name.log" >&2
    echo "[template-health] $name: the scan did not complete (exit $status)" >&2
    exit "$status"
  fi
  if [ ! -f "$latest/findings.json" ]; then
    cat "$out/$name.log" >&2
    echo "[template-health] $name: no findings.json (exit $status)" >&2
    exit 2
  fi
  cp "$latest/findings.json" "$out/$name.json"
}

echo "[template-health] $stack ($label): dude init $flags"
# shellcheck disable=SC2086 # $flags is a list of flags
"${dude[@]}" init --stack "$repo/stacks/$stack" --yes $flags "$project" > "$out/init.log" 2>&1 \
  || { cat "$out/init.log" >&2; exit 1; }

# Every top-level directory of the scaffold that is a Python or Node project
# (backend/, frontend/, e2e/ on the React stacks; fastmcp/ on fastmcp; airflow/ on
# airflow, a requirements.txt of pinned packages with no lockfile), and the root
# when it is a pnpm project of its own: a pnpm-workspace.yaml next to its
# package.json (react-native-firebase, tauri). On the other stacks the root
# package.json only pins dude itself. Each top-level Rust crate (tauri's src-tauri/)
# gets its Cargo.lock, which Cargo would otherwise write on the first build.
echo "[template-health] lockfiles"
python_projects=0
for manifest in "$project"/*/pyproject.toml; do
  [ -f "$manifest" ] || continue
  python_projects=$((python_projects + 1))
  (cd "$(dirname "$manifest")" && uv lock --quiet)
done
for manifest in "$project"/*/requirements.txt; do
  [ -f "$manifest" ] || continue
  python_projects=$((python_projects + 1))
done
node_manifests=("$project"/*/package.json)
[ -f "$project/pnpm-workspace.yaml" ] && node_manifests+=("$project/package.json")
for manifest in "${node_manifests[@]}"; do
  [ -f "$manifest" ] || continue
  (cd "$(dirname "$manifest")" && pnpm install --lockfile-only --silent)
done
for manifest in "$project"/*/Cargo.toml; do
  [ -f "$manifest" ] || continue
  (cd "$(dirname "$manifest")" && cargo generate-lockfile --quiet)
done

echo "[template-health] Renovate ($renovate_image)"
docker run --rm \
  -v "$project:/usr/src/app" -w /usr/src/app \
  -e LOG_LEVEL=debug -e LOG_FORMAT=json \
  -e RENOVATE_REQUIRE_CONFIG=ignored -e RENOVATE_ONBOARDING=false \
  -e RENOVATE_GITHUB_COM_TOKEN \
  "$renovate_image" renovate --platform=local > "$out/renovate.log"

# bandit reads Python: a stack whose scaffold has no Python project
# (react-native-firebase) ships no bandit adapter, and would refuse the name.
scanners=semgrep,trivy-fs
[ "$python_projects" -eq 0 ] || scanners=bandit,$scanners
echo "[template-health] security scan: code and dependencies ($scanners)"
scan code "${dude[@]}" security scan --only "$scanners"

# Each production image is <service>/Dockerfile.prod, built with <service>/ as its
# context, as the stacks' `dude iac build` does.
image_args=()
for file in "$project"/*/Dockerfile.prod; do
  [ -f "$file" ] || continue
  service=$(basename "$(dirname "$file")")
  dockerfile="$service/Dockerfile.prod"
  image="template-health-$stack-$label-$service:scan"
  echo "[template-health] security scan: $dockerfile"
  docker build -q -f "$project/$dockerfile" -t "$image" "$project/$service" > /dev/null
  images+=("$image")
  scan "image-$service" env TRIVY_TARGET_IMAGE="$image" "${dude[@]}" security scan --only trivy-image
  image_args+=(--image "$dockerfile=$out/image-$service.json")
done

node "$repo/scripts/template-health/collect.mjs" \
  --stack "$stack" --label "$label" --flags="$flags" --overlays "$overlays" \
  --renovate "$out/renovate.log" --code "$out/code.json" ${image_args[@]+"${image_args[@]}"} \
  --out "$out/result.json"
