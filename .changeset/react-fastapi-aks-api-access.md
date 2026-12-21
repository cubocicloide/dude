---
'@cubocicloide/stack-react-fastapi': patch
---

`--iac azure-aks` (#215): Kubernetes RBAC is stated explicitly on the cluster, and a new `api_authorized_ip_ranges` variable restricts which addresses reach the API server. It is empty by default — the addresses `dude iac` and Terraform run from are not known at scaffold time — so the open API server is recorded in `security/.trivyignore.yaml` with that reason, and the Deploy page says how to close it.
