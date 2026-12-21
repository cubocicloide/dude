---
'@cubocicloide/stack-react-fastapi': minor
---

Terraform providers and modules on their current majors in the IaC overlays (#219). The IaC runner image installs Terraform 1.17.3 (was 1.10.5).

`aws-eks`: AWS provider 6, Helm and Kubernetes providers 3, and the `terraform-aws-modules` EKS 21, VPC 6, IAM 6 and RDS 7 modules. Terraform 1.11.1 or later is required, for the RDS module's write-only password.

- EKS 21 no longer lets EKS install its default add-ons, so the cluster now declares `coredns`, `kube-proxy` and `vpc-cni` (installed before the nodes) itself; without them the nodes never become Ready.
- EKS 21 lowers the node group's IMDS hop limit to 1: pods that do not use the host network can no longer reach instance metadata. Nothing the scaffold runs needs it (the load balancer controller and external-dns use IRSA, and the controller is given its region and VPC id).
- The IRSA roles use the renamed `iam-role-for-service-accounts` module, keep their exact names (`use_name_prefix = false`), and are read through its `arn` output. Their policies are named after the environment (`<project>-<env>-alb-controller`, `<project>-<env>-external-dns`): left unset, the module would give every environment the same fixed policy name, and a second environment in the account could not create it.
- The RDS master password is passed write-only (`password_wo`), so it is no longer stored in the Terraform state; bump `password_wo_version` to rotate it.
- The Helm releases use the Helm provider 3 syntax: `kubernetes = { … }` in the provider, and one `set = [ … ]` list per release.

`azure-aks` and `azure-aca`: azurerm provider 5; `azure-aks` also Helm and Kubernetes providers 3.

- AKS declares `node_provisioning_profile { mode = "Manual" }`, which azurerm 5 requires; node pools stay the ones the configuration declares.
- The PostgreSQL DNS link uses `private_dns_zone_id`, the database subnet a `service_endpoint` block, and the Container Apps environment `logs_destination = "log-analytics"`, without which azurerm 5 only streams the logs.
- azurerm 5 registers no Azure resource provider on its own: the `iac/README.md` step that registers them is now required on a new subscription, and says so.
