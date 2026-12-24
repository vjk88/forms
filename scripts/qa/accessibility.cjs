/* The accessibility check (docs/FinalDesign/specs/IMPL_PLAN_ACCESSIBILITY.md).
 *
 *   node scripts/qa/accessibility.cjs --host guest|lightning|studio --case R1|...|all
 *
 * Opens a real form in a real browser, replaces its questions IN MEMORY with
 * the ones in form-fixture.cjs, then uses the keyboard and reads what the
 * browser tells a screen reader (Chrome's accessibility tree). Every server
 * call that could write is stopped in the browser. See accessibility.md.
 *
 * Exit code 0 = every requested case ran and passed, 1 = a check failed,
 * 2 = something could not run (that is never a pass).
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execSync } = require('node:child_process');
const { patchSpecs, accessibilitySpec } = require('./form-fixture.cjs');

// ---- arguments ---------------------------------------------------------------
const arg = (name, fallback) => {
    const at = process.argv.indexOf(`--${name}`);
    return at >= 0 && process.argv[at + 1] ? process.argv[at + 1] : fallback;
};
const HOST = arg('host', 'guest');
const WANTED = arg('case', 'all').split(',');
const SITE = (arg('site', process.env.PHONE_CHECK_SITE) || '').replace(
    /\/$/,
    ''
);
const FORM_ID = arg('form-id', process.env.PHONE_CHECK_FORM_ID);
const ORG = arg('org', process.env.ACCESSIBILITY_ORG);
const WIDTH = Number(arg('width', '1280'));
const OUT = arg('out', fs.mkdtempSync(path.join(os.tmpdir(), 'a11y-check-')));
const HOSTS = ['guest', 'lightning', 'studio'];

const stop = (message) => {
    console.error(message);
    process.exit(2);
};

// ---- what the browser tells a screen reader --------------------------------------
/** Chrome's own accessibility tree, flattened, with the ignored nodes removed. */
async function tree(page) {
    const cdp = await page.context().newCDPSession(page);
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');
    await cdp.detach();
    const byId = new Map(nodes.map((n) => [n.nodeId, n]));
    const parentOf = (n) => {
        let p = byId.get(n.parentId);
        while (p && p.ignored) p = byId.get(p.parentId);
        return p ? p.nodeId : null;
    };
    const list = nodes
        .filter((n) => !n.ignored)
        .map((n) => ({
            id: n.nodeId,
            parent: parentOf(n),
            role: n.role ? n.role.value : '',
            name: n.name ? String(n.name.value || '').trim() : '',
            description: n.description
                ? String(n.description.value || '').trim()
                : '',
            value: n.value ? n.value.value : undefined,
            ...Object.fromEntries(
                (n.properties || []).map((p) => [`_${p.name}`, p.value.value])
            )
        }));
    const nodeOf = new Map(list.map((n) => [n.id, n]));
    return {
        all: (role, name) =>
            list.filter(
                (n) =>
                    n.role === role &&
                    (name === undefined ||
                        (name instanceof RegExp
                            ? name.test(n.name)
                            : n.name === name))
            ),
        inside: (n, ancestor) => {
            let p = nodeOf.get(n.parent);
            while (p && p !== ancestor) p = nodeOf.get(p.parent);
            return p === ancestor;
        },
        ancestors: (n) => {
            const out = [];
            let p = nodeOf.get(n.parent);
            while (p) {
                out.push(p);
                p = nodeOf.get(p.parent);
            }
            return out;
        }
    };
}

/** Where keyboard focus is: the element, then everything around it. */
const focusPath = (page) =>
    page.evaluate(() => {
        let el = document.activeElement;
        while (el && el.shadowRoot && el.shadowRoot.activeElement) {
            el = el.shadowRoot.activeElement;
        }
        const out = [];
        // The hidden page name draws its ring around the questions after it.
        const ringed = el?.classList.contains('page-focus-name')
            ? el.nextElementSibling
            : el;
        const style = el ? getComputedStyle(ringed) : null;
        const box = el ? ringed.getBoundingClientRect() : null;
        // Sides where a scroll box around it hides its ring (or its first line).
        const cut = new Set();
        const reach = el
            ? -parseFloat(getComputedStyle(ringed, '::after').left) *
                  (el.currentCSSZoom || 1) || 0
            : 0;
        const pageRoots = [el, document.body, document.documentElement];
        for (let n = el; n; n = n.assignedSlot || n.parentNode || n.host) {
            if (n.nodeType !== 1 || pageRoots.includes(n)) continue;
            if (getComputedStyle(n).overflowX === 'visible') continue;
            const edge = n.getBoundingClientRect();
            if (box.left - reach < edge.left - 1) cut.add('left');
            if (box.right + reach > edge.right + 1) cut.add('right');
            if (box.top - reach < edge.top - 1) cut.add('top');
        }
        for (let n = el; n; n = n.parentNode || n.host) {
            if (n.nodeType === 1) {
                out.push({
                    tag: n.tagName.toLowerCase(),
                    cls: typeof n.className === 'string' ? n.className : '',
                    role: n.getAttribute('role'),
                    label: n.getAttribute('aria-label'),
                    value: n.getAttribute('data-value')
                });
            }
        }
        return {
            path: out,
            text: el ? el.textContent.trim() : '',
            holds: el ? el.childElementCount : 0,
            ring:
                Boolean(el) &&
                [style, getComputedStyle(ringed, '::after')].some(
                    (look) =>
                        (look.outlineStyle !== 'none' &&
                            parseFloat(look.outlineWidth) > 0 &&
                            !/^(transparent|rgba\(.*, 0\))$/.test(
                                look.outlineColor
                            )) ||
                        (look.boxShadow !== 'none' && look.content !== 'none')
                ),
            cut: [...cut].join(' and '),
            top: box ? Math.round(box.top) : null,
            screen: window.innerHeight
        };
    });
const has = (focus, cls) =>
    focus.path.length > 0 && focus.path[0].cls.split(/\s+/).includes(cls);
const within = (focus, cls) =>
    focus.path.some((n) => n.cls.split(/\s+/).includes(cls));
const say = (focus) =>
    focus.path.length
        ? `${focus.path[0].tag}${focus.path[0].cls ? `.${focus.path[0].cls.trim().split(/\s+/).join('.')}` : ''}`
        : 'nothing';

const settle = (page) => page.waitForTimeout(500);
const button = (page, name) =>
    page.getByRole('button', { name, exact: true }).first();
const press = async (page, key) => {
    await page.keyboard.press(key);
    await settle(page);
};
const emailBox = (page) => page.getByRole('textbox', { name: 'Email' }).first();

// ---- the cases -------------------------------------------------------------------
/* Each run opens one page and collects named checks: t(name, passed, detail). */
const landsOn = {
    stepper: { panel: 'page-panel' },
    tabs: { panel: 'page-panel' },
    rail: { panel: 'page-panel' },
    splitHero: { panel: 'page-panel' },
    // These two can scroll the questions in a column of their own.
    'rail, long page': { panel: 'page-panel', layout: 'rail', long: true },
    'splitHero, long page': {
        panel: 'page-panel',
        layout: 'splitHero',
        long: true
    },
    // These two show one question at a time and move by themselves. A blocked
    // Next leaves focus on the button when the red question is already in view.
    oneAtATime: { panel: 'screen-panel', stays: true },
    'splitHero, one at a time': {
        panel: 'screen-panel',
        stays: true,
        layout: 'splitHero',
        layoutOptions: { paneFlow: 'oneAtATime' }
    }
};

