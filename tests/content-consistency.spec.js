import { test, expect } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import { pages, siteDir } from "./helpers/routes.mjs";
// Moved to a helper because scripts/test-report.mjs enforces the same list
// against the text a test run writes about itself before /tests/ publishes it.
import { denylist } from "./helpers/disclosure.mjs";

const metrics = JSON.parse(
    readFileSync(new URL("../src/_data/metrics.json", import.meta.url), "utf8")
);

/**
 * Makes the disclosure policy and the superseded-numbers list properties of the
 * repository rather than things a writer has to remember.
 *
 * The old site contradicted itself — "6 countries" against "3 countries",
 * "50,000+ monthly users" against "~2M registered users" — because facts were
 * hand-copied into thirteen files. The data layer prevents that going forward.
 * This suite is the backstop for prose that bypasses it.
 */


const text = pages.map(({ url, html }) => ({
    url,
    // Strip markup and JSON-LD so a match is genuinely reader-visible.
    body: html
        .replace(/<script[\s\S]*?<\/script>/g, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
}));

test.describe("superseded numbers do not reappear", () => {
    for (const entry of metrics._superseded) {
        test(`"${entry.literal}" is absent from the build`, () => {
            const offenders = text
                .filter(({ body }) => body.toLowerCase().includes(entry.literal.toLowerCase()))
                .map(({ url }) => url);

            expect(
                offenders,
                `${offenders.join(", ")} still publishes "${entry.literal}". Correction on record: ${entry.correction}`
            ).toEqual([]);
        });
    }
});

test.describe("disclosure policy", () => {
    for (const { pattern, why } of denylist) {
        test(`${pattern} does not appear (${why})`, () => {
            const offenders = text.filter(({ body }) => pattern.test(body)).map(({ url }) => url);
            expect(offenders, `${offenders.join(", ")} publishes a ${why}`).toEqual([]);
        });
    }

    test("'AI Quality Engineer' is never used as a current job title", () => {
        // It appears as a target role, which is fine. As a held title it is stale.
        const offenders = text
            .filter(({ body }) => /(?:I am|I'm|is)\s+(?:an?\s+)?AI Quality Engineer/i.test(body))
            .map(({ url }) => url);
        expect(offenders).toEqual([]);
    });
});

/**
 * The résumé is the `/resume/` page. A hand-made PDF once sat beside it and
 * drifted from the data layer, and was fetchable although nothing linked to it.
 */
test("no PDF is published", () => {
    const pdfs = readdirSync(siteDir(), { recursive: true }).filter((file) => /\.pdf$/i.test(file));
    expect(pdfs).toEqual([]);
});

test.describe("metric rendering rules", () => {
    test("no metric marked publish:false reaches the build", () => {
        for (const [id, metric] of Object.entries(metrics.items)) {
            if (metric.publish !== false) continue;
            const offenders = text.filter(({ body }) => body.includes(metric.display)).map(({ url }) => url);
            expect(offenders, `${id} is publish:false but "${metric.display}" is on ${offenders.join(", ")}`).toEqual([]);
        }
    });

    test("every projection rendered on the site carries its footnote", () => {
        for (const [id, metric] of Object.entries(metrics.items)) {
            if (metric.confidence !== "projection" || metric.publish === false) continue;

            for (const { url, body } of text) {
                if (!body.includes(metric.display)) continue;
                expect(body, `${url} shows ${id} without its footnote`).toContain(metric.footnote);
            }
        }
    });

    test("every team-attributed metric rendered on the site carries its credit", () => {
        for (const [id, metric] of Object.entries(metrics.items)) {
            if (metric.attribution !== "team" || metric.publish === false) continue;

            for (const { url, body } of text) {
                if (!body.includes(metric.display)) continue;
                expect(body, `${url} shows ${id} without crediting ${metric.credit}`).toContain(metric.credit);
            }
        }
    });
});

test("a bare numeral metric is never left without a noun", () => {
    /**
     * `countries` renders as "6" and `api_endpoints` as "30+", because the
     * convention is that the data layer holds the figure and the prose supplies
     * the word. That works right up until an author writes "across
     * {% metric "countries" %}." and ships a sentence that reads "across 6."
     *
     * It happened at four separate sites, which is what makes it worth a gate
     * rather than a proofread: every author reached for the same phrasing, so
     * the next one will too. The résumé shipped "across 6 and three distinct
     * generation architectures" and "300+ end-to-end scenarios, 30+, and
     * consumer-driven contracts".
     *
     * Scoped narrowly on purpose. It only fires when a metric whose display is a
     * bare numeral is immediately followed by punctuation or a conjunction —
     * which in running prose is unambiguously a missing noun, and which a stat
     * rail never produces, because there the number is followed by a closing
     * tag.
     */
    // A figure carrying a currency symbol or a percent sign already states what
    // it measures, so "down to $1.80–2.20." is a finished sentence and must not
    // be flagged. Only a naked count needs the prose to name the thing counted.
    const bareNumeral = /^[\d.,–—+\s→x×]+$/;
    const danglingAfter = /^\s*(?:[,.;]|and\b|or\b)/;

    /**
     * Matched on the rendered markup, not on the page text.
     *
     * The first version of this searched the stripped text for the display
     * string, which for `countries` is the single character "6" — so it matched
     * inside "2026.", "6.0" and "step 6)" and reported twelve false positives
     * against one real one. Anchoring on the shortcode's own wrapper means a
     * match is a metric by construction.
     */
    const rendered = /<span class="metric__value">([^<]*)<\/span><\/span>([\s\S]{0,60})/g;
    const displays = new Map(
        Object.entries(metrics.items)
            .filter(([, metric]) => metric.publish !== false && bareNumeral.test(metric.display))
            .map(([id, metric]) => [metric.display, id])
    );

    const offenders = [];

    for (const { url, html } of pages) {
        for (const [, display, following] of html.matchAll(rendered)) {
            const id = displays.get(display);
            if (!id) continue;

            // Tags are dropped, not replaced with a space: "6</span></p><p>Every"
            // must read as "Every", but the closing tag itself is not a word.
            const text = following.replace(/<[^>]*>/g, "");
            if (danglingAfter.test(text)) {
                offenders.push(`${url}: "…${display}${text.slice(0, 40).trim()}…" (${id})`);
            }
        }
    }

    expect(offenders, `a metric was rendered with no noun after it:\n  ${offenders.join("\n  ")}`).toEqual([]);
});

test("the architecture note is not paraphrased into an over-claim", () => {
    // "I test a RAG chatbot" is the single easiest thing to get wrong about this
    // platform, and it is wrong five times out of six.
    const offenders = text
        .filter(({ body }) => /\b(?:our|the)\s+RAG (?:platform|chatbots)\b/i.test(body))
        .map(({ url }) => url);
    expect(offenders, "generalises RAG beyond the one program that uses it").toEqual([]);
});
