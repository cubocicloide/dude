---
'@cubocicloide/stack-airflow': patch
---

Generated projects ship fewer known vulnerabilities in their Airflow image (#280):

- Both Dockerfiles (`airflow/Dockerfile`, and `airflow/Dockerfile.prod` with `--iac aws-ecs`) run `apt-get upgrade` as root, then switch back to the official image's `airflow` user. The image gets the Debian package fixes released after upstream built it: on `apache/airflow:3.4.1` this clears every OS vulnerability that has a fixed version (`linux-libc-dev`, `login.defs`, `passwd`, `sudo` among the HIGH ones).
- `authlib` 1.10.0 for the Entra ID sign-on, newer than the 3.4.1 constraints file's 1.9.11 and within what flask-appbuilder accepts.
- `security/.trivyignore.yaml` accepts two setuptools advisories for version 70.3.0 only: that is the copy pip vendors, which holds only `pkg_resources`, not the code the advisories are about.

Still reported, waiting for upstream: the Java libraries bundled in `ray`'s `ray_dist.jar` (the latest `ray` still ships them), and the `rsa` crate compiled into the image's `uv` binary (uv has not moved to the fixed 0.10 yet).

In an existing project, add the `apt-get upgrade` step and `USER airflow` to both Dockerfiles, bump `authlib` in `airflow/requirements.txt` if the project uses Entra ID, copy the two setuptools entries into `security/.trivyignore.yaml`, then `dude up --build`.
