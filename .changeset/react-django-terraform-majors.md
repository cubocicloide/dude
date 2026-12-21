---
'@cubocicloide/stack-react-django': patch
---

`--iac aws-ecs` on the AWS provider 6 (#219): `~> 6.0` in the environment configuration and in `bootstrap/`. The configuration needed no change for it. The IaC runner image installs Terraform 1.17.3 (was 1.10.5).
