---
'@cubocicloide/stack-airflow': patch
---

airflow: PostgreSQL 18 for the metadata database (#270), the newest major Airflow 3.4 supports (14 to 18). The local `postgres` service in `docker-compose.yml` runs `postgres:18-alpine` (was 16) and mounts its volume at `/var/lib/postgresql`: from PostgreSQL 18 the image keeps its data in `/var/lib/postgresql/<major>/docker`, and it refuses to start when a volume is mounted at the old `/var/lib/postgresql/data`. A project that moves its own compose file to a new major also needs `pg_upgrade` or a dump and restore. `--iac aws-ecs` creates RDS on PostgreSQL 18 (was 16).
