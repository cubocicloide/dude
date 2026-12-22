---
'@cubocicloide/stack-react-django': patch
---

`--iac aws-ecs` now implies `--database postgres`. The infrastructure always runs PostgreSQL on RDS, but a project scaffolded without `--database postgres` shipped no PostgreSQL driver, so its backend failed at start in ECS. `dude init` now enables PostgreSQL with `--iac aws-ecs`, says so, and records it in `dude.json`: local development runs the same database as production. The deploy docs explain the relation.
