---
'@cubocicloide/stack-react-django': minor
---

Fix or accept, with the reason, the CRITICAL and HIGH configuration findings of the scaffold (#215):

- `dude security scan` reads `security/.trivyignore.yaml`, skips `.terraform/` and excludes downloaded Terraform modules, as on react-fastapi. The scaffold ships the file, with a statement for each finding accepted by design: the development images and the IaC runner running as root; with `--iac aws-ecs`, the public load balancer, plain HTTP until a domain is set, tasks in public subnets reaching AWS without a NAT gateway, and S3-managed rather than KMS keys.
- `--iac aws-ecs`: RDS storage is encrypted; the media bucket has explicit server-side encryption; the load balancer drops invalid header fields; its egress stays inside the VPC, and the database and Redis security groups have none.
- The frontend production image runs `nginxinc/nginx-unprivileged` on port 8080 instead of nginx as root on port 80; the ECS task, target group and security group follow.
- The ECR repositories are created with immutable tags. `dude iac push` and `ship` tag uncommitted work `-dirty-<hash>` (a digest of the changes) instead of `-dirty`, so each state gets its own tag, and stop with advice when the tag is already in an immutable repository. Repositories from an earlier bootstrap stay mutable and keep accepting overwrites.
