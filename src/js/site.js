/**
 * Site behaviour. No dependencies, loaded as a module so it is deferred by
 * default. Comfortably inside the 15 KB script budget in lighthouserc.cjs.
 *
 * Three rules hold throughout:
 *   1. Every block guards its own elements. The old script.js bound a listener to
 *      a nav toggle that only exists on some pages, so on every other page it
 *      threw and killed everything after it. Nothing here can do that.
 *   2. JavaScript never queries a styling class. Behaviour hooks are `data-*`;
 *      state is `is-*`. A CSS rename cannot break a listener.
 *   3. Nothing here is required to read the page. If this file fails to load, the
 *      site is fully navigable, fully readable and fully themed by the OS.
 */

const root = document.documentElement;

/* -------------------------------------------------------------- theme toggle */

(function theme() {
    const toggle = document.querySelector("[data-theme-toggle]");
    if (!toggle) return;

    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)");

    const currentlyDark = () =>
        root.dataset.theme ? root.dataset.theme === "dark" : prefersDark.matches;

    // Both <meta name="theme-color"> tags are media-scoped so the browser chrome
    // is correct with JavaScript off. That also means they follow the OS forever,
    // so an explicit choice here has to re-point `media` instead. Passing null
    // hands control back to the media queries.
    const applyThemeColor = (theme) => {
        document.querySelectorAll("meta[data-theme-color]").forEach((meta) => {
            const kind = meta.dataset.themeColor;
            meta.media = theme
                ? kind === theme
                    ? "all"
                    : "not all"
                : `(prefers-color-scheme: ${kind})`;
        });
    };

    const sync = () => {
        const dark = currentlyDark();
        toggle.setAttribute("aria-pressed", String(dark));
        applyThemeColor(root.dataset.theme || null);
        // The accessible name stays "Dark theme" in both states. A name that
        // changes with state ("Light theme" / "Dark theme") is announced as a
        // different control each time, and aria-pressed already carries the state.
        const label = toggle.querySelector(".theme-toggle__label");
        if (label) label.textContent = "Dark theme";
    };

    toggle.addEventListener("click", () => {
        const next = currentlyDark() ? "light" : "dark";
        root.dataset.theme = next;
        try {
            localStorage.setItem("theme", next);
        } catch (e) {
            /* Private browsing. The toggle still works for this page view. */
        }
        sync();
    });

    prefersDark.addEventListener("change", () => {
        if (!root.dataset.theme) sync();
    });

    sync();
})();

/* -------------------------------------------------------------- mobile navigation */

(function navigation() {
    const toggle = document.querySelector("[data-nav-toggle]");
    const nav = document.querySelector("[data-nav]");
    if (!toggle || !nav) return;

    const focusableSelector = "a[href], button:not([disabled])";

    const setOpen = (open) => {
        toggle.setAttribute("aria-expanded", String(open));
        nav.classList.toggle("is-open", open);
        document.body.classList.toggle("is-nav-open", open);
    };

    toggle.addEventListener("click", () => {
        const open = toggle.getAttribute("aria-expanded") !== "true";
        setOpen(open);
        if (open) nav.querySelector(focusableSelector)?.focus();
    });

    document.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        if (toggle.getAttribute("aria-expanded") !== "true") return;
        setOpen(false);
        toggle.focus();
    });

    // Focus containment while the drawer is open. Deliberately a wrap rather than
    // a full inert-the-rest-of-the-page trap: the header and the theme toggle stay
    // reachable, which is what a reader actually expects from a menu.
    nav.addEventListener("keydown", (event) => {
        if (event.key !== "Tab") return;
        if (toggle.getAttribute("aria-expanded") !== "true") return;

        const items = [...nav.querySelectorAll(focusableSelector)];
        if (!items.length) return;

        const first = items[0];
        const last = items[items.length - 1];

        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            toggle.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            toggle.focus();
        }
    });

    // Restore the desktop state if the viewport grows while the drawer is open,
    // otherwise `is-nav-open` leaves body scroll locked on a layout that has no
    // drawer.
    window.matchMedia("(min-width: 48em)").addEventListener("change", (event) => {
        if (event.matches) setOpen(false);
    });
})();

/* -------------------------------------------------------------- homepage cases */

