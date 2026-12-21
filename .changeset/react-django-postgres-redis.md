---
'@cubocicloide/stack-react-django': patch
---

PostgreSQL 19 and Redis 8 in scaffolded projects (#218): `docker-compose.yml` and the pull-request pipelines of the three `--ci` providers.

- The `postgres` service in `docker-compose.yml` mounts its volume at `/var/lib/postgresql`: from PostgreSQL 18 the image keeps its data in `/var/lib/postgresql/<major>/docker`, and it refuses to start when a volume is mounted at the old `/var/lib/postgresql/data`. A project that moves its own compose file to a new major also needs `pg_upgrade` or a dump and restore.
- `--iac aws-ecs` creates RDS on PostgreSQL 18 (was 16), the newest RDS offers; PostgreSQL 19 is still in the RDS preview environment. ElastiCache stays on Redis 7.1, the last Redis OSS version it offers.
