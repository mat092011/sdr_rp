# Cartesia Self-Hosting on AWS (SageMaker) — Option Analysis

**Date:** 2026-07-27 · **Status:** research / future option · **not decided, not planned for now**
**Relationship:** companion to [cartesia-migration-plan-2026-07-24.md](cartesia-migration-plan-2026-07-24.md).
The migration plan assumes the **hosted Cartesia API**; this doc evaluates the alternative of **running the
Cartesia Sonic model on our own AWS infrastructure** and when that becomes worthwhile.

**Trigger for this doc:** the AWS Marketplace listing
[Sonic 3.5 SageMaker (prodview-h5rfrnvkbnlki)](https://aws.amazon.com/marketplace/pp/prodview-h5rfrnvkbnlki) —
"if we use the model from Amazon, what are the advantages/downsides, does the channel problem remain, and is it
cheaper given our business logic?"

---

## TL;DR

| Question | Answer |
|---|---|
| **What is the AWS listing?** | A **self-hosted SageMaker model package** — Cartesia **Sonic 3.5 (v1.3)** that we deploy on **our own** SageMaker endpoint. Billed for a software fee **+ instance-hours while the endpoint runs** (it runs continuously until deleted). It is **not** the hosted Cartesia API re-billed through AWS. |
| **Does the channel/concurrency problem remain?** | The **artificial 15-cap disappears** (it's a hosted-tier artifact). It is replaced by a **soft cap = our provisioned GPU capacity + autoscale lag** (minutes to add a replica). **Phase E admission control + overflow-to-OpenAI stays valuable** as a safety valve during scale-up lag / capacity ceilings. |
| **Cheaper for our business logic?** | **Only at scale / high utilization.** Self-hosting is a **fixed hourly** cost (paid even when idle) vs the hosted API's **per-minute** cost. It wins once aggregate concurrent load keeps the GPUs busy — the exact regime our target (big teams, many concurrent trainees) trends toward — but **total cost of ownership includes MLOps/on-call**, so early / spiky usage is cheaper on the hosted API. |
| **Recommendation** | **Don't start here.** Ship on the hosted API (migration plan). Self-hosting is a **scale play** or a **GDPR/data-residency** play; the provider seam makes the switch mostly an adapter swap. Consider a **hybrid** (self-host the baseline, burst to hosted/OpenAI). |

---

## 1. What it actually is

- **Self-hosted**, not SaaS-via-AWS. AWS Marketplace SageMaker **model package**: Cartesia **Sonic 3.5, version 1.3**,
  pre-trained, deployed as a **SageMaker real-time endpoint you own and operate**.
- **Billing:** a vendor software fee **plus** SageMaker **instance-hours**. "The endpoint runs continuously until you
  delete it. You're billed for software and SageMaker infrastructure costs while the endpoint runs." → a **fixed
  hourly cost**, independent of whether calls happen.
- **Streaming** is supported (response-streaming endpoint). 40+ languages, accent localization, SSML + volume/speed/
  emotion controls — same Sonic capabilities.
- **Not confirmed in the listing:** voice library size, instant voice **cloning**, and how model **updates** are
  delivered — assume these managed extras are reduced or self-managed vs the hosted API until verified. Deployment
  tooling: `cartesia-ai/cartesia-aws`.

## 2. Does the channel problem remain?

**It transforms, it doesn't vanish.**

- The **hard 15-channel cap is gone** — that ceiling is a property of the hosted API's Scale tier, not the model.
  On our own endpoint, concurrency is bounded by **how many GPU/inference replicas we provision**, which we raise
  with money and SageMaker **autoscaling**.
- The **new constraint** is *provisioned capacity + autoscale lag*: a spike above current capacity queues or fails
  until a new replica warms up (**minutes**). So we either over-provision (cost) or accept latency spikes on bursts.
- **Consequence for the plan:** **Phase E stays relevant** — admission-control-at-start, sticky-per-call engine
  pinning, and **overflow to OpenAI Standard** remain the right design, now as a **safety valve during scale-up
  lag / at the capacity ceiling** rather than against a fixed 15. The "16th caller notices nothing" guarantee still
  holds; only the number behind the cap changes (elastic vs fixed).

**Net:** a hard limit you cannot exceed → a soft limit you raise with spend, plus a capacity-planning problem.

## 3. Advantages vs downsides

| Advantages | Downsides |
|---|---|
| **No tier cap** — concurrency = our GPUs; scales with spend/autoscale | **We run GPU/ML infra 24/7** — billed hourly even when idle |
| **Data residency** — audio + text stay in our AWS account/VPC/region → **closes the GDPR gap** flagged in the migration plan (§3.6) | **Autoscale lag** — burst above capacity → latency/queue until a replica warms (minutes) |
| **Region/latency control** — endpoint in an EU region kills the EU→US hop to the hosted API | **New cloud + cross-cloud** — our stack is Hetzner + Supabase; Hetzner→AWS adds latency + egress cost (or migrate the gateway to AWS) |
| **One shared fleet for all tenants** instead of $299/mo Scale account per tenant | **MLOps burden** — deploy, autoscale, monitor, patch, version-update the model; against CLAUDE.md's "keep infra minimal" |
| **Cheaper per-minute at high utilization** | **Managed extras lost/self-managed** — voice library, instant cloning, managed WS, auto model updates (unconfirmed in the package) |
| **No dependency on Cartesia API rate limits / tier / uptime** | **Different competency + on-call** than the current Bun/Supabase stack; bigger upfront commitment |

## 4. Cost vs our business logic

The whole question is **utilization** — concurrent-minutes served per GPU-hour paid.

- **Hosted API:** ~$0.03/min **+ $299/mo per large tenant** (Scale) + the 15-cap. Cost grows linearly with usage;
  **zero infra ops**.
- **Self-hosted:** a **fixed hourly** endpoint cost, always on. One instance serves many concurrent streams (Sonic
  is an efficient SSM). At high utilization the effective per-minute drops well below $0.03 **and there is no cap**.

**Crossover is our exact target market.** We planned to pay **$299/mo per large tenant**. At, say, 10 tenants ≈
**$3k/mo** in Scale fees alone + overages + a cap on each. One **shared autoscaling fleet** can serve their combined
concurrent load for potentially less and with **no per-tenant cap** → self-hosting gets **more attractive as we grow
into big teams**.

**But total cost of ownership includes engineering/on-call for a GPU service.** While tenants are few and load is
spiky, the hosted API is **cheaper all-in** (idle GPUs + MLOps eat the savings). Self-hosting wins only once
aggregate load keeps the fleet busy.

**Key unknown that sets the crossover:** which instance, and **how many concurrent real-time streams one instance
sustains** (the listing cites `ml.m5.4xlarge` for *batch*; real-time must be measured). This one number decides the
economics → it needs a **sizing test** before any decision.

## 5. Recommendation

1. **Do not start here.** Ship on the **hosted Cartesia API** (migration plan) — zero infra, fast quality/product
   validation. The `synthesizeSpeech` **provider seam** keeps hosted→self-hosted mostly an **adapter swap**
   (SageMaker runtime invoke vs Cartesia WS; `cartesia-ai/cartesia-aws` helps). Phase E admission control still
   applies (against our GPU capacity).
2. **Self-hosting is a scale / compliance play — revisit when any holds:**
   - aggregate concurrent load is high enough that GPU economics beat per-min API **+** per-tenant Scale fees;
   - the cap becomes a real cross-tenant constraint;
   - an **EU-enterprise deal needs data residency (GDPR)** — this can justify self-hosting **before** the cost
     crossover.
3. **Consider a hybrid** (the seam enables it): self-host a fixed **baseline** capacity cheaply, **burst** peaks to
   the hosted Cartesia API or OpenAI Standard. Best cost profile — fixed floor + elastic peak.

## 6. Open items / next step

- **Sizing test** (the gating unknown): deploy the SageMaker endpoint, measure **concurrent real-time streams per
  instance** at acceptable TTFB, and the $/stream-hour → compute the true crossover vs hosted $0.03/min + $299/tenant.
- Confirm the package's **streaming protocol** (does it match the hosted WS, i.e. how big is the adapter delta?),
  and whether **voice cloning / the voice library / model updates** are included.
- Confirm **EU region availability** for the endpoint (GDPR/latency play).
- Revisit alongside the migration plan's [§10 Q1](cartesia-migration-plan-2026-07-24.md) (provisioning model) and
  the [§3.4 concurrency](cartesia-migration-plan-2026-07-24.md) / [Phase E](cartesia-migration-plan-2026-07-24.md).

## 7. Sources (accessed 2026-07-27)

- AWS Marketplace — Sonic 3.5 SageMaker — https://aws.amazon.com/marketplace/pp/prodview-h5rfrnvkbnlki
- Cartesia Sonic 3 on SageMaker JumpStart (announcement) — https://aws.amazon.com/about-aws/whats-new/2026/02/cartesia-sonic-3-on-sagemaker-jumpstart/
- Cartesia AWS deployment tooling — https://github.com/cartesia-ai/cartesia-aws
- SageMaker pricing (instance-hours model) — https://aws.amazon.com/sagemaker/ai/pricing/