(function cases() {
    const desk = document.querySelector("[data-cases]");
    if (!desk) return;

    const panels = [...desk.querySelectorAll("[data-case]")];
    const tabs = [...desk.querySelectorAll("[data-case-tab]")];
    const tally = desk.querySelector("[data-tally]");
    const calls = [];

    // `swap` is a reader's click. Scrolling into view only plays the ticks,
    // because text is never animated in on its own.
    const show = (index, swap) => {
        panels.forEach((panel, i) => {
            panel.hidden = i !== index;
            panel.classList.toggle("is-swapping", swap && i === index);
            panel.classList.toggle("is-ticking", swap && i === index);
        });
        tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(i === index)));
    };

    const reset = () => {
        calls.length = 0;
        tally.textContent = "";
        panels.forEach((panel) => panel.classList.remove("is-told"));
        tabs.forEach((tab) => (tab.querySelector("[data-case-called]").textContent = ""));
    };

    tabs.forEach((tab, i) => tab.addEventListener("click", () => show(i, true)));

    panels.forEach((panel, i) => {
        panel.querySelectorAll("[data-call]").forEach((button) =>
            button.addEventListener("click", () => {
                calls[i] = button.dataset.call;
                panel.classList.add("is-told");
                tabs[i].querySelector("[data-case-called]").textContent =
                    calls[i] === "hold" ? "held" : "shipped";
                panel.querySelector("[data-case-answer]").focus({ preventScroll: true });

                const made = calls.filter(Boolean);
                if (made.length !== panels.length) return;
                const held = made.filter((call) => call === "hold").length;
                tally.textContent =
                    held === panels.length
                        ? "You held all three. We'd get on."
                        : `You held ${held} of ${panels.length}. The checks held none of them.`;
            })
        );

        panel.querySelector("[data-case-next]").addEventListener("click", () => {
            if (i === panels.length - 1) reset();
            const next = (i + 1) % panels.length;
            show(next, true);

            const target = panels[next];
            target
                .querySelector(target.classList.contains("is-told") ? "[data-case-next]" : "[data-call]")
                .focus({ preventScroll: true });
            // On a phone the button just pressed sits below the top of the next case.
            const clearance = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
            if (target.getBoundingClientRect().top < clearance) target.scrollIntoView({ block: "start" });
        });
    });

    desk.classList.add("is-enhanced");
    show(0, false);

    const observer = new IntersectionObserver(
        ([entry]) => {
            if (!entry.isIntersecting) return;
            panels[0].classList.add("is-ticking");
            observer.disconnect();
        },
        { threshold: 0.35 }
    );
    observer.observe(panels[0]);
})();

/* -------------------------------------------------------------- homepage race */

(function race() {
    const track = document.querySelector("[data-race]");
    if (!track) return;

    const run = () => track.classList.add("is-running");

    const observer = new IntersectionObserver(
        ([entry]) => {
            if (!entry.isIntersecting) return;
            run();
            observer.disconnect();
        },
        { threshold: 0.5 }
    );

    track.classList.add("is-enhanced");
    observer.observe(track);

    track.querySelector("[data-race-replay]")?.addEventListener("click", () => {
        track.classList.remove("is-running");
        // Forces a reflow, so re-adding the class restarts the animation.
        void track.offsetWidth;
        run();
    });
})();

/* -------------------------------------------------------------- copy email */

(function copyEmail() {
    // Only the plain-text mailto links (contact list, footer, résumé contact
    // block) — a `.button`-styled "Email me" CTA already states its action
    // clearly and does not need a second control glued to it.
    const links = document.querySelectorAll('a[href^="mailto:"]:not(.button)');
    if (!links.length || !navigator.clipboard) return;

    links.forEach((link) => {
        const address = link.getAttribute("href").replace(/^mailto:/, "").split("?")[0];
        // A link worded as an action, like the 404 report, is not an address to copy.
        if (!address || link.textContent.trim() !== address) return;

        const button = document.createElement("button");
        button.type = "button";
        button.className = "email-copy";
        button.textContent = "Copy";
        button.setAttribute("aria-label", `Copy ${address} to clipboard`);

        button.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(address);
                button.textContent = "Copied";
                button.setAttribute("aria-label", `${address} copied to clipboard`);
                setTimeout(() => {
                    button.textContent = "Copy";
                    button.setAttribute("aria-label", `Copy ${address} to clipboard`);
                }, 2000);
            } catch (e) {
                /* Clipboard permission denied. The mailto link still works. */
            }
        });

        link.insertAdjacentElement("afterend", button);
    });
})();

/* -------------------------------------------------------------- print */

(function printPage() {
    const button = document.querySelector("[data-print]");
    if (!button) return;

    button.addEventListener("click", () => window.print());
})();

/* -------------------------------------------------------------- skip link focus */

(function skipLink() {
    const link = document.querySelector(".skip-link");
    const main = document.getElementById("main");
    if (!link || !main) return;

    // Safari does not reliably move focus on a same-page fragment jump, which
    // silently makes the skip link do nothing for the users who need it most.
    link.addEventListener("click", () => {
        window.requestAnimationFrame(() => main.focus());
    });
})();
