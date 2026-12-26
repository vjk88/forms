import { readdirSync, readFileSync, existsSync } from 'fs';
import { join } from 'path';

/**
 * Salesforce's lookup field brings a rich text editor and a data table with
 * it. Public forms and surveys never show it, so it must stay out of what they
 * download: only c/finalStandardLookup may name it, and only a dynamic
 * import() may bring that component in.
 */
const LWC = join(__dirname, '..', '..');
const OWNER = 'finalStandardLookup';

const bundles = readdirSync(LWC).filter(
    (name) => name.startsWith('final') && name !== OWNER
);
const read = (name, ext) => {
    const file = join(LWC, name, `${name}.${ext}`);
    return existsSync(file) ? readFileSync(file, 'utf8') : '';
};
const markup = (name) => read(name, 'html').replace(/<!--[\s\S]*?-->/g, '');

describe('the standard lookup stays out of the first download', () => {
    it('no other final* template names Salesforce’s record form or field', () => {
        const heavy =
            /<lightning-(input-field|record-edit-form|record-form|record-picker)\b/;
        expect(bundles.filter((name) => heavy.test(markup(name)))).toEqual([]);
    });

    it('nobody brings the component in directly', () => {
        expect(
            bundles.filter(
                (name) =>
                    markup(name).includes('<c-final-standard-lookup') ||
                    /from\s+['"]c\/finalStandardLookup['"]/.test(
                        read(name, 'js')
                    )
            )
        ).toEqual([]);
    });

    it('the question component asks for it only when needed', () => {
        expect(read('finalElementRenderer', 'js')).toContain(
            "import('c/finalStandardLookup')"
        );
        expect(read('finalElementRenderer', 'js-meta.xml')).toContain(
            'lightning__dynamicComponent'
        );
    });
});
