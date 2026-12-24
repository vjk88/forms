import { LightningElement, api } from 'lwc';
import { DRAWINGS } from './drawings';

/**
 * Section-header icons (DESIGN_SYSTEM.md, "Icons"). Stroked in the current
 * colour, so they sit in the theme's accent and follow high-contrast mode.
 * The saved value is the plain key (`person`); a name this set doesn't know
 * (an old `utility:*` pick) draws nothing.
 */
export { DRAWINGS };

const known = (name) =>
    typeof name === 'string' &&
    Object.prototype.hasOwnProperty.call(DRAWINGS, name);

/** The drawing for a saved section icon, or null when this set doesn't know it. */
export function sectionIcon(name) {
    return known(name) ? { key: name, d: DRAWINGS[name] } : null;
}

export default class FinalSectionIcon extends LightningElement {
    @api name;
    get path() {
        const icon = sectionIcon(this.name);
        return icon ? icon.d : null;
    }
}
