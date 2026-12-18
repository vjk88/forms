/**
 * Studio icon guard (docs/FinalDesign/DESIGN_SYSTEM.md, "Icons").
 *
 * Every Studio icon is one of our own line drawings. There is no Salesforce
 * fallback, so a name without a drawing would show nothing: this test fails
 * first. It scans every final* component for
 *   - <c-final-studio-icon name="x"> in templates, and
 *   - `icon: 'x'` in scripts (names without a `utility:` prefix; a
 *     `utility:` name is a Salesforce icon for a Salesforce control),
 * and checks each one has a drawing. It also checks that no two question
 * types in "Add a question" share an icon.
 */
import { createElement } from 'lwc';
import FinalStudioIcon, { hasStudioIcon } from 'c/finalStudioIcon';

const fs = require('fs');
const path = require('path');

const LWC_ROOT = path.join(__dirname, '..', '..');

function sources() {
    const out = [];
    for (const dir of fs.readdirSync(LWC_ROOT)) {
        if (!dir.startsWith('final')) {
            continue;
        }
        for (const file of fs.readdirSync(path.join(LWC_ROOT, dir))) {
            if (/\.(js|html)$/.test(file)) {
                out.push({
                    file: `${dir}/${file}`,
                    text: fs.readFileSync(
                        path.join(LWC_ROOT, dir, file),
                        'utf8'
                    )
                });
            }
        }
    }
    return out;
}

describe('c-final-studio-icon', () => {
    afterEach(() => {
        while (document.body.firstChild) {
            document.body.removeChild(document.body.firstChild);
        }
    });

    it('has a drawing for every icon name a Studio screen asks for', () => {
        const missing = [];
        for (const { file, text } of sources()) {
            for (const m of text.matchAll(
                /<c-final-studio-icon[^>]*?\bname="([^"]+)"/g
            )) {
                if (!hasStudioIcon(m[1])) {
                    missing.push(`${file}: name="${m[1]}"`);
                }
            }
            if (!file.endsWith('.js')) {
                continue;
            }
            for (const line of text.split('\n')) {
                // a rating question's glyph (config.icon) is respondent data
                if (line.includes('config:')) {
                    continue;
                }
                for (const m of line.matchAll(/\bicon:\s*'([a-z_]+)'/g)) {
                    if (!hasStudioIcon(m[1])) {
                        missing.push(`${file}: icon '${m[1]}'`);
                    }
                }
            }
        }
        expect(missing).toEqual([]);
    });

    it('gives every question type in "Add a question" its own icon', () => {
        const text = fs.readFileSync(
            path.join(LWC_ROOT, 'finalFieldPalette', 'finalFieldPalette.js'),
            'utf8'
        );
        const byIcon = new Map();
        for (const m of text.matchAll(
            /type:\s*'([A-Za-z]+)',[\s\S]{0,200}?icon:\s*'([^']+)'/g
        )) {
            const [, type, icon] = m;
            byIcon.set(icon, [...(byIcon.get(icon) || []), type]);
        }
        expect(byIcon.size).toBeGreaterThan(20);
        const shared = [...byIcon]
            .filter(([, types]) => types.length > 1)
            .map(([icon, types]) => `${icon}: ${types.join(', ')}`);
        // the Image block and the Image choice question differ on purpose
        expect(shared).toEqual([]);
    });

    it('draws a line icon and never a Salesforce icon', async () => {
        const el = createElement('c-final-studio-icon', {
            is: FinalStudioIcon
        });
        el.name = 'yes_no';
        document.body.appendChild(el);
        await Promise.resolve();
        expect(el.shadowRoot.querySelector('svg.fw-line path')).toBeTruthy();
        el.name = 'utility:smiley_and_people';
        await Promise.resolve();
        expect(el.shadowRoot.querySelector('svg')).toBeNull();
        expect(el.shadowRoot.querySelector('lightning-icon')).toBeNull();
    });
});
