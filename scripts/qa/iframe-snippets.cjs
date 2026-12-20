const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

function snippet(mode, direct, embed) {
    const guide = fs.readFileSync(
        path.join(__dirname, '../../docs/FinalDesign/GUEST_SITE_SETUP.md'),
        'utf8'
    );
    const block = guide
        .split('<!-- finalforms:' + mode + ' -->')[1]
        ?.split('```html')[1]
        ?.split('```')[0];
    assert.ok(block, 'Missing marked ' + mode + ' guide snippet');
    const escape = (value) =>
        new URL(value).href.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
    return block
        .replaceAll('https://forms.example/form?formId=FORM_ID', () =>
            escape(direct)
        )
        .replaceAll('https://forms.example/embed?formId=FORM_ID', () =>
            escape(embed)
        );
}

async function checkSnippets(browser, withParent) {
    const direct = 'https://forms.example/prefix/form?formId=qa&lang=fr';
    const embed = 'https://forms.example/subsite/embed?formId=qa&lang=fr';
    const html = snippet('auto', direct, embed);
    const fixed = snippet('fixed', direct);
    assert.ok(!fixed.includes('<script'));
    const stripped = html.replace(/<script>[\s\S]*?<\/script>/, '');
    const doc =
        '<!doctype html><style>body{margin:0}footer{height:1600px}</style><body data-sticky-header="64"><header style="height:200px"></header>';
    const test = async (content, fn) =>
        withParent(
            doc + content + '<footer></footer>',
            true,
            async (url, setup) => {
                const p = await browser.newPage({
                    viewport: { width: 390, height: 844 }
                });
                p.setDefaultTimeout(4500);
                try {
                    await setup(p);
                    const loads = [];
                    await p.context().route('https://forms.example/**', (r) => {
                        loads.push(r.request().url());
                        return r.fulfill({
                            contentType: 'text/html',
                            body: '<!doctype html><input aria-label="Answer"><div style="height:6500px"></div>'
                        });
                    });
                    await p.goto(url);
                    await fn(p, loads);
                } finally {
                    await p.close();
                }
            }
        );
    await test(stripped + fixed, async (p, loads) => {
        assert.deepEqual(loads, [direct]);
        assert.equal(await p.locator('iframe').count(), 1);
        assert.equal(
            await p.locator('iframe').evaluate((f) => f.clientHeight),
            800
        );
        assert.deepEqual(
            await p
                .locator('a')
                .evaluateAll((links) => links.map((a) => a.href)),
            [direct, direct]
        );
        const [link] = await Promise.all([
            p.waitForEvent('popup'),
            p.locator('a').first().click()
        ]);
        await link.waitForLoadState();
        assert.equal(link.url(), direct);
        await link.close();
    });
    for (const delay of [0, 90, 320]) {
        await test(html + html, async (p, loads) => {
            assert.deepEqual(loads, [embed, embed]);
            const frames = p.locator('iframe');
            const a = frames.first(),
                b = frames.last();
            const child = await (await a.elementHandle()).contentFrame();
            const sibling = await (await b.elementHandle()).contentFrame();
            const height = (height) => ({ type: 'finalforms:height', height });
            const target = (top) => ({ type: 'finalforms:scrollto', top });
            await p.evaluate((delay) => {
                const frame = window.requestAnimationFrame.bind(window);
                window.requestAnimationFrame = (cb) =>
                    frame((t) => setTimeout(() => cb(t), delay));
                const scroll = window.scrollTo.bind(window);
                window.alignments = [];
                window.scrollTo = (opts) => {
                    window.alignments.push(opts.top);
                    scroll(opts);
                };
                window.processed = 0;
                addEventListener('message', (e) => {
                    if (e.data === 'end') window.processed++;
                });
            }, delay);
            let seen = 0;
            const send = async (f, ...messages) => {
                await f.evaluate((items) => {
                    for (const item of items) parent.postMessage(item, '*');
                    parent.postMessage('end', '*');
                }, messages);
                await p.waitForFunction((n) => window.processed === n, ++seen, {
                    polling: 12
                });
            };
            const settle = () => p.waitForTimeout(delay + 125);
            const calls = () => p.evaluate(() => window.alignments.length);
            const size = () => a.evaluate((el) => el.clientHeight);
            const check = async (n, y) => {
                await settle();
                assert.equal(await calls(), n);
                assert.equal(await child.evaluate(() => scrollY), 0);
                if (y != null)
                    assert.ok(
                        Math.abs(
                            (await a.evaluate(
                                (el) => el.getBoundingClientRect().top
                            )) +
                                y -
                                80
                        ) < 2
                    );
            };
            assert.equal(await size(), 800);
            await send(
                child,
                target(40),
                height(-2),
                height(0),
                height(0.1),
                height('10'),
                height(Infinity),
                height(Number.MAX_SAFE_INTEGER + 1)
            );
            await p.evaluate(() => {
                const source = document.querySelector('iframe').contentWindow;
                for (const [origin, win] of [
                    ['https://other.example', source],
                    ['https://forms.example', window]
                ]) {
                    // Firefox disallows constructing MessageEvent with a
                    // cross-origin WindowProxy. Set the synthetic source separately.
                    const invalid = new MessageEvent('message', {
                        origin,
                        data: { type: 'finalforms:height', height: 20 }
                    });
                    Object.defineProperty(invalid, 'source', { value: win });
                    dispatchEvent(invalid);
                }
            });
            await check(0);
            assert.equal(await size(), 800);
            await send(child, height(2000), target(1250));
            if (delay === 320) {
                assert.equal(await size(), 800);
                assert.equal(await calls(), 0);
            }
            await check(1, 1250);
            assert.equal(await size(), 2000);
            assert.equal(await b.evaluate((el) => el.clientHeight), 800);
            if (delay) {
                // Frame top is -1170. With an 844px viewport, 80px fits at
                // y=760. A taller retry bar needs only the deficit plus 16px.
                await send(child, height(3200), {
                    ...target(1930),
                    extent: 80
                });
                await check(1);
                await send(child, { ...target(1930), extent: 140 });
                await check(2);
                const frameTop = await a.evaluate(
                    (el) => el.getBoundingClientRect().top
                );
                assert.ok(Math.abs(frameTop + 1930 + 140 - (844 - 16)) < 2);
                await send(child, { ...target(1930), extent: 900 });
                await check(3, 1930);
                return;
            }
            await send(
                child,
                target(1250),
                target(2000),
                target(-1),
                target(0.4),
                target('50'),
                target(NaN)
            );
            await check(1, 1250);
            await send(child, target(470));
            await check(2, 470);
            await send(child, height(920), target(100));
            await check(3, 100);
            await send(child, height(5500));
            await check(3);
            await send(child, target(4900));
            await check(4, 4900);
            await send(sibling, height(1120));
            await check(4);
            assert.equal(await b.evaluate((el) => el.clientHeight), 1120);
            await child.locator('input').fill('Example');
            await a.evaluate((el) => (el.style.maxHeight = '480px'));
            await send(child, height(1520), target(850));
            await check(4);
            assert.equal(await size(), 480);
            await a.evaluate((el) => (el.style.maxHeight = ''));
            await check(4);
            assert.equal(await child.locator('input').inputValue(), 'Example');
            await a.evaluate((el) => (el.hidden = true));
            await a.evaluate((el) => (el.style.display = 'none'));
            await send(child, target(1400));
            await check(4);
            await a.evaluate((el) => {
                el.hidden = false;
                el.style.display = 'block';
            });
            await check(4);
            await send(child, target(1190));
            await check(5, 1190);
            // Already on screen (300 px below the aligned spot): leave it alone.
            await send(child, target(1490));
            await check(5);
            await p.evaluate(() => {
                const el = document.querySelector('iframe');
                const last = new MessageEvent('message', {
                    origin: 'https://forms.example',
                    data: { type: 'finalforms:scrollto', top: 5 }
                });
                Object.defineProperty(last, 'source', {
                    value: el.contentWindow
                });
                dispatchEvent(last);
                el.replaceWith(el.cloneNode());
            });
            await settle();
            assert.equal(await calls(), 5);
        });
    }
    console.log(
        'PASS exact guide snippets, two forms, delay, shrink, cap, sticky header, hidden and removed frames'
    );
}

