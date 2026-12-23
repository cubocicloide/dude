---
'@cubocicloide/stack-airflow': patch
---

airflow: generated projects build on Apache Airflow 3.4.1 (was 3.1.0, with 3 CRITICAL advisories) in both the dev and the production image. `requirements.txt` pins `authlib` 1.9.11 with `--sso entra-id` (was 1.3.2, 2 CRITICAL advisories), the version the 3.4.1 constraints file pins, and `pytest` 9.2.0 (#269). The DAG integrity suite's `conftest.py` imports `DagBag` from `airflow.dag_processing.dagbag` and no longer passes `include_examples`, which Airflow 3.4 removed. The Dockerfile comment points to the constraints file for Python 3.13, the default of the 3.4.1 image.
