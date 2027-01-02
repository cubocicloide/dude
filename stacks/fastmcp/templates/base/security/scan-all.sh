#!/bin/sh
# The code, the dependencies and the production image, one `dude security scan`
# each. The security scan of the CI (`dude init --ci`) runs it; run it
# locally the same way, from the project root, with the dependencies installed:
#
#   sh security/scan-all.sh
#
# The production image is the one `fastmcp/Dockerfile.prod` builds (the deploy
# image, `--iac aws-ecs`); a project without it scans its code and dependencies only.
#
# Exit status: 0 nothing new; 1 a new finding at HIGH or above; 2 a scan, or an image
# build, that did not complete. Fix a finding, or record in security/.trivyignore.yaml
# why it is accepted. Each scan's report: private/sast-reports/<time>/summary.md.
#
#   DUDE_SECURITY_CACHE_DIR  keep the scanners' caches in this directory rather than in
#                           Docker volumes (the CI sets private/security-cache and
#                           caches it between runs)
#   SCAN_IMAGES_AS=archive   hand each image to trivy as a `docker save` archive under
#                           private/ rather than through the Docker socket, which
#                           Bitbucket Pipelines does not let a container mount
#   SCAN_IMAGES_AS=none     leave the images out: what the CI does on a pull request
set -u

status=0
# Keeps the worst exit status: 2 outranks 1, so an incomplete scan is never hidden.
record() {
  [ "$1" -gt "$status" ] && status=$1
  return 0
}

# The image name: the directory name as Docker accepts it (lowercase, starting with a
# letter or digit), as compose names its images.
project=$(basename "$PWD" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9_-' | sed 's/^[^a-z0-9]*//')
[ -n "$project" ] || project=project

echo "[scan-all] code and dependencies"
pnpm dude security scan --only bandit,semgrep,trivy-fs || record $?

# One service: the loop keeps this script diffable with the other stacks' copies.
# shellcheck disable=SC2043
for service in fastmcp; do
  dockerfile="$service/Dockerfile.prod"
  [ -f "$dockerfile" ] || continue
  [ "${SCAN_IMAGES_AS:-}" = none ] && continue
  image="$project-$service:security-scan"
  echo "[scan-all] $dockerfile"
  # --pull: the newest base image, as a fresh CI runner gets, not a stale local copy.
  if ! docker build -q --pull -f "$dockerfile" -t "$image" "$service" > /dev/null; then
    echo "[scan-all] $dockerfile: the image did not build" >&2
    record 2
    continue
  fi
  target=$image
  if [ "${SCAN_IMAGES_AS:-}" = archive ]; then
    mkdir -p private/security-images
    target="private/security-images/$service.tar"
    if ! docker save -o "$target" "$image"; then
      echo "[scan-all] $image: docker save failed" >&2
      record 2
      continue
    fi
  fi
  TRIVY_TARGET_IMAGE=$target pnpm dude security scan --only trivy-image || record $?
  [ "${SCAN_IMAGES_AS:-}" = archive ] && rm -f "$target"
done

exit "$status"
