#!/usr/bin/env node
// Read-only external website checks. See iframe-check.md.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {
    snippet: guideSnippet,
    checkSnippets,
    checkTabOverflow
} = require('./iframe-snippets.cjs');
const { parseArgs } = require('node:util');
const testSite = 'https://rev-5e-dev-ed.develop.my.site.com';
const ids = {
    step: 'a05hk00000295qXAAQ',
    survey: 'a05hk000003Ql4oAAC',
    long: 'a05hk0000029AmzAAE',
    closed: 'a05hk000000ktPhAAI',
    tabs: 'a05hk00000295U0AAI'
};
function failures({
    control,
    height,
    heights,
    initial,
    peak,
    returned,
    question,
    inset,
    viewport
}) {
    const errors = [];
    if (
        control &&
        (control.top < -1 ||
            control.bottom > height + 1 ||
            control.bottom <= control.top)
    )
        errors.push('clipped');
    if (heights.some((h) => h <= 1)) errors.push('collapse');
    if (peak > initial + 1 && returned > initial + 1) errors.push('stale');
    if (question != null && (question < inset - 1 || question >= viewport))
        errors.push('offscreen');
    return errors;
}
function selfTest() {
    const good = {
        heights: [600, 800],
        control: { top: 750, bottom: 794 },
        height: 800,
        initial: 800,
        peak: 1450,
        returned: 800,
        question: 150,
        inset: 60,
        viewport: 844
    };
    assert.deepEqual(failures(good), []);
    for (const [name, patch] of Object.entries({
        clipped: { control: { top: 774, bottom: 818 } },
        collapse: { heights: [600, 1, 800] },
        stale: { returned: 1450 },
        offscreen: { question: -50 }
    })) {
        assert.deepEqual(failures({ ...good, ...patch }), [name], name);
        console.log('PASS detected', name);
    }
}
function options() {
    const str = { type: 'string' },
        flag = { type: 'boolean' };
    const { values: o } = parseArgs({
        options: {
            'self-test': flag,
            'parent-only': flag,
            direct: str,
            embed: str,
            fixtures: str,
            browsers: str,
            out: str
        }
    });
    if (o['self-test']) return o;
    o.browsers = (o.browsers || 'chromium').split(',');
    if (o.browsers.some((b) => !['chromium', 'webkit', 'firefox'].includes(b)))
        throw Error('Select chromium, firefox or webkit.');
    if (o['parent-only']) return o;
    for (const key of ['direct', 'embed']) {
        if (!o[key])
            throw Error('Supply --direct and --embed HTTPS page addresses.');
        const u = new URL(o[key]);
        if (u.protocol !== 'https:' || u.username || u.password)
            throw Error('Use public HTTPS pages.');
        if (u.origin !== testSite && !o.fixtures)
            throw Error('Other sites require --fixtures <json-file>.');
    }
    o.ids = o.fixtures ? JSON.parse(fs.readFileSync(o.fixtures, 'utf8')) : ids;
    for (const key of Object.keys(ids)) {
        if (key === 'long' && !o.ids?.long) continue;
        if (!/^[a-zA-Z0-9]{15}([a-zA-Z0-9]{3})?$/.test(o.ids?.[key] || ''))
            throw Error('Missing or invalid fixture ' + key);
    }
    o.out = o.out || path.join('scratch', 'iframe-' + Date.now());
    if (fs.existsSync(o.out) && fs.readdirSync(o.out).length)
        throw Error(
            'Choose an empty output directory to preserve earlier evidence.'
        );
    fs.mkdirSync(o.out, { recursive: true });
    return o;
}
function parentHtml(mode, url, secondary, direct = url) {
    const template = fs.readFileSync(
        path.join(__dirname, 'fixtures/iframe-parent.html'),
        'utf8'
    );
    const snippet = (key, src) => {
        const block = template
            .split('<template id="' + key + '">')[1]
            .split('</template>')[0];
        return block.replace(
            /src="[^"]+"/,
            () =>
                'src="' +
                src.replaceAll('&', '&amp;').replaceAll('"', '&quot;') +
                '"'
        );
    };
    return template
        .replace('<!-- insert -->', () =>
            mode === 'legacy'
                ? snippet('auto', url)
                : guideSnippet(mode, direct, url)
        )
        .replace('<!-- second -->', () =>
            secondary ? snippet('fixed', secondary) : ''
        );
}
// Install in each document via Playwright. The external site never inspects the guest.
function trace() {
    const events = [];
    window.__iframeTrace = events;
    const record = (kind, value) =>
        events.push({
            ms: Math.round(performance.timeOrigin + performance.now()),
            kind,
            value
        });
    addEventListener('scroll', () => record('scroll', scrollY));
    addEventListener('resize', () => record('viewport', innerHeight));
    if (window === parent) {
        addEventListener('message', (e) => {
            const frame = document.querySelector('#primary iframe');
            if (
                !frame ||
                frame.contentWindow !== e.source ||
                new URL(frame.src).origin !== e.origin
            )
                return;
            const d = e.data;
            if (d?.type === 'finalforms:height' && Number.isFinite(d.height))
                record('height', d.height);
            if (d?.type === 'finalforms:scrollto' && Number.isFinite(d.top))
                record('target', d.top);
        });
    }
}
async function withParent(html, secure, run) {
    const host = 'https://riverside.example/check';
    if (secure)
        return run(host, async (page) =>
            page.route(host, (r) =>
                r.fulfill({
                    contentType: 'text/html; charset=utf-8',
                    body: html
                })
            )
        );
    const server = http.createServer((req, res) => {
        if (req.url !== '/check') return res.writeHead(404).end();
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(
            html
        );
    });
    await new Promise((resolve, reject) =>
        server.on('error', reject).listen(0, '127.0.0.1', resolve)
    );
    try {
        return await run(
            'http://127.0.0.1:' + server.address().port + '/check',
            async () => {}
        );
    } finally {
        server.close();
    }
}
async function parentCheck(browser) {
    for (const secure of [false, true]) {
        const mock = 'https://forms.example/prefix/form?formId=qa&lang=fr';
        await withParent(
            parentHtml('legacy', mock, mock),
            secure,
            async (url, setup) => {
                const p = await browser.newPage();
                try {
                    await setup(p);
                    await p.route(mock, (r) =>
                        r.fulfill({
                            contentType: 'text/html',
                            body: '<p>Local form</p>'
                        })
                    );
                    await p.goto(url);
                    const primary = p.locator('#primary iframe'),
                        second = p.locator('#secondary iframe');
                    assert.equal(await primary.evaluate((el) => el.src), mock);
                    assert.equal(
                        await primary.evaluate((el) => el.clientHeight),
                        600
                    );
                    assert.equal(await second.isVisible(), false);
                    await p
                        .locator('#secondary')
                        .evaluate((el) => (el.hidden = false));
                    const child = await (
                        await primary.elementHandle()
                    ).contentFrame();
                    await child.evaluate(() =>
                        parent.postMessage(
                            { type: 'finalforms:height', height: 990 },
                            '*'
                        )
                    );
                    await p.waitForFunction(
                        () =>
                            document.querySelector('#primary iframe')
                                .clientHeight === 990
                    );
                    assert.equal(
                        await second.evaluate((el) => el.clientHeight),
                        800
                    );
                    console.log(
                        'PASS legacy resize and hidden fixed frame',
                        secure ? 'HTTPS fixture' : 'loopback'
                    );
                } finally {
                    await p.close();
                }
            }
        );
    }
}
function metrics() {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return {
        height: innerHeight,
        range: document.documentElement.scrollHeight - innerHeight,
        horizontal: document.documentElement.scrollWidth - innerWidth,
        y: scrollY,
        focus: el?.localName,
        focusType: el?.getAttribute('role') || el?.type,
        panelFocus: !!el?.matches('.page-panel,.screen-panel'),
        events: window.__iframeTrace.slice()
    };
}
async function bounds(locator) {
    return locator.first().evaluate(
        (el) => {
            const { top, bottom, left, right } = el.getBoundingClientRect();
            return { top, bottom, left, right };
        },
        undefined,
        { timeout: 3500 }
    );
}
async function capture(ctx, p, f, state) {
    const { mode, name, o } = ctx;
    // Quiescence includes the height applied by the website, even after the guest stops rendering.
    let prior,
        stable = 0;
    for (let i = 0; stable < 4; i++) {
        if (i > 40) throw Error('Layout did not settle');
        await p.waitForTimeout(125);
        const now =
            (await f.evaluate(() =>
                [
                    innerHeight,
                    scrollY,
                    document.documentElement.scrollHeight
                ].join(',')
            )) +
            ',' +
            (await p.evaluate(() =>
                [scrollY, window.__iframeTrace.length].join(',')
            ));
        stable = now === prior ? stable + 1 : 0;
        prior = now;
    }
    const outer = await p.evaluate(metrics);
    const inner = await f.evaluate(metrics);
    const root = await bounds(f.locator('.guest-root'));
    const frame =
        mode === 'direct'
            ? { top: 0, bottom: inner.height }
            : await bounds(p.locator('#primary iframe'));
    const inset =
        mode === 'direct' ? 0 : (await bounds(p.locator('header'))).bottom;
    const maybe = async (s) => {
        const l = f.locator(s);
        return (await l.count()) ? bounds(l) : null;
    };
    const question = await maybe(
        'c-final-element-renderer:visible :is(input,textarea,select,[role="combobox"],[role="radiogroup"],[role="slider"]):visible'
    );
    // In these fixtures First name is the first missing answer. Verify
    // its label, input and message together, including the focused input.
    let correction;
    if (state === 'blocked') {
        const field = f
            .getByRole('textbox', { name: 'First name', exact: true })
            .first();
        const renderer = f
            .locator('c-final-element-renderer')
            .filter({
                has: f.getByRole('textbox', { name: 'First name', exact: true })
            })
            .first();
        correction = {
            ...(await bounds(renderer)),
            focused: await field.evaluate((el) => el.matches(':focus')),
            error: await renderer.locator('.field-error').first().isVisible()
        };
    }
    const closed = await maybe('.guest-unavailable__message:visible');
    const button = await maybe(
        'button.primary:visible, button.primary-btn:visible'
    );
    const list = await maybe('.fl-listbox:visible,.fas-pop:visible');
    ctx.shots.push({
        state,
        outer,
        inner,
        root,
        frame,
        inset,
        question,
        correction,
        closed,
        button,
        list
    });
    await p.screenshot({
        path: path.join(o.out, name + '-' + state + '.png'),
        fullPage: ctx.form === 'tabs' && state === 'back'
    });
    return ctx.shots.at(-1);
}
async function perform(ctx, p, f) {
    const { form, mode, issues } = ctx;
    const closed = form === 'closed';
    const viewer = f.locator('c-final-form-viewer');
    if (closed)
        await f
            .getByText(/closed/i)
            .first()
            .waitFor({ state: 'visible' });
    else await viewer.waitFor({ state: 'visible' });
    const first = viewer.getByRole('textbox', {
        name: 'First name',
        exact: true
    });
    // Only click the stepper's known advance control, even if Submit is labelled Next.
    const next = viewer
        .getByRole('button', { name: 'Next', exact: true })
        .and(viewer.locator('button.next'));
    if (form === 'step' || form === 'tabs')
        await first.waitFor({ state: 'visible' });
    if (form === 'survey' || form === 'long')
        await viewer
            .getByRole('button', { name: 'Submit', exact: true })
            .waitFor({ state: 'visible' });
    const snap = (state) => capture(ctx, p, f, state);
    const initial = await snap('open');
    if (closed && !initial.closed) throw Error('Expected closed notice');
    if ((form === 'survey' || form === 'step') && !initial.button)
        throw Error('Missing primary action');
    const mark = async (label) =>
        p.evaluate(
            (value) =>
                window.__iframeTrace.push({
                    kind: 'action',
                    value,
                    ms: Date.now()
                }),
            label
        );
    if (form === 'long') {
        // Empty required fields only. Disconnect this isolated context before
        // pressing Enter so this check cannot write even if the fixture changes.
        const submit = viewer.getByRole('button', {
            name: 'Submit',
            exact: true
        });
        await f
            .locator('input[required]:visible')
            .first()
            .waitFor({ state: 'visible' });
        await submit.focus();
        await submit.scrollIntoViewIfNeeded();
        const before = await snap('keyboard');
        if (before.inner.y <= 0)
            throw Error('Expected inner scroll before Submit');
        await p.context().setOffline(true);
        await submit.press('Enter');
        await viewer
            .locator('.blocked-link')
            .first()
            .waitFor({ state: 'visible' });
        await snap('blocked');
    } else if (form === 'step') {
        const advance = async (button) => {
            if (mode === 'fixed') {
                await button.focus();
                await button.press('Enter');
            } else if (ctx.touch || p.viewportSize().width === 320)
                await button.tap();
            else await button.click();
        };
        if (!ctx.touch) {
            await mark('invalid');
            await advance(next);
            await viewer
                .locator('.blocked-link')
                .first()
                .waitFor({ state: 'visible' });
            await snap('blocked');
        }
        await first.fill('Example');
        await viewer
            .getByRole('textbox', {
                name: 'Preferred contact method',
                exact: true
            })
            .fill('Email');
        // The narrow layout can expose the numeric editor as a text box.
        const years = { name: 'Years of experience', exact: true };
        await viewer
            .getByRole('spinbutton', years)
            .or(viewer.getByRole('textbox', years))
            .fill('4');
        if (ctx.touch)
            await p.evaluate(() =>
                window.scrollTo(0, document.body.scrollHeight)
            );
        await snap(ctx.touch ? 'before-tap' : 'corrected');
        await mark('Next');
        await advance(next);
        await first.waitFor({ state: 'hidden' });
        const moved = await snap('next');
        if (!moved.question) throw Error('Missing question on the new step');
        ctx.destination = moved.question.top + moved.frame.top;
        await mark('Back');
        const back = viewer
            .getByRole('button', { name: /^(Back|Previous|1 About you)$/ })
            .last();
        await advance(back);
        await first.waitFor({ state: 'visible' });
        await snap('back');
    } else if (form === 'tabs') {
        await first.fill('Example');
        for (const [index, label] of [
            [2, 'ratings'],
            [1, 'preferences'],
            [0, 'back']
        ]) {
            const tab = viewer.getByRole('tab').nth(index);
            await mark(label);
            await tab.click();
            await tab
                .and(f.locator('[aria-selected="true"]'))
                .waitFor({ state: 'visible' });
            await snap(label);
        }
    }
    if (form === 'step' || form === 'tabs') {
        ctx.retained = (await first.inputValue()) === 'Example';
        if (!ctx.retained) issues.push('lost answer');
    }
    if (mode === 'fixed' && ctx.shots.some((s) => s.inner.height !== 800))
        issues.push('fixed frame changed size');
    const reports = ctx.shots
        .at(-1)
        .outer.events.filter((e) => e.kind === 'height')
        .map((e) => e.value);
    const automatic = mode === 'auto';
    if (automatic && !reports.length)
        throw Error('No height messages from the expected form');
    const tabs = form === 'tabs';
    const peak = tabs ? ctx.shots[1].inner.height : undefined;
    if (tabs && peak <= initial.inner.height + 1)
        throw Error('Ratings did not exercise growth');
    // A fixed frame or a direct page is allowed to scroll to reach Next.
    const control =
        initial.closed ||
        (automatic || form === 'survey' ? initial.button : null);
    const heights = automatic
        ? initial.inner.events
              .filter((e) => e.kind === 'viewport')
              .map((e) => e.value)
        : [];
    issues.push(
        ...failures({
            heights,
            control,
            height: initial.inner.height,
            initial: initial.inner.height,
            peak,
            returned: ctx.shots.at(-1).inner.height,
            question: ctx.destination,
            inset: initial.inset,
            viewport: initial.outer.height
        })
    );
    if (automatic && ctx.shots.some((s) => s.inner.range > 1))
        issues.push('inner overflow');
    // A short second page can move into view by browser clamping alone.
    // Count requests and verify focus independently of the visible question.
    let expected = 0;
    for (const s of ctx.shots) {
        const move = ['next', 'back', 'ratings', 'preferences'].includes(
            s.state
        );
        const blocked = s.state === 'blocked';
        if (automatic && (move || blocked)) expected++;
        const requests = s.outer.events.filter((e) => e.kind === 'target');
        if (requests.length !== expected)
            issues.push(
                s.state +
                    ' request count ' +
                    requests.length +
                    ' vs ' +
                    expected
            );
        if (!automatic) continue;
        if (
            blocked &&
            (!s.correction?.focused ||
                !s.correction.error ||
                s.frame.top + s.correction.top < s.inset - 1 ||
                s.frame.top + s.correction.bottom > s.outer.height + 1)
        )
            issues.push('blocked question missing focus or visible feedback');
        if (move && (tabs ? s.inner.focusType !== 'tab' : !s.inner.panelFocus))
            issues.push(s.state + ' focus');
        if (s.inner.y || s.inner.horizontal > 1 || s.outer.horizontal > 1)
            issues.push(s.state + ' unexpected scrolling');
        if (Math.abs(s.root.bottom - s.root.top - s.inner.height) > 1)
            issues.push(s.state + ' root mismatch');
    }
}
async function runCase(
    browser,
    engine,
    o,
    form,
    mode,
    secure,
    width = 390,
    touch = false
) {
    const name = [
        engine,
        form,
        mode,
        mode === 'direct' ? 'site' : secure ? 'https' : 'local',
        touch ? width + '-touch' : width
    ].join('-');
    const src = new URL(mode === 'auto' ? o.embed : o.direct);
    src.searchParams.set('formId', o.ids[form]);
    const ctx = {
        name,
        o,
        form,
        mode,
        touch,
        shots: [],
        issues: [],
        network: []
    };
    const run = async (url, setup) => {
        const p = await browser.newPage({
            viewport: { width, height: width < 600 ? 844 : 900 },
            hasTouch: width === 320 || touch,
            isMobile: touch && engine !== 'firefox',
            locale: 'en-US'
        });
        p.setDefaultTimeout(18000);
        try {
            await p.addInitScript(trace);
            await setup(p);
            p.on('response', (r) => {
                if (
                    r.status() >= 400 &&
                    ['document', 'script', 'fetch', 'xhr'].includes(
                        r.request().resourceType()
                    )
                )
                    ctx.network.push(r.status());
            });
            p.on('requestfailed', (r) => {
                if (
                    ['document', 'script', 'fetch', 'xhr'].includes(
                        r.resourceType()
                    )
                )
                    ctx.network.push(r.failure()?.errorText || 'failed');
            });
            const response = await p.goto(url, {
                waitUntil: 'domcontentloaded',
                timeout: 40000
            });
            if (!response.ok()) throw Error('Page failed to load');
            let f = p.mainFrame();
            if (mode !== 'direct') {
                const frame = p.locator('#primary iframe');
                await frame.waitFor({ state: 'visible' });
                f = await (await frame.elementHandle()).contentFrame();
            }
            await perform(ctx, p, f);
            if (ctx.network.length) throw Error('Failed network request');
            if (new URL(f.url()).origin !== src.origin)
                throw Error('Unexpected form origin');
        } finally {
            await p.close();
        }
    };
    try {
        if (mode === 'direct') await run(src.href, async () => {});
        else {
            const direct = new URL(o.direct);
            direct.searchParams.set('formId', o.ids[form]);
            await withParent(
                parentHtml(mode, src.href, undefined, direct.href),
                secure,
                run
            );
        }
    } catch (error) {
        ctx.blocked = error.message
            .split('\n')[0]
            .replace(/https?:\S+/g, '[URL]')
            .slice(0, 160);
        ctx.issues = [];
    }
    const { shots, issues, blocked, network, retained, destination } = ctx;
    const result = {
        name,
        version: browser.version(),
        network,
        blocked,
        issues,
        retained,
        destination,
        shots
    };
    fs.writeFileSync(
        path.join(o.out, name + '.json'),
        JSON.stringify(result, null, 2)
    );
    console.log(
        name,
        blocked
            ? 'BLOCKED ' + blocked
            : issues.length
              ? issues.join(', ')
              : 'PASS'
    );
    return blocked ? 2 : issues.length ? 1 : 0;
}
// Release 1A page geometry: the embed page inside the frozen fixed snippet. The guest root
// must start at document Y = 0 and, when the document overflows, end at the document end (±1 px).
async function geometryCase(browser, engine, o, form, frameHeight) {
    const result = await measureGeometry(browser, engine, o, form, frameHeight);
    const { name } = result;
    fs.writeFileSync(
        path.join(o.out, name + '.json'),
        JSON.stringify(result, null, 2)
    );
    console.log(
        name,
        result.blocked
            ? 'BLOCKED ' + result.blocked
            : result.issues.length
              ? result.issues.join(', ')
              : 'PASS'
    );
    return result.blocked ? 2 : result.issues.length ? 1 : 0;
}
async function measureGeometry(browser, engine, o, form, frameHeight) {
    const name = [engine, form, 'geometry', 'https', frameHeight].join('-');
    const src = new URL(o.embed);
    src.searchParams.set('formId', o.ids[form]);
    const result = {
        name,
        version: browser.version(),
        network: [],
        issues: []
    };
    try {
        await withParent(
            parentHtml('fixed', src.href),
            true,
            async (url, setup) => {
                const p = await browser.newPage({
                    viewport: { width: 390, height: 844 },
                    locale: 'en-US'
                });
                p.setDefaultTimeout(18000);
                try {
                    await setup(p);
                    if (o.fixture) {
                        await p.route(src.href, (r) =>
                            r.fulfill({
                                contentType: 'text/html',
                                body: o.fixture
                            })
                        );
                    }
                    p.on('response', (r) => {
                        if (
                            r.status() >= 400 &&
                            ['document', 'script', 'fetch', 'xhr'].includes(
                                r.request().resourceType()
                            )
                        )
                            result.network.push(r.status());
                    });
                    await p.goto(url, { waitUntil: 'domcontentloaded' });
                    const frame = p.locator('#primary iframe');
                    await frame.waitFor({ state: 'visible' });
                    // A deliberately short guest viewport, set by the harness, not the snippet.
                    await frame.evaluate(
                        (el, h) => (el.style.height = h + 'px'),
                        frameHeight
                    );
                    const f = await (
                        await frame.elementHandle()
                    ).contentFrame();
                    const closed = form === 'closed';
                    const target = closed
                        ? f.locator('.guest-unavailable__message')
                        : f.getByRole('button', { name: 'Next', exact: true });
                    // The viewer itself is visible during a slow layout import.
                    // Start measuring only once the actual control has rendered.
                    await target.waitFor({ state: 'visible' });
                    if (closed) {
                        if (!/\bclosed\b/i.test(await target.innerText())) {
                            throw Error(
                                'Expected closed notice, got a different error'
                            );
                        }
                    }
                    if (new URL(f.url()).origin !== src.origin)
                        throw Error('Unexpected form origin');
                    const measure = async () => {
                        let prior,
                            stable = 0;
                        for (let i = 0; stable < 4; i++) {
                            if (i > 40) throw Error('Layout did not settle');
                            await p.waitForTimeout(125);
                            const now = await f.evaluate(() =>
                                [
                                    innerHeight,
                                    scrollY,
                                    document.documentElement.scrollHeight
                                ].join(',')
                            );
                            stable = now === prior ? stable + 1 : 0;
                            prior = now;
                        }
                        const doc = await f.evaluate(() => ({
                            height: innerHeight,
                            y: scrollY,
                            end: document.documentElement.scrollHeight
                        }));
                        const root = await bounds(f.locator('.guest-root'));
                        return {
                            ...doc,
                            rootTop: root.top + doc.y,
                            rootBottom: root.bottom + doc.y
                        };
                    };
                    const top = await measure();
                    if (o.out)
                        await p.screenshot({
                            path: path.join(o.out, name + '-top.png')
                        });
                    result.top = top;
                    if (Math.abs(top.rootTop) > 1)
                        result.issues.push(
                            'root starts at ' + Math.round(top.rootTop) + ' px'
                        );
                    result.overflow =
                        Math.max(top.end, top.rootBottom) > top.height + 1;
                    if (result.overflow) {
                        await f.evaluate(() =>
                            scrollTo(0, document.documentElement.scrollHeight)
                        );
                        const end = await measure();
                        if (o.out)
                            await p.screenshot({
                                path: path.join(o.out, name + '-end.png')
                            });
                        result.end = end;
                        if (Math.abs(end.end - end.rootBottom) > 1)
                            result.issues.push(
                                'root ends ' +
                                    Math.round(end.end - end.rootBottom) +
                                    ' px before the document end'
                            );
                    }
                    // Measure at the reachable document end. A Playwright click or
                    // scrollIntoView could scroll an overflow:hidden ancestor for us.
                    const label = closed ? 'Closed notice' : 'Next';
                    if (!(await target.isVisible())) {
                        result.issues.push(label + ' is missing or hidden');
                    } else {
                        const visible = await target.evaluate(
                            (el) =>
                                new Promise((resolve) => {
                                    const observer = new IntersectionObserver(
                                        ([entry]) => {
                                            observer.disconnect();
                                            const box =
                                                entry.boundingClientRect;
                                            const area = entry.intersectionRect;
                                            resolve({
                                                width: box.width,
                                                height: box.height,
                                                visibleWidth: area.width,
                                                visibleHeight: area.height
                                            });
                                        },
                                        { root: document }
                                    );
                                    observer.observe(el);
                                })
                        );
                        result.control = visible;
                        if (
                            visible.visibleWidth < visible.width - 1 ||
                            visible.visibleHeight < visible.height - 1
                        )
                            result.issues.push(label + ' is clipped');
                    }
                    if (!closed && !result.overflow)
                        result.issues.push('Long fixture did not overflow');
                    if (result.network.length)
                        throw Error('Failed network request');
                } finally {
                    await p.close();
                }
            }
        );
    } catch (error) {
        result.blocked = error.message
            .split('\n')[0]
            .replace(/https?:\S+/g, '[URL]')
            .slice(0, 160);
        result.issues = [];
    }
    return result;
}
async function geometryControls(browser) {
    const check = (form, html) =>
        measureGeometry(
            browser,
            'fixture',
            {
                embed: 'https://forms.example/embed',
                ids: { [form]: 'qa' },
                fixture:
                    '<!doctype html><style>body{margin:0}</style><div class="guest-root">' +
                    html +
                    '</div>'
            },
            form,
            320
        );
    const closed = (message) =>
        check(
            'closed',
            '<p style="margin:0" class="guest-unavailable__message">' +
                message +
                '</p>'
        );
    const step = (style) =>
        check(
            'step',
            '<c-final-form-viewer style="display:block;' +
                style +
                '"><div style="height:800px"></div><button>Next</button></c-final-form-viewer>'
        );
    const valid = await closed('This form is closed for testing.');
    const unavailable = await closed(
        'This form is unavailable. Try again later.'
    );
    const long = await step('');
    const clipped = await step('height:320px;overflow:hidden');
    const slow = await check(
        'step',
        `<c-final-form-viewer style="display:block;height:240px"></c-final-form-viewer>
        <script>setTimeout(() => {
            const viewer = document.querySelector("c-final-form-viewer");
            viewer.style.height = "auto";
            viewer.innerHTML = '<div style="height:800px"></div><button>Next</button>';
        }, 1000)</script>`
    );
    for (const result of [valid, long, slow]) {
        assert.equal(result.blocked, undefined);
        assert.deepEqual(result.issues, []);
    }
    assert.match(unavailable.blocked || '', /expected closed/i);
    assert.equal(clipped.blocked, undefined);
    assert.ok(clipped.issues.includes('Next is clipped'));
    console.log(
        'PASS closed notice and reachable Next, including both negative controls'
    );
}
async function main() {
    const o = options();
    if (o['self-test']) return selfTest();
    const playwright = require('playwright');
    let status = 0;
    for (const engine of o.browsers) {
        const browser = await playwright[engine].launch();
        try {
            if (o['parent-only']) {
                await parentCheck(browser);
                await checkSnippets(browser, withParent);
                await checkTabOverflow(browser);
                await geometryControls(browser);
            } else {
                const matrix = [
                    ['step', 'auto', true],
                    ['tabs', 'auto', true],
                    ['survey', 'auto', false],
                    ['closed', 'auto', true],
                    ['step', 'direct'],
                    ['survey', 'fixed', true],
                    ['closed', 'fixed', false],
                    ['step', 'auto', true, 1280],
                    ['step', 'auto', true, 320],
                    ['step', 'auto', true, 320, true],
                    ['step', 'auto', true, 390, true],
                    ['step', 'fixed', false]
                ];
                if (o.ids.long) matrix.push(['long', 'fixed', true]);
                for (let i = 0; i < matrix.length; i += 2) {
                    const batch = matrix
                        .slice(i, i + 2)
                        .map((args) => runCase(browser, engine, o, ...args));
                    status = Math.max(status, ...(await Promise.all(batch)));
                }
                // Long content in the standard frame and a short frame, then a short closed form.
                for (const [form, frameHeight] of [
                    ['tabs', 800],
                    ['step', 320],
                    ['closed', 800],
                    ['closed', 160]
                ])
                    status = Math.max(
                        status,
                        await geometryCase(
                            browser,
                            engine,
                            o,
                            form,
                            frameHeight
                        )
                    );
            }
        } finally {
            await browser.close();
        }
    }
    process.exitCode = status;
}
main().catch((e) => {
    console.error(
        process.argv.includes('--parent-only')
            ? e.stack
            : e.message.split('\n')[0]
    );
    process.exitCode = e.code === 'ERR_ASSERTION' ? 1 : 2;
});