// jsdom cannot measure overflow. Render the real tab strip in the LWC engine
// with long labels and no field data, translations or pinned header observers.
async function checkTabOverflow(browser) {
    const { transformSync } = require('@lwc/compiler');
    const src = path.join(__dirname, '../../force-app/main/default/lwc');
    const read = (file) => fs.readFileSync(path.join(src, file), 'utf8');
    const imports = {
        lwc: '/engine.js',
        'c/finalNavTabs': '/finalNavTabs.js',
        'c/finalAfterSubmit': '/finalAfterSubmit.js',
        'lightning/formattedRichText': '/zones.js',
        'c/finalViewDestination': '/destination.js',
        'c/finalLayoutZones': '/zones.js',
        'c/finalTranslate': '/translate.js',
        'c/finalStuck': '/stuck.js'
    };
    const files = {
        '/engine.js': fs.readFileSync(
            path.join(
                __dirname,
                '../../node_modules/@lwc/engine-dom/dist/index.js'
            ),
            'utf8'
        ),
        '/destination.js': read('finalViewDestination/finalViewDestination.js'),
        '/zones.js':
            "import {LightningElement,api} from 'lwc';export default class Zones extends LightningElement {@api sections;@api zones;}",
        '/translate.js': 'export const t = key => key;',
        '/stuck.js':
            'export const observePinTop = ()=>()=>{}, observeStuck=()=>()=>{};',
        '/finalNavTabs.scoped.css': 'export default undefined;'
    };
    for (const name of ['finalNavTabs', 'finalAfterSubmit']) {
        for (const ext of ['js', 'html', 'css']) {
            const file = name + '.' + ext;
            files['/' + file] = transformSync(read(name + '/' + file), file, {
                name,
                namespace: 'c',
                apiVersion: 66
            }).code;
        }
    }
    files['/zones.js'] = transformSync(files['/zones.js'], 'zones.js', {
        name: 'zones',
        namespace: 'c',
        apiVersion: 66
    }).code;
    files['/zones.html'] = transformSync(
        '<template></template>',
        'zones.html',
        { name: 'zones', namespace: 'c', apiVersion: 66 }
    ).code;
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    page.on('pageerror', (e) => console.error(e.message));
    try {
        const body = `<!doctype html><style>body{margin:0;--c-space-2:8px;--c-space-3:12px;--c-fs-nav:16px}</style>
        <script>window.process = {env:{NODE_ENV:'production'}};</script>
        <script type="importmap">${JSON.stringify({ imports })}</script>
        <script type="module">
        import {createElement} from 'lwc';
        import Tabs from 'c/finalNavTabs';
        import Confirmation from 'c/finalAfterSubmit';
        const el=createElement('c-final-nav-tabs',{is:Tabs});
        el.options={tabAlignment:'center',contentSized:true};
        el.pages=Array.from({length:16},(_,i)=>({id:'p'+i,name:'Long tab label '+i,sections:[]}));
        el.currentPageIndex=0;
        el.addEventListener('pagechange',e=>{
            el.currentPageIndex=e.detail.index;
            requestAnimationFrame(()=>el.focusDestination('tab'));
        });
        document.body.appendChild(el);
        const after=createElement('c-final-after-submit',{is:Confirmation});
        after.config={mode:'screen',message:'Received',buttonLabel:'Continue'};
        document.body.appendChild(after);
        </script>`;
        await page.route('https://tabs.example/**', (r) => {
            const file = new URL(r.request().url()).pathname;
            return r.fulfill(
                file === '/'
                    ? { contentType: 'text/html', body }
                    : {
                          contentType: 'text/javascript',
                          body: files[file] || 'export default undefined;'
                      }
            );
        });
        await page.goto('https://tabs.example/');
        for (const width of [600, 320]) {
            await page.setViewportSize({ width, height: 600 });
            const tabs = page.getByRole('tab');
            await tabs.first().focus();
            for (const [key, index] of [
                ['End', 15],
                ['Home', 0],
                ['ArrowLeft', 15],
                ['ArrowRight', 0]
            ]) {
                await page.keyboard.press(key);
                await page.waitForFunction(
                    (i) =>
                        document.querySelector('c-final-nav-tabs').shadowRoot
                            .activeElement?.dataset.index === String(i),
                    index
                );
                const box = await tabs.nth(index).boundingBox();
                assert.ok(
                    box.x >= -1 && box.x + box.width <= width + 1,
                    key + ' put tab outside ' + width + 'px at ' + box.x
                );
            }
        }
        console.log(
            'PASS centered tabs at 600 and 320 px with End, Home and both arrows'
        );
        const after = page.locator('c-final-after-submit');
        assert.ok(await after.evaluate((el) => el.focusStatus()));
        await page.keyboard.press('Tab');
        assert.equal(
            await after.evaluate((el) =>
                el.shadowRoot.activeElement?.textContent.trim()
            ),
            'Continue'
        );
        console.log('PASS confirmation focus and keyboard Continue');
    } finally {
        await page.close();
    }
}

module.exports = { snippet, checkSnippets, checkTabOverflow };