const navigationRun = ([
    name,
    { panel, stays, layout, layoutOptions, long }
]) => ({
    name,
    height: 420, // Next is below the fold, as on a phone: the page must scroll up
    spec: {
        layout: layout || name,
        layoutOptions,
        pages: ['about', long ? 'choices' : 'scales', 'last']
    },
    async check(page, t) {
        const next = page
            .getByRole('button', { name: /^(Next|Continue)$/ })
            .first();
        await next.focus();
        await press(page, 'Enter');
        let at = await focusPath(page);
        if (stays) {
            const alert = (await tree(page)).all('alert').length;
            t(
                'a blocked Next announces the question to fix',
                alert > 0 && (await emailBox(page).isVisible()),
                'no alert'
            );
        } else {
            t(
                'a blocked Next puts focus on the question to fix',
                at.path[0]?.tag === 'input',
                `focus is on ${say(at)}`
            );
        }
        await emailBox(page).fill('test');
        await next.focus();
        await press(page, 'Enter');
        at = await focusPath(page);
        const landed = has(at, 'page-focus-name');
        const never = 'the new page never got focus';
        t('Next puts focus on the new page', landed, `focus is on ${say(at)}`);
        t(
            'the keyboard focus on the new page can be seen',
            landed && at.ring && !at.cut,
            !landed ? never : at.ring ? `cut off: ${at.cut}` : 'no outline'
        );
        await t.photo('keyboard');
        const title = long ? 'Choices' : stays ? 'Your ratings' : 'Scales';
        // A screen reader reads out all of whatever takes focus.
        t(
            'the new page says its name and nothing else',
            landed && at.text === title && at.holds === 0,
            `it says "${at.text.slice(0, 80)}"`
        );
        t(
            'the new page starts on screen',
            landed && at.top >= 0 && at.top < at.screen,
            landed ? `its top is at ${at.top}px of ${at.screen}px` : never
        );
        await press(page, 'Tab');
        at = await focusPath(page);
        t(
            'the next Tab reaches the first answer on the new page',
            at.path[0]?.role === 'radio' && within(at, panel),
            `Tab went to ${say(at)}`
        );
        await button(page, 'Back').focus();
        await press(page, 'Enter');
        at = await focusPath(page);
        t(
            'Back puts focus on the page it returns to',
            has(at, 'page-focus-name'),
            `focus is on ${say(at)}`
        );
        await next.click();
        await settle(page);
        at = await focusPath(page);
        t(
            'a mouse click on Next draws no box around the page',
            !(has(at, 'page-focus-name') && at.ring),
            'the page shows an outline after a click'
        );
    }
});

const progressRun = (showStepCount) => ({
    name: showStepCount ? 'step count shown' : 'step count hidden',
    spec: {
        layout: 'stepper',
        layoutOptions: { mode: 'progressBar', showStepCount },
        pages: ['about', 'scales', 'last']
    },
    async check(page, t) {
        const bars = (await tree(page)).all('progressbar');
        t('there is exactly one progress bar', bars.length === 1, bars.length);
        const bar = bars[0] || {};
        t(
            'it is called "Form progress"',
            bar.name === 'Form progress',
            bar.name
        );
        t(
            'it says "Step 1 of 3"',
            bar._valuetext === 'Step 1 of 3',
            bar._valuetext
        );
    }
});

const single = [
    ['Campus chips', 'chips'],
    ['Campus cards', 'cards'],
    ['Campus pictures', 'pictures']
];
/** Every message on screen, and those a screen reader reads out at once. */
const messages = (page) =>
    page.evaluate(() => {
        const shown = [];
        const spoken = [];
        const walk = (root) => {
            for (const el of root.querySelectorAll('*')) {
                if (el.shadowRoot) walk(el.shadowRoot);
                const text = el.textContent.trim();
                if (!text || !el.getClientRects().length) continue;
                if (el.classList.contains('field-error')) shown.push(text);
                if (el.getAttribute('role') === 'alert') spoken.push(text);
            }
        };
        walk(document);
        return { shown, spoken };
    });

const errorsRun = (layout) => ({
    name: `several mistakes at once, ${layout}`,
    spec: { layout, pages: ['choices', 'last'] },
    async check(page, t) {
        const first = 'Studied here before is required.';
        await button(page, layout === 'scroll' ? 'Send' : 'Next').focus();
        await press(page, 'Enter');
        let { shown, spoken } = await messages(page);
        t(
            'every empty question shows its message',
            shown.length >= 6,
            `${shown.length} messages`
        );
        t(
            'only the question you land on is read out',
            spoken.join() === first,
            `read out: ${spoken.join(' ') || 'nothing'}`
        );
        // on and off again: the person's own change brings its message back
        const chip = page
            .getByRole('group', { name: /^Visit chips/ })
            .getByRole('button')
            .first();
        await chip.focus();
        await press(page, 'Space');
        await press(page, 'Space');
        ({ shown, spoken } = await messages(page));
        t(
            'an answer you change yourself still speaks',
            spoken.join() === `${first},Visit chips is required.`,
            `read out: ${spoken.join(' ') || 'nothing'}`
        );
    }
});

const choicesRun = {
    name: 'required cues and radio behavior',
    spec: { pages: ['choices'] },
    async check(page, t) {
        let ax = await tree(page);
        for (const [name, look] of single) {
            const group = ax.all('radiogroup', name)[0];
            t(`one-answer ${look}: a named radio group`, Boolean(group), name);
            t(
                `one-answer ${look}: announced as required`,
                Boolean(group && group._required),
                'no required state'
            );
            const radios = group
                ? ax.all('radio').filter((r) => ax.inside(r, group))
                : [];
            t(
                `one-answer ${look}: every option is a radio`,
                radios.length >= 3,
                `${radios.length} radios`
            );
        }
        for (const name of ['Visit chips', 'Visit cards', 'Visit pictures']) {
            // in the name: NVDA skips a description here (heard 2026-12-24)
            const group = ax.all('group', new RegExp(`^${name}`))[0];
            t(
                `several-answer ${name.slice(6)}: a group whose name says required`,
                /required/i.test(group?.name),
                `name "${group?.name}"`
            );
            const toggles = group
                ? ax.all('button').filter((b) => ax.inside(b, group))
                : [];
            t(
                `several-answer ${name.slice(6)}: options stay on/off buttons`,
                toggles.length >= 3 &&
                    toggles.every((b) => b._pressed !== undefined),
                `${toggles.length} buttons`
            );
        }

        // Salesforce's own checkbox group
        const boxes = ax.all('group', /Visit boxes/)[0];
        t(
            'several-answer checkboxes: a group that says required',
            /required/i.test(`${boxes?.name} ${boxes?.description}`),
            `"${boxes?.name}", description "${boxes?.description}"`
        );

        const radio = (group, name) =>
            page
                .getByRole('radiogroup', { name: group, exact: true })
                .getByRole('radio', { name, exact: true })
                .first();
        const present = (locator) => locator.count().then(Boolean);
        const checked = (locator) =>
            locator.getAttribute('aria-checked').then((v) => v === 'true');

        const yes = radio('Studied here before', 'Yes');
        if (await present(yes)) {
            await yes.focus();
            await press(page, 'ArrowRight');
            const no = radio('Studied here before', 'No');
            t(
                'Yes/No: the right arrow moves to No and picks it',
                (await checked(no)) &&
                    (await focusPath(page)).path[0]?.value === 'false',
                'arrow keys do nothing'
            );
            await press(page, 'ArrowRight');
            t('Yes/No: arrows wrap around', await checked(yes), 'no wrap');
            await press(page, 'Space');
            t(
                'Yes/No: Space keeps the picked answer picked',
                await checked(yes),
                'Space cleared the answer'
            );
        } else {
            t('Yes/No: a named radio group', false, 'not found');
        }

        for (const [name, look] of single) {
            const first = radio(name, look === 'pictures' ? /^North/ : 'North');
            if (!(await present(first))) {
                t(`one-answer ${look}: arrow keys`, false, 'not radios yet');
                continue;
            }
            await first.focus();
            await press(page, 'ArrowRight');
            const at = await focusPath(page);
            t(
                `one-answer ${look}: the right arrow moves and picks`,
                at.path[0]?.value === 'south',
                `focus is on ${say(at)}`
            );
        }

        const other = radio('Campus chips', 'Other…');
        if (await present(other)) {
            await radio('Campus chips', 'Online').focus();
            await press(page, 'ArrowRight');
            let at = await focusPath(page);
            t(
                'Other: arrowing onto it stays on the radio',
                at.path[0]?.role === 'radio' && (await checked(other)),
                `focus is on ${say(at)}`
            );
            await press(page, 'Tab');
            at = await focusPath(page);
            t(
                'Other: Tab enters its text box',
                has(at, 'choice-other'),
                `Tab went to ${say(at)}`
            );
            await page.keyboard.type('Evening');
            await page.keyboard.press('Shift+Tab');
            await press(page, 'ArrowLeft');
            await press(page, 'ArrowRight');
            const box = page.locator('.choice-other').first();
            t(
                'Other: typed text survives arrowing away and back',
                (await box.count()) > 0 &&
                    (await box.inputValue()) === 'Evening',
                'the text was wiped'
            );
        } else {
            t('Other: is a radio', false, 'not a radio yet');
        }
    }
};

