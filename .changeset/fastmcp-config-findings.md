---
'@cubocicloide/stack-fastmcp': patch
---

Fix or accept, with the reason, the CRITICAL and HIGH configuration findings of a scaffold with `--iac aws-ecs` (#242):

- `dude security scan` reads `security/.trivyignore.yaml`, now shipped in the template, for findings that are correct by design. trivy-fs also skips `.terraform` and excludes downloaded Terraform modules, as on the React stacks.
- The load balancer drops invalid header fields, and its egress stays inside the VPC.
- The ECR repository is immutable. `dude iac push` and `ship` now tag uncommitted work `<sha>-dirty-<hash>`, so each working-tree state gets its own tag. Pushing a tag that already exists stops before the build and says what to do (commit, `dude iac ship` under another tag, or deploy the tag already pushed). Projects scaffolded earlier keep their mutable repository, because `dude upgrade` does not rewrite files, and push to it as before.
- Accepted, each with its reason in the ignore file: the public load balancer (its statement warns that the scaffolded server has no authentication and that `allowed_cidrs` must be restricted, or auth added, before real use), plain HTTP until a domain is set, the tasks' egress to the internet and their public subnets, S3-managed encryption of the state bucket, and root in the development image and the IaC runner.
