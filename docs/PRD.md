# PRD — MF ServiceDesk v1.0
Status: planned. Product owner: MF Tecnologia e Sistemas. Academic module: Computação em Nuvem + Qualidade de Software (UNIFEOB). Beneficiary confirmed by student; signed documentation pending.

## Problem and objective
Validate whether dispersed requests make support hard to track. Centralize tickets, priorities, status and indicators; demonstrate a secure cloud-hosted solution with DevOps and quality practices. Do not present hypotheses as company findings.

## Personas and permissions
Administrator manages clients and tickets; SUPPORT reads clients and manages tickets; both read dashboard. Client is an indirect beneficiary, without credentials. No public registration.

## MoSCoW
Must: auth/RBAC, customer core CRUD without physical delete, ticket lifecycle, dashboard counters, cloud, security, testing, CI/CD and monitoring. Should: search/filter/pagination, UI refinement, OpenAPI documentation; Could: extra charts and dark mode; Won't: AI, SaaS billing, messaging, mobile, multi-tenancy, attachments, real-time chat. Dashboard rate/average planned; simple counters are contingency only. Basic RBAC is P0 (resolves ambiguity in earlier prioritization).

## Success measures
Measured during demonstration: critical tests passed, coverage of business logic target 80%, p95 target 500ms under controlled 20 VU test; real cloud accessibility and monitoring; actual evidence and user feedback. No SLA guarantee.

## User journey
Login → create active client as ADMIN → register request → OPEN → IN_PROGRESS → RESOLVED → verify dashboard → reopen if necessary. SUPPORT can execute ticket journey, not client mutations.

## Scope and context
Three tables, 15 endpoints, five screens, 14 specs, 8 epics, 32 cards. Single tenant, no external integrations needed. ODS 9. Academic deadline per material 30 Nov 2026, verify AVA.