const matrixRun = {
    name: 'two matrices in two entries',
    spec: { pages: ['matrices'] },
    async check(page, t) {
        const ax = await tree(page);
        const rows = ax.all('radiogroup', 'Clarity');
        t('all four rows are there', rows.length === 4, `${rows.length} rows`);
        for (const name of ['Teaching', 'Facilities']) {
            const groups = ax
                .all('group', name)
                .filter((g) => rows.some((r) => ax.inside(r, g)));
            t(
                `the rows under "${name}" sit in a group with that name`,
                groups.length === 2,
                `${groups.length} of 2`
            );
        }
        t(
            'every row is announced as required',
            rows.length > 0 && rows.every((r) => r._required),
            'a row has no required state'
        );
        const ids = ax.all('radio').filter((r) => /\bclarity\b/.test(r.name));
        t('no raw row IDs in the names', ids.length === 0, ids[0]?.name);
    }
};

const descriptionRun = {
    name: 'instructions on a text question',
    spec: { pages: ['descriptions', 'scales'], layout: 'stepper' },
    async check(page, t) {
        const read = async () =>
            (await tree(page)).all('textbox', /^\*?\s*Text field$/)[0];
        let box = await read();
        t('the box is called "Text field"', Boolean(box), 'not found');
        t(
            'its instructions are read with it',
            /Include code 123/.test(box?.description || ''),
            `description "${box?.description || ''}"`
        );
        await button(page, 'Next').click();
        await settle(page);
        box = await read();
        t(
            'the error is read with it too',
            /Text field is required/.test(box?.description || ''),
            `description "${box?.description || ''}"`
        );
        t(
            'the instructions are still there beside the error',
            /Include code 123/.test(box?.description || ''),
            `description "${box?.description || ''}"`
        );
    }
};

/** Every other kind of question, by the control that has to say it. */
const everyKindRun = {
    name: 'instructions on every kind of question',
    spec: { pages: ['described'] },
    async check(page, t) {
        const ax = await tree(page);
        const kinds = [
            ['Text field', 'textbox'],
            ['Email field', 'textbox'],
            ['Date field', 'textbox', 'combobox', 'Date'], // a phone gets its own picker
            ['Text area', 'textbox'],
            ['Dropdown field', 'combobox'],
            ['Radio group', 'radiogroup', 'group'],
            ['Chip choice', 'radiogroup'],
            ['Card choice', 'radiogroup'],
            ['Single checkbox', 'checkbox'],
            ['Toggle field', 'checkbox', 'switch'],
            ['Slider field', 'slider'],
            ['Rating 5', 'radiogroup', 'group'],
            ['Opinion 5', 'radiogroup', 'group'],
            ['Emoji 5', 'radiogroup', 'group'],
            ['Zero to ten', 'radiogroup', 'group'],
            ['Likert question', 'radiogroup'],
            ['Yes or no', 'radiogroup'],
            ['Ranking question', 'list'],
            ['Matrix question', 'group'],
            ['Several boxes', 'group'],
            ['Home address', 'group'],
            ['Picture choice', 'radiogroup']
        ];
        for (const [label, ...roles] of kinds) {
            const heard = roles.flatMap((role) =>
                ax.all(role).filter((n) => n.name.includes(label))
            );
            t(
                `${label}: its instructions are read with it`,
                // Salesforce's own radio and checkbox groups can only say it
                // in their name
                heard.some((n) =>
                    `${n.name} ${n.description}`.includes(`About ${label}`)
                ),
                heard.length
                    ? heard
                          .map((n) => `${n.role} "${n.description || ''}"`)
                          .join(', ')
                    : 'the control was not found'
            );
        }
    }
};

const consentRun = {
    name: 'consent label and terms',
    spec: { pages: ['consent'] },
    async check(page, t) {
        const label = 'I agree to the privacy policy';
        let ax = await tree(page);
        const box = ax.all('checkbox').find((c) => c.name.includes(label));
        t('the checkbox is named by the author’s label', Boolean(box), 'no');
        const words = page.getByText(label, { exact: true });
        const visible = [];
        for (let i = 0; i < (await words.count()); i++) {
            const at = await words.nth(i).boundingBox();
            visible.push(Boolean(at && at.width > 5 && at.height > 5));
        }
        t(
            'the author’s label can be seen',
            visible.includes(true),
            'it is only in the code'
        );
        t(
            'the terms are read as its description',
            /answers for a year/.test(box?.description || ''),
            `description "${box?.description || ''}"`
        );
        const link = ax.all('link', 'full terms')[0];
        t(
            'the link is outside the checkbox label',
            Boolean(link) &&
                !ax
                    .ancestors(link)
                    .some((n) => ['LabelText', 'checkbox'].includes(n.role)),
            'the link sits inside the label'
        );
        const line = await page
            .getByRole('link', { name: 'full terms' })
            .first()
            .evaluate((el) => getComputedStyle(el).textDecorationLine);
        t(
            'the link is underlined, not only coloured',
            line === 'underline',
            line
        );
        await t.photo('terms');
        t(
            'an older form with no label says "Consent"',
            ax.all('checkbox', 'Consent').length === 1,
            ax
                .all('checkbox')
                .map((c) => `"${c.name}"`)
                .join(', ')
        );
        const ticked = async () =>
            String(
                (await tree(page))
                    .all('checkbox')
                    .find((c) => c.name.includes(label))?._checked
            );
        const seen = [];
        for (let i = 0; i < 2; i++) {
            await words.last().click();
            await settle(page);
            seen.push(await ticked());
        }
        t(
            'clicking the label ticks the box, and again unticks it',
            seen.join() === 'true,false',
            seen.join()
        );
    }
};

