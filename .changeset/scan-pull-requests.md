---
'@cubocicloide/stack-react-fastapi': minor
'@cubocicloide/stack-react-django': minor
'@cubocicloide/stack-fastmcp': minor
'@cubocicloide/stack-tauri': minor
---

The security scan that `--ci` scaffolds runs on every pull (merge) request too, on the
code and the dependencies: a new finding at HIGH or above fails it. The production images
stay on the schedule (`SCAN_IMAGES_AS=none` in `security/scan-all.sh` leaves them out).
What a scan found is in the run's summary page on GitHub, and behind a link in the merge
request on GitLab; on Bitbucket it ends the step's log.
