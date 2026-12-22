---
'@cubocicloide/stack-react-fastapi': minor
---

`dude security scan` runs trivy 0.77.0 instead of 0.52.2 (#250). 0.52.2 read no `uv.lock`, so trivy-fs never reported a vulnerable Python dependency: on a scaffold, 0.77.0 reads the lockfile and its packages, and a CVE in a pinned package is reported like any other.

trivy 0.77.0 names misconfigurations differently: `AVD-AWS-0053` is now `AWS-0053`, `DS002` is `DS-0002`. The scaffolded `security/.trivyignore.yaml` and the comments that cite a rule use the new IDs. trivy still matches the old ones, so an existing project's ignore file keeps working. Its `security/baseline.json` does not: a misconfiguration accepted under an old ID comes back as new, and the old entry as resolved. After upgrading the stack, run `dude security scan`, check that the new findings are the accepted ones, and run `dude security accept`.

The first scan downloads the vulnerability database again.

On the Azure targets (`--iac azure-aks`, `--iac azure-aca`), trivy 0.77.0 also reports AZU-0012 (CRITICAL): the storage account holding the Terraform state accepts connections from any network. The scaffold records it as accepted in `security/.trivyignore.yaml`: `dude iac` and Terraform reach the state from wherever they run (your machine, CI), addresses that cannot be known when the project is scaffolded. The entry says how to restrict the account. The MEDIUM and LOW Azure findings 0.77.0 adds stay reported, below the failure threshold.