const fileRun = (staged) => ({
    name: staged ? 'upload right away' : 'upload with the form',
    spec: { pages: ['files'], staged },
    async check(page, t) {
        const ax = await tree(page);
        for (const name of ['Transcript', 'Proof of address']) {
            if (staged) {
                const group = ax.all('group', new RegExp(name))[0];
                t(`${name}: a group with that name`, Boolean(group), 'missing');
                if (name === 'Transcript') {
                    t(
                        `${name}: its name says required`,
                        /required/i.test(group?.name),
                        `name "${group?.name}"`
                    );
                }
            } else {
                const control = ax.all('button', new RegExp(name))[0];
                t(
                    `${name}: the upload button says which question it is`,
                    Boolean(control),
                    ax
                        .all('button')
                        .map((b) => `"${b.name}"`)
                        .join(', ')
                );
                t(
                    `${name}: its file types are in the description`,
                    /pdf/i.test(control?.description || ''),
                    `description "${control?.description || ''}"`
                );
            }
        }
    }
});

const insertRun = {
    name: 'put an answer or a record field in a text',
    spec: { pages: ['words'] },
    async check(page, t) {
        await select(page, 'b_words');
        const editor = page.locator('c-final-answer-text-editor').first();
        const opener = editor.getByRole('button', { name: 'Insert answer' });
        const items = () => page.getByRole('menuitem').allInnerTexts();
        const text = () => editor.locator('.ql-editor').first().innerText();
        const pickItem = async (name) => {
            await opener.focus();
            await press(page, 'Enter');
            for (let i = 0; i < 12; i++) {
                const at = await page.evaluate(() => {
                    let el = document.activeElement;
                    while (el?.shadowRoot?.activeElement)
                        el = el.shadowRoot.activeElement;
                    return el?.innerText || '';
                });
                if (at.includes(name)) return true;
                await page.keyboard.press('ArrowDown');
                await page.waitForTimeout(120);
            }
            return false;
        };

        let ax = await tree(page);
        const button = ax.all('button', 'Insert answer in Text')[0];
        t(
            'the menu button says which text it is for, and opens a menu',
            button?._hasPopup === 'menu' || button?._hasPopup === 'true',
            ax
                .all('button')
                .map((b) => b.name)
                .filter((name) => /insert/i.test(name))
                .join(', ')
        );
        const found = await pickItem('First name');
        t(
            'Enter opens the menu, arrows reach the question',
            found,
            (await items()).join(', ')
        );
        await press(page, 'Enter');
        await settle(page);
        t(
            'Enter puts it in the text',
            /\{First name\}/.test(await text()),
            await text()
        );
        const typed = (await focusPath(page)).path[0];
        t(
            'and typing goes on in the text',
            /ql-editor/.test(typed?.cls || ''),
            say(await focusPath(page))
        );

        t(
            'arrows reach "Choose a field…"',
            await pickItem('Choose a field'),
            (await items()).join(', ')
        );
        await press(page, 'Enter');
        const dialog = page.getByRole('dialog').last();
        await dialog
            .getByLabel('Backup words (optional)')
            .waitFor({ timeout: 10000 })
            .catch(() => {});
        await page.waitForTimeout(1500);
        ax = await tree(page);
        const box = ax.all('dialog')[0];
        t('it opens a dialog with a name', Boolean(box?.name), 'no name');
        const inside = await dialog
            .evaluate((el) => {
                let at = document.activeElement;
                while (at?.shadowRoot?.activeElement)
                    at = at.shadowRoot.activeElement;
                for (
                    let n = at;
                    n;
                    n = n.assignedSlot || n.parentNode || n.host
                )
                    if (n === el) return true;
                return false;
            })
            .catch(() => false);
        t('the keyboard is inside it', inside, say(await focusPath(page)));
        for (const [role, name, about] of [
            ['combobox', /^\*?\s*Field/, null],
            ['textbox', /^Backup words/, /when the field is blank/],
            ['checkbox', /^Show to people/, /Anyone who opens the link/]
        ]) {
            const control = ax.all(role, name)[0];
            t(
                `"${String(name)
                    .replace(/[^A-Za-z ]/g, '')
                    .trim()}" is named${about ? ', with its explanation' : ''}`,
                control && (!about || about.test(control.description)),
                control
                    ? `description "${control.description}"`
                    : ax
                          .all(role)
                          .map((n) => `"${n.name}"`)
                          .join(', ') || `no ${role}`
            );
        }
        await t.photo('dialog');
        const problems = await scan(page);
        t(
            'the axe scanner finds nothing in the Studio with it open',
            problems.length === 0,
            [...new Set(problems)].slice(0, 6).join(' | ')
        );
        await press(page, 'Escape');
        await settle(page);
        t(
            'Escape closes it, back on the menu button',
            (await page.getByRole('dialog').count()) === 0 &&
                (await opener.evaluate(
                    (el) => el.getRootNode().activeElement === el
                )),
            say(await focusPath(page))
        );
    }
};
const NEXT_PAGE = 'https://example.com/next';
// A guest's Send gets a pretend reply; the Studio's is a preview.
const endingRun = (mode) => ({
    name: mode === 'toast' ? 'Toast and go' : 'thank-you page',
    spec: {
        pages: ['about'],
        completion: {
            mode,
            title: 'All done',
            buttonGoesTo: 'url',
            buttonUrl: NEXT_PAGE,
            redirectTo: 'url',
            redirectUrl: NEXT_PAGE,
            // left over from the countdown, removed 2026-12-24
            autoRedirect: true,
            redirectDelay: 1
        }
    },
    async check(page, t) {
        const visits = [];
        page.on('request', (r) => {
            if (r.url() === NEXT_PAGE) visits.push(Date.now());
        });
        await emailBox(page).fill('test');
        const pressed = Date.now();
        await button(page, 'Send').click();
        const done = page.locator('c-final-after-submit').first();
        await done.waitFor();
        const goes = HOST === 'guest' ? 1 : 0; // a preview goes nowhere
        if (mode === 'toast') {
            await page.waitForTimeout(3000);
            t(
                goes
                    ? 'opens the next page at once'
                    : 'the preview goes nowhere',
                visits.length === goes && !(visits[0] - pressed > 1200),
                `${visits.length} visits, ${visits[0] - pressed} ms after Send`
            );
            return;
        }
        await page.waitForTimeout(7000);
        const text = await done.innerText();
        t(
            'stays, and never says it will leave',
            !visits.length && /All done/.test(text) && !/next page/.test(text),
            `${visits.length} visits, "${text.replace(/\s+/g, ' ')}"`
        );
        await t.photo('thanks');
        const problems = await scan(page);
        t('the axe scanner finds nothing', !problems.length, problems.join());
        const next = done.getByRole('button', { name: 'Continue' });
        await next.focus();
        await press(page, 'Enter');
        await page.waitForTimeout(600);
        t(
            goes ? 'Continue opens the next page' : 'the preview goes nowhere',
            visits.length === goes,
            `${visits.length} visits`
        );
    }
});

