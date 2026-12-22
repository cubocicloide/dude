---
'@cubocicloide/stack-react-fastapi': minor
---

The Azure targets (`--iac azure-aks`, `--iac azure-aca`) settle the MEDIUM misconfigurations trivy 0.77.0 reports on them (#253):

- **Fixed:** the storage account that holds the Terraform state is created with infrastructure encryption (`infrastructure_encryption_enabled = true`, AZU-0061).
- **Accepted** in `security/.trivyignore.yaml`, each with its reason:
  - Queue logging on the state account (AZU-0057): the account uses no queues.
  - A customer-managed key for the state (AZU-0060).
  - On AKS, a private cluster (AZU-0065): `dude iac` reaches the API server from outside the VNet.
  - On AKS, Container Insights (AZU-0040): it is billed per GB ingested. The Deploy page now has a "Cluster logs and monitoring" section on how to turn it on.
  - With `--database postgres`, the server parameters `log_connections`, `log_checkpoints` and connection throttling (AZU-0019, AZU-0024, AZU-0021). They are left at the server's defaults, because a parameter Azure rejects for the server's version fails `dude iac apply`. The entries say how to check one and set it.

In a project that has already run `dude iac bootstrap`, do not add `infrastructure_encryption_enabled` to `iac/terraform/bootstrap/main.tf`. Azure sets it only when an account is created, so Terraform would replace the state account, and the state with it. Such a project keeps reporting AZU-0061, until you accept it in its ignore file. The new ignore entries can be copied as they are.
