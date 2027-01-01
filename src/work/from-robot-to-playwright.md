---
layout: layouts/case-study.njk
title: Two years optimising a framework, then retiring it
shortTitle: From Robot Framework to Playwright
description: Two years optimising a test framework, the diagnosis that four of its limits were structural rather than tunable, and the migration that followed.
outcome: Diagnosed which limits of a heavily optimised Robot Framework suite were structural rather than tunable, then led the migration and retirement that followed.
demos:
  - name: robotframework-dashboard-ui-tests
    url: https://github.com/Libin-Samkutty/robotframework-dashboard-ui-tests
  - name: playwright-web-api-automation-ts
    url: https://github.com/Libin-Samkutty/playwright-web-api-automation-ts
number: 6
order: 6
workOrder: 2
period: May 2022 – Q1 2026
roleAtTime: Associate QA Engineer, then QA Engineer
scope: "The platform's UI, conversational and API automation: built from zero, optimised, migrated, and finally decommissioned."
stack: ["Robot Framework", "pabot", "Playwright", "Botium", "Pytest", "Python", "TypeScript", "Docker", "Jenkins", "GitHub Actions", "Allure"]
mine: The original suites, the flakiness and parallelisation work, the migration decision and cutover, and the retirement of the framework I had built.
notMine: The application and its CI infrastructure are the engineering team's; the company-wide Robot Framework base framework is a separate org-level initiative I co-owned with others until October 2026.
metrics: ["ci_flake_rate", "env_drift_breakages", "docker_setup_time", "robot_pabot_smoke", "robot_pabot_regression", "robot_suite_growth", "robot_ceiling_erosion", "playwright_poc", "ui_scenarios_to_api", "ci_smoke_runtime", "regression_suite_runtime", "playwright_scenarios", "botium_flows", "visual_regression", "robot_retirement_ported", "regression_effort_days", "live_misconfiguration_users"]
tags: ["Framework migration", "CI performance", "Test architecture", "Technical debt", "Playwright"]
datePublished: 2026-08-12
dateModified: 2026-08-12
lastReviewed: 2026-08-12
related:
  - url: /work/contract-testing-pact/
    why: "the fixture layer that absorbed the retired API suite"
  - url: /work/snapshot-testing-nondeterministic-ai/
    why: "testing the conversational layer"
  - url: /writing/threshold-gates-vs-trend-views/
    why: "the trend argument, learned here"
---

## TL;DR

- I built the platform's first UI automation on Robot Framework, then spent two years making it fast: {% metric "robot_pabot_regression" %} on full regression, with a fix for a parallel-worker race condition arriving free in the same change.
- Later that year the same suite sat at {% metric "robot_ceiling_erosion" %}. The optimisation had not failed. It decayed with growth, which is a different and more important fact.
- Four limits turned out to be structural rather than tunable, so I migrated. In Q1 2026 I retired the last corner, {% metric "robot_retirement_ported" %}, after a parallel-run cycle showed zero divergence.

## The problem

In May 2022 the platform had no automated UI coverage, and regression was entirely manual. What manual coverage could not reliably catch showed up directly. A health recommendation was configured in the CMS dashboard's UI layer without a matching update to the backend conversation JSON that actually drove responses. It reached {% metric "live_misconfiguration_users" %} before I caught it by spot-checking, not by any systematic check. It was the largest of three such data-consistency issues I found by hand in about four months, and one of the concrete reasons the next year went into building the suite below rather than staying with manual regression. I built the first UI suite in Robot Framework with a Gherkin-style layer, and the first conversational suite in Botium shortly after: {% metric "botium_flows" %} conversational flows covering multi-turn journeys, intent routing and adversarial inputs through a webhook-simulation connector signed with the same HMAC the production consumer verifies. The effect on release effort: {% metric "regression_effort_days" %}

Both suites worked. Then the problems arrived in order. First flakiness. The month after the Jenkins cutover, a large share of runs failed falsely, because dashboard components became visible in the DOM before their content finished loading, so waiting for visibility was waiting for the wrong event. "Flaky tests" is a symptom description, not a diagnosis. Then environment drift: browser and driver versions on the CI agent and on local machines moved independently and broke CI every month. Containerising with pinned versions stopped that and cut new-machine setup: {% metric "docker_setup_time" %}.

