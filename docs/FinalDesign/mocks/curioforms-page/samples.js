(() => {
    const root = document.getElementById('curioforms-page');
    for (const design of root.querySelectorAll('.identity')) {
        const pop = design.querySelector('.pop');
        const content = pop.querySelector('.content');
        const hero = design.querySelector('.hero');
        const mast = design.querySelector('.mast');
        const dismiss = pop.querySelector('[data-dismiss]');
        const ratings = design.querySelector('.ratings').cloneNode(true);
        const labels = design.querySelector('.labels').cloneNode(true);
        let origin;
        const subjects = [
            'Change my delivery address',
            'Replace a damaged item',
            'Check my refund'
        ];
        let last = 0;

        function show(title, subtitle, text) {
            if (pop.hidden) origin = document.activeElement;
            content.replaceChildren();
            const small = document.createElement('small');
            small.textContent = subtitle;
            const h = document.createElement('h3');
            h.textContent = title;
            content.append(small, h);
            if (text) {
                const message = document.createElement('p');
                message.textContent = text;
                content.append(message);
            }
            pop.hidden = false;
            hero.inert = mast.inert = true;
            dismiss.focus({ preventScroll: true });
        }
        function action(label, cb) {
            const btn = document.createElement('button');
            btn.className = 'action';
            btn.textContent = label;
            btn.addEventListener('click', cb);
            content.append(btn);
        }
        function close() {
            pop.hidden = true;
            mast.inert = hero.inert = false;
            origin?.focus({ preventScroll: true });
        }
        function support() {
            show('How can we help?', 'Sample support form');
            const label = document.createElement('label');
            label.textContent = 'Request';
            const options = document.createElement('select');
            for (const item of subjects) options.add(new Option(item, item));
            options.selectedIndex = last;
            label.append(options);
            content.append(label);
            action('Preview Salesforce Case', () => {
                last = options.selectedIndex;
                show(
                    'Case #0001042',
                    'Demo only · Nothing saved',
                    'Subject — ' + subjects[last] + ' · Status — New'
                );
                action('Edit request', support);
            });
        }
        function survey() {
            show('How did we do?', 'Sample survey · Nothing sent');
            content.append(ratings, labels);
        }
        function pricing() {
            show(
                'One plan for your org',
                'Proposed pricing',
                '$799 a year or $79 a month. All features included, with no extra charge per builder or response.'
            );
            action('Explore a sample form', support);
        }
        design.addEventListener('click', (event) => {
            const button = event.target.closest('button');
            if (event.target === pop || button === dismiss) return close();
            if (!button) return;
            const { panel, score } = button.dataset;
            if (panel === 'form') support();
            if (panel === 'survey') survey();
            if (panel === 'price') pricing();
            if (score) {
                show(
                    'Rating ' + score + ' out of 5',
                    'Sample survey response',
                    'This is how the rating would appear in Salesforce. Nothing was sent.'
                );
                action('Change rating', survey);
            }
        });
        design.addEventListener('keydown', (e) => {
            if (!pop.hidden && e.key === 'Escape') close();
        });
        if (globalThis.Tweak) {
            const state = {
                accent: getComputedStyle(design)
                    .getPropertyValue('--pop')
                    .trim(),
                scale: 100
            };
            const art = design.querySelector('.illustration');
            function paint() {
                design.style.setProperty('--pop', state.accent);
                art.style.transformOrigin = '50% 77%';
                art.style.transform = 'scale(' + state.scale / 100 + ')';
            }
            const controls = new Tweak({ container: design, onChange: paint });
            controls.addColorPicker(state, 'accent', { label: 'Accent' });
            controls.addSlider(state, 'scale', {
                label: 'Character size',
                min: 70,
                max: 106,
                unit: '%'
            });
        }
    }
})();
