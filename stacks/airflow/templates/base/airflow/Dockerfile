# Development image — the official Airflow image plus this project's extra
# Python packages. Every component (api-server, scheduler, dag-processor,
# triggerer, CLI) runs from this one image.
#
# Bump the Airflow version HERE (and run `dude up --build`); keep
# requirements.txt pins compatible — for apache-airflow-providers-* packages
# prefer the versions from the matching constraints file:
#   https://raw.githubusercontent.com/apache/airflow/constraints-<AIRFLOW_VERSION>/constraints-3.13.txt
ARG AIRFLOW_VERSION=3.4.1
FROM apache/airflow:${AIRFLOW_VERSION}

# Debian package fixes released after upstream built the image, which carries
# the packages of its build date. Root only for this step; the image's own
# `airflow` user runs everything else.
USER root
RUN apt-get update \
  && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y \
  && apt-get clean \
  && rm -rf /var/lib/apt/lists/*
USER airflow

# Project packages — pinned in requirements.txt (lint rule AF009).
COPY requirements.txt /requirements.txt
RUN pip install --no-cache-dir -r /requirements.txt