Then runtime.

## Constraints

- **The suite could not stop protecting releases while I worked on it**, and CI capacity on the Jenkins agent was fixed: more parallelism meant using the workers better, not asking for more.
- **I maintained the suite alone.** By late 2023 that made authoring overhead a first-class cost rather than a stylistic complaint.
- **The application was getting harder to test, not easier**, so any framework decision had to be judged against where the product was going.

## Options considered

| Option | Why not |
| --- | --- |
| Add a fifth pabot worker | No further gain. The bottleneck had stopped being worker count. |
| Fix the per-suite login tax, or restructure files to dodge it | The framework re-authenticates per suite file: architecture, not configuration. Restructuring trades a runtime tax for sprawl and erodes again with the next growth. |
| Rewrite on Selenium with pytest, or move to Cypress | Selenium keeps the same debugging gap: no trace-level replay of a CI failure. Cypress had real multi-tab and frame limitations at the time. |
| Accept the ceiling | Defensible if the product were static. It was getting more asynchronous every quarter. |
| *(Q1 2026)* Patch the API suite's dependency conflict, or give it its own base image | A day's work, and the second time in a year this framework needed isolated attention. Both keep framework-specific infrastructure alive for a suite unchanged since 2023. |

## The decision, and the principle behind it

Exhaust optimisation first, then decide whether the framework is still the right one. Treat those as two separate disciplines rather than one continuous effort.

When the numbers came back later that year, my first instinct was that the tuning had been wrong. It had not been. The tuning was correct and the growth ate it, because what it optimised around was structural rather than configurable. **An optimisation that decays with growth is not a fix, it is a loan.**

The other lesson took four years to arrive: **retiring a framework you built is part of owning it, and needs the same evidence bar as shipping one.**

## Implementation

### The optimisation, and why it decayed

The naive parallelisation was a file-level split across four workers. It stopped short, bottlenecked on two oversized suite files no worker count could subdivide. Test-level splitting with longest-running-test-first scheduling got it to {% metric "robot_pabot_smoke" %}.

Full regression needed a different fix. Each suite file authenticated its own browser session, so a four-worker run spent a large fraction of its time logging in. Consolidating to one login per worker took it {% metric "robot_pabot_regression" %}, and removed a session race condition between workers: one of those cases where the performance fix and the correctness fix are the same fix, because both came from the same wrong assumption about session scope.

Then the suite grew: {% metric "robot_suite_growth" %} over the rest of 2023. And the runtimes went back up: {% metric "robot_ceiling_erosion" %}.

The mechanism matters, because "the suite got slower as it got bigger" is the boring version and not what happened. Runtime did not grow in proportion to test count. It grew in proportion to *suite file count*, because each new file bought its own authentication regardless of how many workers were running. The consolidation had made login cost proportional to workers; suite growth made it proportional to files again. The optimisation was correct, and it was defeated along the axis it had not touched.

### The four structural limits

By late 2023 I could name four things tuning would not reach:

- The Gherkin and step-definition authoring overhead, which I was paying alone across a suite that size.
- Flakiness creeping back as the UI grew more asynchronous and AI-driven, after the 2022 wait fix had held it down.
- The parallelisation ceiling, demonstrated twice by measurement rather than assumed.
- The debugging affordances: no trace-level replay of a CI failure, and weaker multi-tab, frame and browser-context isolation.

Only the third was a number. The rest were judgement calls I had to make in front of stakeholders, which is why the proof of concept mattered. I rebuilt the three highest-failure-rate scenarios in Playwright: {% metric "playwright_poc" %}. What secured sign-off was not the timing: it was demonstrating the trace viewer on a failed run, because "I cannot tell you why CI went red" was a cost every stakeholder in that room had personally paid. Three scenarios is a small sample, chosen adversarially; a demonstration for a decision conversation, not a benchmark.

