import { createElement } from 'lwc';
import FinalElementRenderer from 'c/finalElementRenderer';

/** The lookup's code can fail to arrive (the connection drops). The question
 *  must say so and offer a way back, never sit there empty. */
let mockOnline = false;
jest.mock('c/finalStandardLookup', () => {
    if (!mockOnline) throw new Error('offline');
    return jest.requireActual('c/finalStandardLookup');
});

const arrive = () => new Promise((resolve) => setTimeout(resolve, 0));

it('offers Try again, which brings the lookup in', async () => {
    const cmp = createElement('c-final-element-renderer', {
        is: FinalElementRenderer
    });
    cmp.element = {
        id: 'el_acc',
        type: 'field',
        label: 'Account',
        binding: { object: 'Case', field: 'AccountId' },
        config: { inputType: 'reference' }
    };
    document.body.appendChild(cmp);
    await arrive();
    const retry = () => cmp.shadowRoot.querySelector('.std-lookup-retry');
    expect(retry()).not.toBeNull();

    // still offline: the button stays
    retry().click();
    await arrive();
    expect(retry()).not.toBeNull();

    mockOnline = true;
    retry().click();
    await arrive();
    expect(retry()).toBeNull();
    const holder = cmp.shadowRoot.querySelector('.std-lookup > *');
    expect(
        holder.shadowRoot.querySelector('lightning-input-field')
    ).not.toBeNull();
});