const languageRun = {
    name: 'French form',
    spec: {
        pages: ['about'],
        french: true,
        completion: {
            mode: 'toast',
            redirectTo: 'url',
            redirectUrl: NEXT_PAGE
        }
    },
    query: HOST === 'lightning' ? 'c__lang=fr_CA' : 'lang=fr_CA',
    async check(page, t) {
        const label = page
            .getByText('Adresse courriel', { exact: false })
            .first();
        t('the form is in French', (await label.count()) > 0, 'still English');
        const languageAt = (locator) =>
            locator.evaluate((el) => {
                for (let n = el; n; n = n.parentNode || n.host) {
                    if (n.nodeType === 1 && n.getAttribute('lang')) {
                        return `${n.getAttribute('lang')} on ${n.tagName.toLowerCase()}`;
                    }
                }
                return 'none';
            });
        const lang = (await label.count()) ? await languageAt(label) : 'none';
        t(
            'the form tells screen readers it is French Canadian',
            /^fr-CA on (?!html)/.test(lang),
            `language is ${lang}`
        );
        const menu = page.locator('c-final-language-menu select');
        const now = () =>
            page
                .locator('c-final-form-viewer')
                .first()
                .evaluate((el) => el.getAttribute('lang'));
        const codes = await menu
            .locator('option')
            .evaluateAll((all) => all.map((o) => o.value));
        // away and straight back, before the other language arrived (so this
        // goes first: later on, both are remembered)
        await menu.selectOption(codes.find((c) => c.startsWith('en')));
        await menu.selectOption(codes.find((c) => c.startsWith('fr')));
        await page.waitForTimeout(3000);
        t(
            'switching away and straight back stays French',
            (await now()) === 'fr-CA' && (await label.isVisible()),
            `${await now()}`
        );
        const said = [];
        for (const start of ['en', 'fr']) {
            await menu.selectOption(codes.find((c) => c.startsWith(start)));
            await page.waitForTimeout(3000);
            said.push(await now());
        }
        t(
            'picking another language in the menu changes it, and back',
            /^en/.test(said[0]) && said[1] === 'fr-CA',
            said.join()
        );
        if (HOST !== 'guest') return; // nothing is sent; only the site gets a pretend reply
        await page
            .getByRole('textbox', { name: /Adresse courriel/ })
            .first()
            .fill('test');
        await button(page, 'Send').click();
        await page.waitForTimeout(600);
        const line = page.locator('.redirect-line').first();
        const text = (await line.count()) ? await line.innerText() : '';
        t(
            'the redirect line is translated, not hard-coded English',
            text !== '' && !/Redirecting|Taking you/.test(text),
            `"${text}"`
        );
    }
};

// -- Studio
const openMode = (page, name) =>
    page.locator('.st-modes button', { hasText: name }).first().click();
const select = async (page, id) => {
    await openMode(page, 'Build');
    await page.locator(`[data-nav][data-id="${id}"]`).first().click();
    await page.waitForTimeout(900);
};

const blankConsentRun = {
    name: 'a consent without a label stops Publish',
    hosts: ['studio'],
    spec: { pages: ['consent'] },
    async check(page, t) {
        await page
            .getByRole('button', { name: /^Publish/ })
            .first()
            .click();
        const dialog = page.getByRole('dialog').last();
        const why = dialog.getByText(
            'Enter a checkbox label for this consent question.'
        );
        await why.waitFor({ timeout: 20000 }).catch(() => {});
        const count = await why.count();
        t('the dialog says so, once', count === 1, `${count} times`);
        t(
            'its Publish button is off',
            await dialog
                .getByRole('button', { name: /^Publish/ })
                .isDisabled()
                .catch(() => false),
            'it can still be pressed'
        );
        await t.photo('dialog');
        await dialog
            .getByRole('button', { name: /^Go to/ })
            .first()
            .press('Enter')
            .catch(() => {});
        await page.waitForTimeout(900);
        t(
            'Go there opens that question’s settings',
            (await page.getByText('Consent text', { exact: true }).count()) > 0,
            'its settings did not open'
        );
    }
};

/** Section headings and questions of the page on show in Structure. */
const structure = (page) =>
    page
        .locator('c-final-builder-canvas .bc-scroll [data-nav]')
        .evaluateAll((all) => all.map((el) => el.dataset.id).join());
const moveButton = (page) =>
    page.locator('c-final-builder-canvas .bc-move').first();
const spokenMove = (page) =>
    page.locator('c-final-builder-canvas [role="status"]').innerText();

const moveRun = {
    name: 'move a question to another page by keyboard',
    spec: { pages: ['about', 'descriptions', 'last'] },
    async check(page, t) {
        await select(page, 'e_mail');
        const move = page.getByRole('button', { name: /^Move.*Email/ }).first();
        const found = (await move.count()) > 0;
        t('a selected question has a Move button', found, 'dragging only');
        if (!found) return;
        await t.photo('selected');
        await move.focus();
        await press(page, 'Enter');
        const dialog = page.getByRole('dialog').last();
        const list = (name) => dialog.getByRole('combobox', { name });
        t(
            'it opens a dialog that asks for a page, a section and a position',
            (await list('Page').count()) === 1 &&
                (await list('Section').count()) === 1 &&
                (await list('Position').count()) === 1,
            (await tree(page))
                .all('combobox')
                .map((c) => `"${c.name}"`)
                .join(', ')
        );
        const problems = await scan(page);
        t(
            'the axe scanner finds nothing in the Studio with it open',
            problems.length === 0,
            [...new Set(problems)].slice(0, 6).join(' | ')
        );
        await press(page, 'Escape');
        const at = await focusPath(page);
        t(
            'Escape returns to the Move button',
            /bc-move/.test(at.path[0]?.cls || ''),
            `focus is on ${say(at)}`
        );
        t('and nothing moved', (await structure(page)) === 's_about,e_mail');

        // Contact's Email → Finish › Anything else, before Note
        await press(page, 'Enter');
        const chosen = (name) =>
            list(name).evaluate((el) => el.selectedOptions[0]?.innerText || '');
        const pickNext = async (name, wanted) => {
            await list(name).focus();
            for (let n = 0; n < 6; n++) {
                if ((await chosen(name)).includes(wanted)) break;
                await press(
                    page,
                    name === 'Position' && n === 0 ? 'Home' : 'ArrowDown'
                );
            }
            return chosen(name);
        };
        const said = [
            await pickNext('Page', 'Finish'),
            await chosen('Section'),
            await pickNext('Position', 'Note')
        ];
        t(
            'arrows pick the page and the position',
            /Finish/.test(said[0]) &&
                /Anything else/.test(said[1]) &&
                /Before .Note/.test(said[2]),
            said.join(' | ')
        );
        await t.photo('dialog');
        await dialog.getByRole('button', { name: 'Move', exact: true }).focus();
        await press(page, 'Enter');
        t(
            'it lands before Note, on the page it went to',
            (await structure(page)) === 's_last,e_mail,e_note',
            await structure(page)
        );
        const landed = await focusPath(page);
        t(
            'focus is on the moved question',
            /bc-select/.test(landed.path[0]?.cls || ''),
            `focus is on ${say(landed)}`
        );
        t(
            'a screen reader hears where it went',
            /Email moved to Finish, Anything else, before Note/.test(
                await spokenMove(page)
            ),
            await spokenMove(page)
        );
    }
};

const moveClicksRun = {
    name: 'move a section with clicks only',
    spec: { pages: ['about', 'last'] },
    async check(page, t) {
        await select(page, 's_about');
        await moveButton(page).click();
        await settle(page);
        const dialog = page.getByRole('dialog').last();
        // native lists: the browser draws them, on top of everything
        const list = (name) => dialog.getByRole('combobox', { name });
        await list('Page').selectOption({ label: 'Page 2 · Finish' });
        await settle(page);
        await list('Position').selectOption({ index: 0 });
        await dialog.getByRole('button', { name: 'Move', exact: true }).click();
        await settle(page);
        const after = await structure(page);
        t(
            'the whole section moved, to the start of that page',
            after === 's_about,e_mail,s_last,e_note',
            after
        );
        await page.getByRole('button', { name: /^Undo/ }).first().click();
        await settle(page);
        await openMode(page, 'Build');
        await page.locator('[data-nav][data-id="pg_about"]').first().click();
        await settle(page);
        const back = await structure(page);
        t('one Undo puts it back', back === 's_about,e_mail', back);
    }
};