### The cutover

Migration started in March 2024 and ran alongside the existing suite rather than replacing it in one step, so regression confidence never had a gap. Three things did the work.

**Native sharding and a reused login.** Playwright's sharding spread the suite across CI runners, and a reusable `storageState` removed the per-suite login. The decay characteristic that defeated the previous optimisation does not exist in this setup, and that (not raw speed) is the actual argument for the migration.

**Removing work rather than speeding it up.** It turned out {% metric "ui_scenarios_to_api" %} did not need browser-level verification at all. They asserted on data, not on rendering, and had been UI tests only because the UI suite was where tests lived. Some of what looks like a speed gain below is actually work removed from the wrong layer entirely.

**Rebuilding rather than porting.** The suite grew to {% metric "playwright_scenarios" %} scenarios, from new country variants, dashboard modules and a visual regression layer: {% metric "visual_regression" %}, baselines generated in CI only, since cross-OS font rendering makes a locally-generated baseline a trap.

### Retiring the last corner, four years later

By late 2025 the framework's only remaining role was its original API regression suite: stable, unchanged since 2023, causing nobody any trouble. Then an unrelated dependency bump surfaced a transitive conflict with its pinned requirements in the shared Docker base image. I could have fixed that in about a day. I ported the suite instead, because this was the second time in a year that this one framework needed isolated attention while every other tool shared common infrastructure, and fixing the symptom again would only have scheduled the same conversation for the next conflict.

The port was deliberately slow: a three-week proof of concept on the eight highest-traffic cases (hardest cases first, the same discipline as the original migration POC) folded into the shared fixture layer built for [the contract testing work](/work/contract-testing-pact/). Then both suites ran side by side in CI for a full release cycle, and only after zero divergence did the rest follow: {% metric "robot_retirement_ported" %}. It also closed a defect the suite had carried since it was built (timestamp-based data meant a negative test depended on a preceding positive test's cleanup) because each ported case now creates and tears down its own data.

Separately, Robot Framework continues as the company-wide API automation base framework, which I co-owned until October 2026. Retiring a tool from one platform is not a verdict on the tool.

## Results

- Across the whole arc from the original serial runs, the CI smoke suite went from {% metric "ci_smoke_runtime" %}. Full regression: {% metric "regression_suite_runtime" %}.
- The Playwright figures also reflect more parallel workers on GitHub Actions, where the earlier stages ran on Jenkins, so not all of the gain is the framework.
- Flakiness: {% metric "ci_flake_rate" %}. A red build became a signal worth acting on again.
- Environment drift: {% metric "env_drift_breakages" %}. New-machine setup: {% metric "docker_setup_time" %}.
- {% metric "playwright_scenarios" %} Playwright scenarios in production use, plus {% metric "botium_flows" %} Botium flows on the conversational side.
- {% metric "robot_retirement_ported" %} ported, with one CI job and one Docker image removed.

## What I'd do differently

- **Measure the decay curve, not just the endpoints.** I had the two endpoints ({% metric "robot_ceiling_erosion" %}) but I did not watch the numbers move. So I re-ran a diagnosis a trend line would have handed me months earlier. That is the argument in [threshold gates vs trend views](/writing/threshold-gates-vs-trend-views/), learned by making the mistake.
- **Move the non-browser scenarios to the API layer before deciding to migrate, not during.** Removing them first would have shown how much of the ceiling was the framework and how much was me testing the wrong things in the wrong place.
- **Still open: no scheduled re-evaluation of the Playwright suite.** A tool can be right at adoption and wrong three years later, and last time I found that out by hitting a wall. "I would notice" is exactly what I would have said in 2022.
- **The visual regression layer is a trade I would make again and would not extend.** {% metric "visual_regression" %}. That ratio only holds at tight tolerance on a small, chosen set of screens.

## Credit

The conversational suite depends on `botium-core`, whose community adoption collapsed after its 2022 acquisition. We maintained it as an internally-patched fork rather than tracking upstream: a maintenance liability I took on knowingly and would name in any conversation about that suite's future.

