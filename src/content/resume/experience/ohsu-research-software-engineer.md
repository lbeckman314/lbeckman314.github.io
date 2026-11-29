---
title: "Research Software Engineer"
org: "Knight Cancer Institute, Oregon Health & Science University"
orgHref: "https://www.ohsu.edu/knight-cancer-institute"
location: "Portland, OR"
period: "Sep 2022 — Jun 2026"
order: 1
---

# Technical Leadership

- Worked directly with research groups and GA4GH standards partners to turn researcher needs into platform requirements and delivery plans.
- Led design and code review on a 3-person engineering team and mentored 2 junior developers on Go, [Kubernetes](https://kubernetes.io/), and [GA4GH](https://www.ga4gh.org/) standards.
- Lead developer of [Funnel](https://github.com/calypr/funnel) since 2023: owned the architecture, roadmap, and release process, shipping 5+ releases and setting the direction for its storage, compute, and database backends.

# Distributed Systems & Workflow Orchestration

- Developed and maintained Funnel (500+ commits since 2023), an existing Go service that runs genomic tasks across Kubernetes, cloud, and HPC through the [GA4GH Task Execution API](https://github.com/ga4gh/task-execution-schemas); processed ~40 TB of genomic data in production, with 10+ outside groups adopting it. Replaced its manual Kubernetes install with a published [Helm](https://helm.sh/) chart and led its PostgreSQL backend.
- Updated and released [nf-ga4gh](https://github.com/nextflow-io/nf-ga4gh), the official [Nextflow](https://www.nextflow.io/) plugin for running pipelines on TES v1.1 backends: added Nextflow 25.10 support and end-to-end tests, and developed DRS input/output support.
- Partnered with CTDS (University of Chicago) on [Gen3-Workflow](https://github.com/uc-cdis/gen3-workflow), developing Funnel's execution support: shared S3-backed task volumes across nodes (AWS S3 CSI driver) and a gRPC plugin prototype (primary author) that fetches user credentials so the server never stores tokens.

# Cloud Platform & Reliability

- Built and ran the Kubernetes platform (Helm, [Terraform](https://www.terraform.io/), kubeadm) for the lab's data commons and analysis services across [AWS](https://aws.amazon.com/), [Azure](https://azure.microsoft.com/), and [OpenStack](https://www.openstack.org/).
- Built the CI/CD pipelines, automated provisioning, and Postgres/Elasticsearch backup, restore, and migration procedures, cutting deploy time by 30%.
- Added monitoring, alerting, and status dashboards for production services, maintaining 99.9% uptime.