const moveOptionRun = {
    name: 'move an answer option without dragging',
    spec: { pages: ['choices'] },
    async check(page, t) {
        await select(page, 'e_chips');
        const labels = () =>
            page
                .locator('c-final-property-panel .pp-optrow [data-field=label]')
                .evaluateAll((all) => all.map((el) => el.value).join());
        const before = (await labels()).split(',');
        const menu = (name) =>
            page.getByRole('button', { name: `Move ${name}`, exact: true });
        const first = before[0];
        t(
            'every option has a Move menu named after it',
            (await menu(first).count()) === 1 &&
                (await menu(before[1]).count()) === 1,
            before.join()
        );
        await menu(first).scrollIntoViewIfNeeded();
        await t.photo('rows');
        await menu(first).focus();
        await press(page, 'Enter');
        await t.photo('menu');
        const up = page.getByRole('menuitem', { name: 'Move up' }).first();
        t(
            'Move up is off for the first option',
            (await up.getAttribute('aria-disabled')) === 'true',
            await up.evaluate((el) => el.outerHTML)
        );
        const choose = async (name) => {
            for (let n = 0; n < 4; n++) {
                const on = (await focusPath(page)).path[0];
                const text = await page.evaluate(() => {
                    let el = document.activeElement;
                    while (el?.shadowRoot?.activeElement)
                        el = el.shadowRoot.activeElement;
                    return el?.innerText || '';
                });
                if (on && text.includes(name)) break;
                await page.keyboard.press('ArrowDown');
                await page.waitForTimeout(120);
            }
            await press(page, 'Enter');
        };
        const onMenuOf = (name) =>
            menu(name).evaluate((el) => el.getRootNode().activeElement === el);
        await choose('Move down');
        t(
            'Move down swaps it with the next',
            (await labels()) === [before[1], first, ...before.slice(2)].join(),
            await labels()
        );
        t(
            'focus stays on the menu of the option that moved',
            await onMenuOf(first),
            say(await focusPath(page))
        );
        await press(page, 'Enter');
        await choose('Move up');
        t(
            'the same menu moves it straight back',
            (await labels()) === before.join() && (await onMenuOf(first)),
            await labels()
        );
        const x = page.getByRole('button', {
            name: `Remove ${first}`,
            exact: true
        });
        t('the × is still there', (await x.count()) === 1, 'gone');
    }
};

const opensChooser = async (page, input, key) => {
    // Listen for the whole visit: the browser only reports file windows while
    // someone listens, and Enter is quicker than switching that on per press.
    if (!page.listensForFiles) {
        page.listensForFiles = true;
        page.on('filechooser', () => {});
        await page.waitForTimeout(300);
    }
    await input.focus().catch(() => {});
    const focused = await input.evaluate(
        (el) => el.getRootNode().activeElement === el
    );
    if (!focused) return 'the keyboard cannot reach it';
    const chooser = page
        .waitForEvent('filechooser', { timeout: 2500 })
        .catch(() => null);
    await page.keyboard.press(key);
    const opened = await chooser;
    if (!opened) return 'the file window did not open';
    await opened.setFiles([]);
    return '';
};
/** The input is out of sight, so the label around it has to show the focus. */
const labelRing = async (input) => {
    await input.focus();
    return input.evaluate((el) => {
        const look = getComputedStyle(el.closest('label'));
        return (
            look.outlineStyle === 'solid' && parseFloat(look.outlineWidth) > 1
        );
    });
};
const imageRun = {
    name: 'choose a picture for an option',
    spec: { pages: ['choices'] },
    async check(page, t) {
        await select(page, 'q_pic');
        const inputs = page.locator(
            'c-final-property-panel .pp-optrow input[type="file"]'
        );
        const count = await inputs.count();
        t('every option has an upload control', count === 3, `${count} of 3`);
        if (count < 2) return;
        for (const [index, key] of [
            [0, 'Enter'],
            [1, 'Space']
        ]) {
            const problem = await opensChooser(page, inputs.nth(index), key);
            t(
                `option ${index + 1}: ${key} opens the file window`,
                !problem,
                problem
            );
        }
        t(
            'the focused option shows a ring',
            await labelRing(inputs.nth(1)),
            'nothing shows where the keyboard is'
        );
        await t.photo('focus');
        // Hidden controls have no accessible name, so read what is exposed.
        const ax = await tree(page);
        const named = ax
            .all('button')
            .filter((b) => /upload/i.test(b.name) && /South/.test(b.name));
        t(
            'each upload control says which option it is for',
            named.length > 0,
            'they are all just "Upload", or not exposed'
        );
    }
};

const imageBlockRun = {
    name: 'choose a picture for an image block',
    spec: { pages: ['last'], imageBlock: true },
    async check(page, t) {
        await select(page, 's_image');
        const input = page
            .locator('c-final-property-panel .pp-upload input[type="file"]')
            .first();
        t('there is an upload control', (await input.count()) > 0, 'missing');
        if (!(await input.count())) return;
        for (const key of ['Enter', 'Space']) {
            const problem = await opensChooser(page, input, key);
            t(`${key} opens the file window`, !problem, problem);
        }
        t(
            'the focused button shows a ring',
            await labelRing(input),
            'nothing shows where the keyboard is'
        );
        await t.photo('focus');
    }
};

const themeRun = {
    name: 'theme gallery',
    spec: { pages: ['about'] },
    async check(page, t) {
        await openMode(page, 'Design');
        const change = page.getByRole('button', { name: 'Change theme' });
        await change.first().waitFor({ timeout: 30000 });
        const inPreview = () =>
            page.locator('c-final-theme-card .tc-preview button').count();
        t(
            'the small theme picture holds no buttons',
            (await inPreview()) === 0,
            `${await inPreview()} buttons`
        );
        await change.first().click();
        const cards = page.locator('c-final-theme-gallery c-final-theme-card');
        await cards.first().waitFor({ timeout: 30000 });
        await settle(page);
        t(
            'no theme card has a button inside a button',
            (await inPreview()) === 0,
            `${await inPreview()} buttons in ${await cards.count()} cards`
        );
        const nested = (await scan(page, ['nested-interactive'])).length;
        t('the axe scanner agrees', nested === 0, `${nested} cards`);
    }
};

// -- the axe scanner
/** What the scanner finds inside our own components, as "rule: element" lines.
 *  Salesforce's header around the form is not ours to pass or fail. */
