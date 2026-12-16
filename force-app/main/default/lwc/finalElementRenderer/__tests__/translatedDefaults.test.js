import { createElement } from 'lwc';
import FinalElementRenderer from 'c/finalElementRenderer';
import { localizeSpec } from 'c/finalTranslate';
import { validateElement } from 'c/finalExpressionEngine';

function translated(element, entries) {
    const spec = {
        pages: [
            {
                sections: [
                    {
                        id: 's',
                        elements: [{ id: 'q', label: 'Service', ...element }]
                    }
                ]
            }
        ],
        translations: { fr: entries }
    };
    return localizeSpec(spec, 'fr').pages[0].sections[0].elements[0];
}
async function render(element) {
    const cmp = createElement('c-final-element-renderer', {
        is: FinalElementRenderer
    });
    cmp.element = element;
    document.body.appendChild(cmp);
    await Promise.resolve();
    return cmp.shadowRoot;
}
afterEach(() => {
    while (document.body.firstChild)
        document.body.removeChild(document.body.firstChild);
});
it('uses the same translated text on desktop, mobile and each accessible matrix cell while emitting numeric values', async () => {
    const el = translated(
        {
            type: 'matrix',
            config: { rows: [{ value: 'welcome', label: 'Welcome quality' }] }
        },
        {
            'el:q.point:1': 'Non',
            'el:q.point:2': 'Neutre',
            'el:q.point:3': 'Oui',
            'el:q.point:4': 'Absolument',
            'el:q.row:welcome': 'Accueil'
        }
    );
    const root = await render(el);
    const labels = (selector) =>
        [...root.querySelectorAll(selector)].map((n) => n.textContent.trim());
    expect(labels('.mx-col')).toEqual(['Non', 'Neutre', 'Oui', 'Absolument']);
    expect(labels('.mx-point-label')).toEqual(labels('.mx-col'));
    const selected = root.querySelector('button[data-value="3"]');
    expect(selected.getAttribute('aria-label')).toBe('Accueil — Oui');
    let answer;
    root.host.addEventListener('valuechange', (e) => {
        answer = e.detail.value;
    });
    selected.click();
    expect(answer).toEqual({ welcome: 3 });
});
it('renders default Likert, Yes/No and emoji labels in the selected language', async () => {
    const likert = await render(
        translated({ type: 'likert' }, { 'el:q.point:1': 'Pas du tout' })
    );
    expect(likert.querySelector('button').textContent.trim()).toBe(
        'Pas du tout'
    );
    const yes = await render(
        translated(
            { type: 'yesNo' },
            { 'el:q.yesLabel': 'Oui', 'el:q.noLabel': 'Non' }
        )
    );
    expect(yes.textContent).toContain('Oui');
    expect(yes.textContent).toContain('Non');
    const emoji = await render(
        translated(
            { type: 'emojiScale' },
            {
                'el:q.ui:VeryUnhappy': 'Mécontent',
                'question:EmojiOf': '{0}, {1} sur {2}'
            }
        )
    );
    expect(
        emoji.querySelector('[role="radio"]').getAttribute('aria-label')
    ).toBe('Mécontent, 1 sur 5');
});
it('keeps custom Other answer identity separate from its text and prompt', async () => {
    const root = await render(
        translated(
            {
                type: 'field',
                config: {
                    inputType: 'picklist',
                    optionStyle: 'chips',
                    renderAs: 'Radio_Buttons',
                    allowOther: true,
                    options: [{ value: 'a', label: 'Alpha' }]
                }
            },
            {
                'el:q.ui:Other': 'Autre',
                'el:q.ui:OwnAnswerPlaceholder': 'Précisez',
                'question:OtherAria': '{0} — votre réponse'
            }
        )
    );
    const choice = root.querySelector('[data-value="__other__"]');
    expect(choice.textContent.trim()).toBe('Autre');
    choice.click();
    await Promise.resolve();
    const input = root.querySelector('.choice-other');
    expect(input.placeholder).toBe('Précisez');
    expect(input.getAttribute('aria-label')).toBe('Service — votre réponse');
});
it('keeps address part names, search and required validation consistent', async () => {
    const el = translated(
        {
            type: 'field',
            required: true,
            config: { inputType: 'address', addressSearch: true },
            validation: [{ type: 'required' }]
        },
        {
            'el:q.ui:AddressStreet': 'Rue',
            'el:q.ui:AddressCity': 'Ville',
            'el:q.ui:AddressSearch': 'Trouver une adresse',
            'question:AddressPartRequired': '{0} obligatoire'
        }
    );
    const errors = validateElement(el, { street: 'Rue A' }, {});
    expect(errors).toEqual(['Ville obligatoire']);
    const root = await render({
        ...el,
        errors,
        address: { searchable: true, formId: 'demo' }
    });
    expect(root.querySelector('lightning-textarea').label).toBe('Rue');
    expect(root.querySelector('c-final-address-search').label).toBe(
        'Trouver une adresse'
    );
    expect(
        root.querySelector('lightning-input[data-part="city"]')
            .messageWhenValueMissing
    ).toBe('Ville obligatoire');
});
it('renders translated lookup placeholders, file prompts and ranking controls', async () => {
    const ref = await render(
        translated(
            { type: 'field', config: { inputType: 'reference' } },
            { 'el:q.placeholder': 'Rechercher' }
        )
    );
    expect(ref.querySelector('c-final-lookup').placeholder).toBe('Rechercher');
    const file = translated(
        { type: 'file', config: {} },
        { 'question:AddFile': 'Ajouter un fichier' }
    );
    expect((await render(file)).textContent).toContain('Ajouter un fichier');
    const staged = await render({
        ...file,
        upload: { staged: true, preview: true }
    });
    expect(
        staged
            .querySelector('c-final-file-upload')
            .shadowRoot.querySelector('lightning-button').label
    ).toBe('Ajouter un fichier');
    const rank = await render(
        translated(
            {
                type: 'ranking',
                config: {
                    options: [
                        { value: 'x', label: 'Speed' },
                        { value: 'y', label: 'Price' }
                    ]
                }
            },
            { 'el:q.opt:x': 'Vitesse', 'question:MoveUp': 'Monter {0}' }
        )
    );
    expect(rank.querySelector('[aria-label="Monter Vitesse"]')).not.toBeNull();
});
