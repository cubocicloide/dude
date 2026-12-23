---
'@cubocicloide/stack-airflow': patch
---

airflow: the `--iac aws-ecs` overlay moves to the Terraform AWS provider 6 (`~> 6.0`, in the stack and its bootstrap), and the IaC runner image installs Terraform 1.17.3 (was 1.10.5) (#271), as in the other stacks. None of the arguments that provider 6 removed or changed appear in the configuration.