async function scan(page, rules) {
    await page.evaluate(require('axe-core').source);
    return page.evaluate(
        async ([only, tags]) => {
            const ours = (el) => {
                for (let n = el; n; n = n.parentNode || n.host) {
                    if (/^C-FINAL-/.test(n.tagName || '')) return true;
                }
                return false;
            };
            // The upload button is called "Add a file — Transcript"; the size
            // and types under it are its description. axe wants every visible
            // word in the name, WCAG 2.5.3 leaves format hints out of it. Only
            // this button, and only while its name starts with its own words.
            const hintIsNotLabel = (rule, el) =>
                rule === 'label-content-name-mismatch' &&
                el.matches('.block-file-frame[aria-describedby]') &&
                el
                    .getAttribute('aria-label')
                    .startsWith(
                        el.querySelector('.block-file-prompt').innerText
                    );
            const result = await window.axe.run(document, {
                resultTypes: ['violations'],
                elementRef: true,
                runOnly: only
                    ? { type: 'rule', values: only }
                    : { type: 'tag', values: tags }
            });
            return result.violations.flatMap((v) =>
                v.nodes
                    .filter(
                        (n) =>
                            ours(n.element) && !hintIsNotLabel(v.id, n.element)
                    )
                    .map((n) => `${v.id}: ${n.target.flat().pop()}`)
            );
        },
        [rules || null, ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']]
    );
}
const scanRun = (layout) => ({
    name: layout,
    spec: {
        layout,
        layoutOptions: layout === 'stepper' ? { mode: 'progressBar' } : {},
        pages: [
            'about',
            'scales',
            'choices',
            'matrices',
            'calculated',
            'described',
            'consent',
            'files'
        ]
    },
    async check(page, t) {
        const found = await scan(page);
        t(
            'the axe scanner finds nothing on the first screen',
            found.length === 0,
            [...new Set(found)].slice(0, 6).join(' | ')
        );
    }
});

const FORMS = ['guest', 'lightning'];
const STUDIO = ['studio'];
const CASES = {
    R1: {
        title: 'Next and Back land on the new page',
        hosts: [...FORMS, ...STUDIO], // Studio: the preview in Design
        runs: Object.entries(landsOn).map(navigationRun)
    },
    R2: {
        title: 'Matrix questions have a name',
        hosts: FORMS,
        runs: [matrixRun]
    },
    R3: {
        title: 'Instructions and consent are read with the answer',
        hosts: [...FORMS, ...STUDIO], // Studio: its preview, and Publish
        runs: [descriptionRun, everyKindRun, consentRun, blankConsentRun]
    },
    R4: {
        title: 'Required choices and uploads are announced',
        hosts: FORMS,
        runs: [choicesRun, fileRun(false), fileRun(true)]
    },
    ERRORS: {
        title: 'Several mistakes at once: one is read out',
        hosts: [...FORMS, ...STUDIO], // Studio: the preview in Design
        runs: [errorsRun('stepper'), errorsRun('scroll')]
    },
    R5: {
        title: 'Move without dragging',
        hosts: STUDIO,
        runs: [moveRun, moveClicksRun, moveOptionRun]
    },
    R6: {
        title: 'Choose pictures with the keyboard',
        hosts: STUDIO,
        runs: [imageRun, imageBlockRun]
    },
    R7a: {
        title: 'The form tells its language',
        hosts: FORMS,
        runs: [languageRun]
    },
    INSERT: {
        title: 'Insert answer and its field dialog work by keyboard',
        hosts: STUDIO,
        runs: [insertRun]
    },
    ENDING: {
        title: 'Nobody is moved on while they read the thank-you page',
        hosts: ['guest', ...STUDIO],
        runs: [endingRun('screen'), endingRun('toast')]
    },
    R7b: {
        title: 'Untranslated passages tell their language',
        hosts: [],
        deferred: 'scheduled separately, after slice 7a'
    },
    R8: {
        title: 'The progress bar has a name',
        hosts: FORMS,
        runs: [progressRun(false), progressRun(true)]
    },
    R9: {
        title: 'Theme cards hold no buttons',
        hosts: STUDIO,
        runs: [themeRun]
    },
    SCAN: {
        title: 'axe scanner, all seven layouts',
        hosts: FORMS,
        runs: [
            'scroll',
            'stepper',
            'tabs',
            'rail',
            'accordion',
            'oneAtATime',
            'splitHero'
        ].map(scanRun)
    }
};

// ---- opening a form --------------------------------------------------------------
// Only calls that read may reach the server. Anything else is stopped, so a new
// Apex method is blocked until someone adds it here on purpose.
const READS =
    /^(get|list|describe|find|resolve|runtimeLabels|needsAttention|load|forPublish|fitsTable|check|compatibility|canCreate|orgName|usersById|addressStatus|status$|guestTicket)/;

function serverCalls(request) {
    const body = request.postData() || '';
    try {
        const json = JSON.parse(body); // the public site
        return json.method ? [json.method] : [];
    } catch {
        /* Lightning sends a form body */
    }
    const message = new URLSearchParams(body).get('message');
    if (!message) return [];
    try {
        return JSON.parse(message)
            .actions.map((a) => a.params && a.params.method)
            .filter(Boolean);
    } catch {
        return ['unreadable'];
    }
}

async function guard(page, run, blocked) {
    const change = (spec) => {
        accessibilitySpec(spec, run.spec);
        if (run.spec.imageBlock) {
            spec.pages[0].sections.push({
                id: 's_image',
                block: true,
                style: 'plain',
                columns: 1,
                elements: [
                    { id: 'b_image', type: 'image', binding: null, config: {} }
                ]
            });
        }
    };
    // 'aborted' leaves the form on screen, so what it said can still be read
    await page.route(/example\.com/, (route) => route.abort('aborted'));
    await page.route(
        /webruntime\/api\/apex\/execute|\/aura(\?|$)/,
        async (route) => {
            try {
                const calls = serverCalls(route.request());
                if (calls.includes('submitGuest')) {
                    // Pretend it was saved, so the page after Send can be read.
                    blocked.push('submitGuest');
                    return await route.fulfill({
                        json: {
                            returnValue: { success: true, childCount: 0 },
                            cacheable: false
                        }
                    });
                }
                const write = calls.find((name) => !READS.test(name));
                if (write) {
                    blocked.push(write);
                    return await route.abort('failed');
                }
                if (!calls.some((name) => /Spec|loadStudio/.test(name))) {
                    return await route.continue();
                }
                const response = await route.fetch();
                const text = await response.text();
                return await route.fulfill({
                    response,
                    body: JSON.stringify(patchSpecs(JSON.parse(text), change))
                });
            } catch {
                return route.abort('failed').catch(() => {});
            }
        }
    );
}

const signedInPath = {
    lightning: `/lightning/n/Final_P0_Test?c__formId=${FORM_ID}`,
    // the Studio opens on its own page, or inside Lightning (--studio-in tab)
    studio:
        arg('studio-in', 'page') === 'tab'
            ? `/lightning/n/Final_Studio?c__formId=${FORM_ID}`
            : `/apex/FinalStudio?c__formId=${FORM_ID}`
};
const ready = {
    guest: '.field-label, .sec-title',
    lightning: '.field-label, .sec-title',
    studio: '.st-modes button:not([disabled])'
};

/** Signs in once. The address is a one-time key: never print or save it. */
async function signIn(context) {
    let key;
    try {
        const out = execSync(
            `sf org open --url-only --json --target-org ${ORG} --path "${signedInPath[HOST]}"`,
            { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
        );
        key = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1))
            .result.url;
    } catch {
        throw new Error(`could not sign in to "${ORG}" (run: sf org display)`);
    }
    const page = await context.newPage();
    try {
        await page.goto(key, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForURL(
            (url) => url.href.includes(signedInPath[HOST].split('?')[0]),
            { timeout: 60000 }
        );
        return page.url();
    } catch {
        throw new Error('the sign-in page did not lead to the form');
    } finally {
        await page.close();
    }
}

async function openRun(browser, shared, address, id, run) {
    const size = { width: WIDTH, height: 900 };
    const context = shared || (await browser.newContext({ viewport: size }));
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    if (run.height && HOST !== 'studio')
        await page.setViewportSize({
            width: WIDTH,
            // Salesforce's own header takes 180px; a docked side rail needs
            // room below it (see "Found on the way" in the evidence log)
            height: run.height + (HOST === 'lightning' && WIDTH > 540 ? 260 : 0)
        });
    const checks = [];
    const blocked = [];
    const file = `${HOST}-${id}-${run.name.replace(/\W+/g, '-')}`;
    let trouble = null;
    try {
        await guard(page, run, blocked);
        const glue = address.includes('?') ? '&' : '?';
        await page.goto(run.query ? `${address}${glue}${run.query}` : address, {
            waitUntil: 'domcontentloaded',
            timeout: 60000
        });
        await page
            .locator(ready[HOST])
            .first()
            .waitFor({ state: 'visible', timeout: 60000 })
            .catch(() => {
                throw new Error('the form did not appear');
            });
        await page.waitForTimeout(1200);
        const note = (name, ok, detail) =>
            checks.push({
                name,
                ok: Boolean(ok),
                detail: String(detail ?? '')
            });
        note.photo = (moment) =>
            page.screenshot({ path: path.join(OUT, `${file}-${moment}.png`) });
        await run.check(page, note);
        if (!checks.length) trouble = 'nothing was checked';
    } catch (error) {
        trouble = String(error.message || error).split('\n')[0];
    }
    await page
        .screenshot({ path: path.join(OUT, `${file}.png`) })
        .catch(() => {});
    await (shared ? page : context).close();
    return { id, run: run.name, checks, trouble, blocked };
}

/** Runs the jobs a few at a time, keeping their order in the report. */
async function pool(jobs, size, work) {
    const results = [];
    let next = 0;
    await Promise.all(
        Array.from({ length: Math.min(size, jobs.length) }, async () => {
            while (next < jobs.length) {
                const index = next;
                next += 1;
                results[index] = await work(jobs[index]);
            }
        })
    );
    return results;
}

// ---- the verdict (pure: --self-test feeds it bad results) ----------------------------
/** 0 = all passed, 1 = a check failed, 2 = something never ran. */
function verdict(results, missing) {
    if (missing.length || !results.length) return 2;
    if (results.some((r) => r.trouble || !r.checks.length)) return 2;
    return results.some((r) => r.checks.some((c) => !c.ok)) ? 1 : 0;
}

/** Which cases to run on this host, which don't apply, which can't be had. */
function plan(wanted, host) {
    const all = wanted.includes('all');
    const run = [];
    const skipped = [];
    const missing = [];
    for (const id of all ? Object.keys(CASES) : wanted) {
        const entry = CASES[id];
        if (!entry) {
            missing.push(`${id}: no such case`);
        } else if (entry.hosts.includes(host)) {
            run.push(id);
        } else {
            const why = entry.deferred || `runs on ${entry.hosts.join(', ')}`;
            (all ? skipped : missing).push(`${id}: ${why}`);
        }
    }
    return { run, skipped, missing };
}

function selfTest() {
    const good = () => [{ checks: [{ ok: true }], trouble: null }];
    const expect = [
        ['a clean run', verdict(good(), []), 0],
        ['a failed check', verdict([{ checks: [{ ok: false }] }], []), 1],
        ['a page that broke', verdict([{ checks: [], trouble: 'x' }], []), 2],
        [
            'a failure beside a page that broke',
            verdict(
                [{ checks: [{ ok: false }] }, { checks: [], trouble: 'x' }],
                []
            ),
            2
        ],
        ['a run that checked nothing', verdict([{ checks: [] }], []), 2],
        ['no runs at all', verdict([], []), 2],
        ['a case that is not here', verdict(good(), ['R7b']), 2],
        ['R7b asked for by name', plan(['R7b'], 'guest').missing.length, 1],
        ['R7b inside "all"', plan(['all'], 'guest').missing.length, 0],
        [
            'a Studio case on the guest site',
            plan(['R5'], 'guest').missing.length,
            1
        ]
    ];
    for (const name of [
        'saveDraftChecked',
        'publishSpecChecked',
        'submitForm',
        'submitGuest',
        'uploadRequest',
        'uploadImage',
        'deleteForm',
        'addressSuggest',
        'somethingNew'
    ]) {
        expect.push([`server call ${name}`, READS.test(name), false]);
    }
    const wrong = expect.filter(([, got, want]) => got !== want);
    if (wrong.length) {
        console.error(
            `self-test FAILED:\n - ${wrong.map(([n, g, w]) => `${n}: got ${g}, expected ${w}`).join('\n - ')}`
        );
        process.exit(1);
    }
    console.log(`self-test OK: ${expect.length} verdicts are right.`);
}

// ---- run -------------------------------------------------------------------------
async function main() {
    if (!HOSTS.includes(HOST)) stop(`--host must be ${HOSTS.join(', ')}`);
    if (!FORM_ID) stop('Set PHONE_CHECK_FORM_ID, or pass --form-id');
    if (HOST === 'guest' && !SITE)
        stop('Set PHONE_CHECK_SITE, or pass --site https://<site>.my.site.com');
    if (HOST !== 'guest' && !/^[\w.@-]+$/.test(ORG || ''))
        stop('Set ACCESSIBILITY_ORG, or pass --org <alias of the QA org>');
    let chromium;
    try {
        ({ chromium } = require('playwright'));
        require.resolve('axe-core');
    } catch {
        stop('Run `npm ci` and `npx playwright install chromium` first.');
    }

    const { run, skipped, missing } = plan(WANTED, HOST);
    const jobs = run.flatMap((id) =>
        CASES[id].runs
            .filter((r) => !r.hosts || r.hosts.includes(HOST))
            .map((r) => ({ id, r }))
    );
    const browser = await chromium.launch({ headless: true });
    let results = [];
    try {
        let shared = null;
        let address = `${SITE}/form?formId=${FORM_ID}`;
        if (HOST !== 'guest' && jobs.length) {
            // One sign-in for every run: a second one signs the first out.
            shared = await browser.newContext({
                viewport: { width: WIDTH, height: 900 }
            });
            address = await signIn(shared);
        }
        results = await pool(jobs, 6, ({ id, r }) =>
            openRun(browser, shared, address, id, r)
        );
    } catch (error) {
        missing.push(String(error.message || error).split('\n')[0]);
    } finally {
        await browser.close();
    }

    for (const id of run) {
        console.log(`\n${id}  ${CASES[id].title}`);
        for (const r of results.filter((x) => x.id === id)) {
            const failed = r.checks.filter((c) => !c.ok);
            console.log(
                `  ${r.trouble ? 'COULD NOT RUN' : failed.length ? 'FAIL' : 'pass'}  ${r.run} (${r.checks.length - failed.length} of ${r.checks.length})${r.trouble ? `: ${r.trouble}` : ''}`
            );
            failed.forEach((c) =>
                console.log(
                    `        ✗ ${c.name}${c.detail ? ` [${c.detail}]` : ''}`
                )
            );
        }
    }
    skipped.forEach((s) => console.log(`\nnot on this host  ${s}`));
    missing.forEach((m) => console.log(`\nCOULD NOT RUN  ${m}`));
    const code = verdict(results, missing);
    fs.writeFileSync(
        path.join(OUT, `${HOST}.json`),
        JSON.stringify(
            { host: HOST, width: WIDTH, code, results, skipped, missing },
            null,
            2
        )
    );
    console.log(
        `\n${['OK: every check passed', 'FAILED', 'INCOMPLETE: not a pass'][code]}. Screenshots and results: ${OUT}`
    );
    process.exit(code);
}

if (process.argv.includes('--self-test')) {
    selfTest();
} else {
    main().catch((error) => {
        console.error(String(error.message || error).split('\n')[0]);
        process.exit(2);
    });
}
