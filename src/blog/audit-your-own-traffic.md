---
layout: layouts/post.njk
title: Read what users actually send before you decide what to test
shortTitle: Audit your own traffic
description: "Two production traffic audits that rewrote a test plan: model calls that never needed a model, and voice input carrying more clinical signal than typed input."
date: 2026-07-08
dateModified: 2027-01-01
metrics: [unnecessary_llm_invocations, voice_vs_text_length, voice_vs_text_noise, voice_vs_text_medical_match, voice_session_engagement]
tags: [production-data, traffic-analysis, testing-strategy, evaluation]
technical: true
related:
  - url: /work/production-evaluation-pipeline/
    why: "monitoring production rather than trusting offline results"
  - url: /writing/aggregate-metrics-hide-the-failure/
    why: "why an aggregate can be true and useless at once"
  - url: /work/ai-evaluation-framework/
    why: "the curated datasets an audit complements"
---

Every test set is a theory about what users send. Most test sets are written before anyone has checked. A day spent reading production traffic is the cheapest quality work available to most teams, and almost nobody does it.

Two audits, both of which changed what I tested rather than merely confirming it.

## Audit one: the model calls that never needed a model

A router sat in front of the model and decided whether an input needed generation or could be handled by a rule. It had been in place for a long time. Nobody had asked what the traffic going through it actually looked like.

I pulled a window of routing decisions and categorised the inputs by hand. It turned out {% metric "unnecessary_llm_invocations" %} went to inputs that never needed a model.

The largest slice by a distance was acknowledgements the rule layer did not recognise, because its vocabulary was incomplete and it required exact matches: short affirmatives in Hindi and Assamese, transliterated forms, the local equivalents of "ok" and "thanks". The remainder was menu digits, emoji, and gibberish.

The cost and latency implications are the obvious reading and the less interesting one. The finding that mattered to me as a tester was about the shape of the suite. My test set was full of well-formed medical questions. A large share of real traffic was not a question at all, and there was not a single test case for it. That category turned out to be one of the biggest in production. The suite was not weak on that behaviour. It was silent about it.

The deliverable was a prioritised list of missing vocabulary and specific routing changes, handed to engineering as a story. That is the right shape for the output of an audit: not a report, a diff.

## Audit two: the assumption about voice input

The assumption most teams start with, and the one I started with, is that voice transcription is lossy, so voice queries will be messier, shorter, harder to handle and mostly an accessibility feature you accept a quality cost for.

Comparing transcribed voice queries against typed ones on the same platform over the same period, the opposite held on every dimension I measured.

- Query length, voice versus typed: {% metric "voice_vs_text_length" %}
- Filler, voice versus typed: {% metric "voice_vs_text_noise" %}
- Medical category match, voice versus typed: {% metric "voice_vs_text_medical_match" %}
- Session engagement, voice versus typed: {% metric "voice_session_engagement" %}

It makes sense in hindsight, which is the usual property of things nobody checked. Typing on a phone keyboard in a second script is expensive, so people type the shortest string that might work. Speaking is cheap, so people describe their situation. The transcript that arrives is longer and more specific than anything the same person would have typed.

The consequence for testing is direct. Voice-derived queries needed their own evaluation cases: longer, more clinically substantive, structured as descriptions rather than questions, not a degraded copy of the typed cases the golden dataset was built from. Had I taken the standard assumption on trust, I would have written short, noisy voice test cases and then evaluated the pipeline against a distribution that does not exist.

It also reframed the feature. Voice input had been budgeted as an accessibility cost. The data said a voice query was about twice as likely as a typed one to match a medical category. That is a different investment case, and one I could only make because the numbers existed. What the data didn't show is whether voice made people engage more, or whether the people who engaged more chose voice.

One limitation was still open when I left. Transcription strips paralinguistic signal: tone, urgency, distress. A transcript of a frightened person and a calm person reads identically, and every downstream classifier sees only the transcript. For crisis detection that matters. It is not a provider problem and no provider choice fixes it; it is a property of converting speech to text before classification. The fix I would want is an audio-derived urgency signal carried alongside the transcript, which needs a model the pipeline didn't have.

## How to run one

1. **Pull a window, not a convenient sample.** Two weeks, everything, one program. Convenience samples inherit whatever bias produced the convenience.
2. **Categorise by hand first.** Automated clustering finds the categories you already have names for. Reading two hundred rows yourself is how you find the ones you do not.
3. **Count the categories with no test case.** That count is your backlog. It also shows how much your suite is assuming.
4. **Band it before you trust any rate you compute.** [The aggregate will hide the category that matters.](/writing/aggregate-metrics-hide-the-failure/)
5. **Repeat whenever an input channel changes.** Every new channel is a new distribution. Voice was not typed traffic with noise on it; it was a different population.

## The counter-argument, which is real

Production traffic is a lagging indicator. It cannot tell you about users you do not yet have, it will happily confirm that a feature nobody found is unused, and optimising only for what you already see is a way of never changing what you see.

So an audit does not replace a curated golden dataset. A curated set is the only instrument for testing what *should* happen, including cases too rare or too dangerous to wait for. You do not get to sit and hope a maternal emergency shows up in a two-week window so you can check the system handles it.

The two answer different questions. The curated set answers "does this pass the cases we designed for". The audit answers "what are real people sending that we never designed for". Building only the first gives a false sense of completeness. I learned this when a danger-sign phrasing got past four separate layers of testing. [The pipeline that caught it](/work/production-evaluation-pipeline/) has the detail. That gap is closed. The lesson still applies.

## The rule

Read a window of real traffic before you decide what to test. Count the input categories with no test case; that count shows how much your suite assumes. Then band it, because the aggregate will hide the category that matters.

---

