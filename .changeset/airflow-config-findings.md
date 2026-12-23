---
'@cubocicloide/stack-airflow': patch
---

Fix or accept, with the reason, the CRITICAL and HIGH configuration findings of a scaffold with `--iac aws-ecs` (#281), as fastmcp did:

- The load balancer drops invalid header fields, and its egress stays inside the VPC. The database's security group has no egress rule: it never opens a connection.
- The ECR repository is immutable. `dude iac push` and `ship` now tag uncommitted work `<sha>-dirty-<hash>`, so each working-tree state gets its own tag. Pushing a tag that already exists stops before the build and says what to do: commit, `dude iac ship` under another tag, or deploy the tag already pushed. Projects scaffolded earlier keep their mutable repository, because `dude upgrade` does not rewrite files, and push to it as before.
- Accepted, each with its reason in `security/.trivyignore.yaml` (now a template, with these entries only with `--iac aws-ecs`): the public load balancer (its statement warns that `allowed_cidrs` defaults to anywhere), plain HTTP until a domain is set, the tasks' egress to the internet and their public subnets, S3-managed encryption of the state and task-logs buckets, and root in the IaC runner.

DS-0002 on the two Airflow Dockerfiles was already resolved by #282.
