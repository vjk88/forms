(() => {
    const root = document.getElementById('nosy-study');
    const source = root.querySelector('[data-look="check"]');
    const designs = {
        check: {
            name: 'Page',
            file: 'check.svg',
            line: 'The folded corner turns the character into a form. The nose marks it complete.'
        },
        ink: {
            name: 'Ink',
            file: 'ink.png',
            line: 'The closest to the original sketch. The nose echoes the coral center of the “o”.',
            alt: 'An illustrated mint character with a coral nose peers over a sample survey.'
        },
        felt: {
            name: 'Felt',
            file: 'felt.png',
            line: 'A tactile version for campaigns with a flat icon for small sizes.',
            alt: 'A needle-felted mint character resting its nose and fingers on a sample survey.'
        }
    };
    const nodes = {};
    const base = source.cloneNode(true);
    function setup(key, el) {
        const info = designs[key];
        nodes[key] = el;
        if (key !== 'check') {
            el.dataset.variant = info.name;
            el.dataset.look = key;
            el.setAttribute('aria-label', info.name + ' identity');
            el.querySelector('.logo').src = key + '-wordmark.svg';
            el.querySelectorAll('.kit img').forEach(
                (img) => (img.src = key + '-tile.svg')
            );
            el.querySelector('.tile').alt = info.name + ' marketplace tile';
            const art = el.querySelector('.illustration img');
            art.src = info.file;
            art.alt = info.alt;
            el.hidden = true;
            source.parentNode.append(el);
        }
    }
    Object.keys(designs).forEach((key) =>
        setup(key, key === 'check' ? source : base.cloneNode(true))
    );
    const valid = (key) => Object.hasOwn(designs, key);
    function select(key) {
        if (!valid(key)) key = 'check';
        root.querySelectorAll('[data-pick]').forEach((el) =>
            el.setAttribute('aria-pressed', String(el.dataset.pick === key))
        );
        Object.keys(nodes).forEach((name) => {
            nodes[name].hidden = key !== name;
            nodes[name].querySelector('.pop').hidden = true;
        });
        root.querySelector('#getmark').href = key + '-wordmark.svg';
        root.querySelector('#getart').href = designs[key].file;
        root.querySelector('#gettile').href = key + '-tile.svg';
        root.querySelector('#note').textContent = designs[key].line;
    }
    root.querySelectorAll('[data-pick]').forEach((el) =>
        el.addEventListener('click', () => {
            location.hash = el.dataset.pick;
            select(el.dataset.pick);
        })
    );
    window.addEventListener('hashchange', () => select(location.hash.slice(1)));
    select(location.hash.slice(1));
})();
