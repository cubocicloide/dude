---
'@cubocicloide/stack-react-fastapi': patch
---

PostgreSQL 19 and Redis 8 in scaffolded projects (#218): `docker-compose.yml`, the pull-request pipelines of the three `--ci` providers, the in-cluster Redis of the `aws-eks` and `azure-aks` Helm charts, and the Redis container of `azure-aca`.

- The `postgres` service in `docker-compose.yml` mounts its volume at `/var/lib/postgresql`: from PostgreSQL 18 the image keeps its data in `/var/lib/postgresql/<major>/docker`, and it refuses to start when a volume is mounted at the old `/var/lib/postgresql/data`. A project that moves its own compose file to a new major also needs `pg_upgrade` or a dump and restore.
- Managed PostgreSQL on 18: RDS for `aws-eks` (was 17), where PostgreSQL 19 is still in preview, and Azure Database for PostgreSQL for `azure-aks` and `azure-aca` (was 16), where the `azurerm` provider does not accept 19 yet.
