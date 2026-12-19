(() => {
    /* ------------------------------------------------------------------------
     1. Hero Sample Survey + Curious Eye-Tracking on Folded-Paper Mascot
     ------------------------------------------------------------------------ */
    const surveyPrompt = document.getElementById('hero-survey-prompt');
    const surveyResult = document.getElementById('hero-survey-result');
    const resultTitle = document.getElementById('hero-result-title');
    const resultNote = document.getElementById('hero-result-note');
    const resultChip = document.getElementById('hero-result-chip');
    const surveyReset = document.getElementById('hero-survey-reset');
    const pupils = document.getElementById('hero-mascot-pupils');
    const prefersReducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
    ).matches;

    const scoreCopy = {
        1: 'Triggers an instant Salesforce escalation Case so your team can follow up fast.',
        2: 'Flags the closed Case for a manager check-in right inside your org.',
        3: 'Recorded on the Case with a follow-up prompt to learn what could be smoother.',
        4: 'Saved cleanly to your CSAT report—no external export or CSV needed.',
        5: 'Saved straight to your org and ready to celebrate in your team dashboard.'
    };

    function lookAtScore(score) {
        if (!pupils || prefersReducedMotion) return;
        // Map scores 1..5 to a gentle pupil horizontal glance (-8px to +5px) and slight downward gaze
        const xOffsets = { 1: -8, 2: -4.5, 3: -1, 4: 2.5, 5: 5.5 };
        const dx = xOffsets[score] ?? 0;
        pupils.style.transform = `translate(${dx}px, 3px)`;
    }

    function resetGaze() {
        if (!pupils || prefersReducedMotion) return;
        pupils.style.transform = 'translate(0px, 0px)';
    }

    document
        .querySelectorAll('#hero-survey-card .ratings button')
        .forEach((btn) => {
            const score = Number(btn.dataset.score);
            btn.addEventListener('mouseenter', () => lookAtScore(score));
            btn.addEventListener('focus', () => lookAtScore(score));
            btn.addEventListener('mouseleave', resetGaze);
            btn.addEventListener('blur', resetGaze);
            btn.addEventListener('click', () => {
                resultTitle.textContent = `Rated ${score} out of 5`;
                resultNote.textContent = scoreCopy[score];
                resultChip.textContent = `Score__c = ${score}`;
                surveyPrompt.hidden = true;
                surveyResult.hidden = false;
                if (pupils && !prefersReducedMotion) {
                    pupils.style.transform = 'translate(0px, -2px)';
                }
                surveyReset.focus({ preventScroll: true });
            });
        });

    surveyReset?.addEventListener('click', () => {
        surveyResult.hidden = true;
        surveyPrompt.hidden = false;
        resetGaze();
    });

    /* ------------------------------------------------------------------------
     2. Interactive Theme & Layout Switcher ("Same form. Any look.")
     ------------------------------------------------------------------------ */
    const stage = document.getElementById('theme-preview-stage');
    const recipeReadout = document.getElementById('stage-recipe-readout');
    const stepText = document.getElementById('preview-step-text');
    const stepPct = document.getElementById('preview-step-pct');
    const prevBtn = document.getElementById('preview-prev-btn');
    const nextBtn = document.getElementById('preview-next-btn');
    const previewToast = document.getElementById('preview-toast');

    const themeLabels = {
        editorialIvory: 'Editorial Ivory',
        nordic: 'Nordic Minimalist',
        sandstone: 'Sandstone & Copper',
        tokyo: 'Tokyo Midnight',
        neoBrutalism: 'Neo-Brutalism'
    };

    const layoutLabels = {
        classic: 'Classic',
        stepped: 'Stepped',
        split: 'Split Hero'
    };

    let currentTheme = 'editorialIvory';
    let currentLayout = 'classic';
    let currentStep = 1;

    function syncPreviewState() {
        stage.dataset.theme = currentTheme;
        stage.dataset.layout = currentLayout;
        stage.dataset.step = String(currentStep);

        if (currentLayout === 'stepped') {
            prevBtn.hidden = currentStep === 1;
            nextBtn.textContent =
                currentStep === 1 ? 'Continue →' : 'Send request';
            stepText.textContent =
                currentStep === 1
                    ? 'Step 1 of 2 · Your request'
                    : 'Step 2 of 2 · Quick feedback';
            stepPct.textContent = currentStep === 1 ? '50%' : '100%';
        } else {
            prevBtn.hidden = true;
            nextBtn.textContent = 'Send request';
        }

        recipeReadout.innerHTML = `<strong>${themeLabels[currentTheme]}</strong> · ${layoutLabels[currentLayout]} layout · Published forms carry zero Nosy branding by default.`;
    }

    document.querySelectorAll('.theme-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
            currentTheme = btn.dataset.theme;
            document
                .querySelectorAll('.theme-pill')
                .forEach((b) =>
                    b.setAttribute('aria-checked', String(b === btn))
                );
            previewToast.textContent = '';
            syncPreviewState();
        });
    });

    document.querySelectorAll('.layout-seg button').forEach((btn) => {
        btn.addEventListener('click', () => {
            currentLayout = btn.dataset.layout;
            currentStep = 1;
            document
                .querySelectorAll('.layout-seg button')
                .forEach((b) =>
                    b.setAttribute('aria-checked', String(b === btn))
                );
            previewToast.textContent = '';
            syncPreviewState();
        });
    });

    document.querySelectorAll('.p-choice').forEach((btn) => {
        btn.addEventListener('click', () => {
            document
                .querySelectorAll('.p-choice')
                .forEach((b) =>
                    b.setAttribute('aria-checked', String(b === btn))
                );
        });
    });

    document.querySelectorAll('.p-nps-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document
                .querySelectorAll('.p-nps-btn')
                .forEach((b) => b.classList.toggle('is-selected', b === btn));
        });
    });

    prevBtn?.addEventListener('click', () => {
        currentStep = 1;
        previewToast.textContent = '';
        syncPreviewState();
    });

    nextBtn?.addEventListener('click', () => {
        if (currentLayout === 'stepped' && currentStep === 1) {
            currentStep = 2;
            previewToast.textContent = '';
            syncPreviewState();
            return;
        }
        previewToast.textContent =
            'Preview submitted · Demo only (nothing sent)';
    });

    syncPreviewState();

    /* ------------------------------------------------------------------------
     3. Live Form -> Salesforce Case Record Mapper
     ------------------------------------------------------------------------ */
    const demoForm = document.getElementById('case-demo-form');
    const demoSubject = document.getElementById('demo-subject');
    const demoName = document.getElementById('demo-name');
    const demoOrder = document.getElementById('demo-order');
    const recSubject = document.getElementById('rec-subject');
    const recPriority = document.getElementById('rec-priority');
    const recName = document.getElementById('rec-name');
    const recOrder = document.getElementById('rec-order');
    const recStatus = document.getElementById('rec-status');
    const recCaseNum = document.getElementById('rec-case-num');
    const recFoot = document.getElementById('rec-foot');
    const recCard = document.getElementById('case-record-card');

    let caseSeq = 1042;
    let currentPriority = 'High';

    function updateRecordPreview() {
        recSubject.textContent = demoSubject.value;
        recName.textContent = demoName.value.trim() || '—';
        recOrder.textContent = demoOrder.value.trim() || '—';
        recPriority.textContent = currentPriority;
        recPriority.className = 'prio-tag is-' + currentPriority.toLowerCase();
    }

    demoSubject?.addEventListener('change', updateRecordPreview);
    demoName?.addEventListener('input', updateRecordPreview);
    demoOrder?.addEventListener('input', updateRecordPreview);

    document.querySelectorAll('.priority-pills button').forEach((btn) => {
        btn.addEventListener('click', () => {
            currentPriority = btn.dataset.priority;
            document
                .querySelectorAll('.priority-pills button')
                .forEach((b) =>
                    b.setAttribute('aria-checked', String(b === btn))
                );
            updateRecordPreview();
        });
    });

    demoForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        caseSeq += 1;
        recCaseNum.textContent = `Case #000${caseSeq}`;
        recStatus.textContent = 'Created (Demo)';
        recStatus.classList.add('is-saved');
        recFoot.textContent = `Simulated Case #000${caseSeq} mapped directly from your form inputs. Nothing left your browser.`;
        recCard.classList.add('is-flash');
        window.setTimeout(() => recCard.classList.remove('is-flash'), 260);
    });

    /* ------------------------------------------------------------------------
     4. Pricing Yearly / Monthly Toggle
     ------------------------------------------------------------------------ */
    const priceFigure = document.getElementById('price-figure');
    const priceUnit = document.getElementById('price-unit');
    const priceSub = document.getElementById('price-sub');

    document.querySelectorAll('.bill-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const yearly = btn.dataset.billing === 'yearly';
            document.querySelectorAll('.bill-btn').forEach((b) => {
                const active = b === btn;
                b.classList.toggle('is-active', active);
                b.setAttribute('aria-pressed', String(active));
            });
            priceFigure.textContent = yearly ? '$799' : '$79';
            priceUnit.textContent = yearly ? '/ year' : '/ month';
            priceSub.textContent = yearly
                ? 'Per Salesforce org · Nearly two months free compared to monthly billing.'
                : 'Per Salesforce org · Billed monthly, leave any month. Or save $149 yearly.';
        });
    });

    /* ------------------------------------------------------------------------
     5. Modal (30-Day Trial / Security Facts / Brand Kit & Tile)
     ------------------------------------------------------------------------ */
    const modalBackdrop = document.getElementById('site-modal');
    const modalBody = document.getElementById('modal-body');
    const modalClose = document.getElementById('modal-close');
    let modalOrigin = null;

    const modalTemplates = {
        trial: `
      <span class="kicker kicker-teal">30-day free trial</span>
      <h3 id="modal-title">Install Nosy in your Salesforce org</h3>
      <p>Try every layout, look, logic rule, and Salesforce record mapping in a sandbox or production org for 30 days.</p>
      <ul class="modal-list">
        <li>Listed on Salesforce AgentExchange as <strong>Nosy: Forms and Surveys</strong></li>
        <li>One org plan afterward: <strong>$799/year</strong> or <strong>$79/month</strong></li>
        <li>No per-builder seats and no per-response charges</li>
      </ul>
      <button type="button" class="btn btn-primary btn-lg btn-full" data-close-modal>
        Got it (website preview)
      </button>
    `,
        security: `
      <span class="kicker kicker-teal">Plain-language security facts</span>
      <h3 id="modal-title">Nosy by name. Discreet by nature.</h3>
      <ul class="modal-list">
        <li><strong>Storage:</strong> Form configurations and submitted answers are saved in your own Salesforce org.</li>
        <li><strong>Access control:</strong> Salesforce profiles, permission sets, FLS, and sharing rules govern who builds forms and who sees responses.</li>
        <li><strong>External calls:</strong> Core forms require no external sync. Optional address autocomplete sends typed query text to Google Places only when enabled by an admin.</li>
        <li><strong>Accessibility:</strong> Designed with accessibility in mind, with keyboard navigation and high-contrast themes.</li>
      </ul>
      <button type="button" class="btn btn-primary btn-full btn-sm" data-close-modal>
        Close summary
      </button>
    `,
        brandkit: `
      <span class="kicker kicker-teal">Marketplace &amp; Brand Kit</span>
      <h3 id="modal-title">Nosy: Forms and Surveys</h3>
      <p>App icon scaling check (64px, 32px, and 16px) and primary folded-paper palette.</p>
      <div class="brandkit-preview">
        <img src="nosy-tile.svg" width="64" height="64" alt="Nosy 64px tile" />
        <div>
          <strong style="display:block;font-size:16px">Nosy: Forms and Surveys</strong>
          <span style="font-size:13px;color:#4d6b66">AgentExchange listing preview</span>
        </div>
        <div class="brandkit-scales" aria-label="Icon scales 32px and 16px">
          <img src="nosy-tile.svg" width="32" height="32" alt="32px icon" />
          <img src="nosy-tile.svg" width="16" height="16" alt="16px icon" />
        </div>
      </div>
      <div class="brandkit-swatches">
        <div class="kit-swatch"><span style="background:#063d37"></span>#063d37</div>
        <div class="kit-swatch"><span style="background:#0b766a"></span>#0b766a</div>
        <div class="kit-swatch"><span style="background:#def7ee"></span>#def7ee</div>
        <div class="kit-swatch"><span style="background:#ff795f"></span>#ff795f</div>
      </div>
    `
    };

    function openModal(key) {
        modalOrigin = document.activeElement;
        modalBody.innerHTML = modalTemplates[key] || modalTemplates.trial;
        modalBackdrop.hidden = false;
        modalClose.focus({ preventScroll: true });
    }

    function closeModal() {
        modalBackdrop.hidden = true;
        modalOrigin?.focus?.({ preventScroll: true });
    }

    document.addEventListener('click', (e) => {
        const trigger = e.target.closest('[data-open-modal]');
        if (trigger) {
            openModal(trigger.dataset.openModal);
            return;
        }
        if (
            e.target === modalBackdrop ||
            e.target.closest('[data-close-modal]')
        ) {
            closeModal();
        }
    });

    modalClose?.addEventListener('click', closeModal);
    document.addEventListener('keydown', (e) => {
        if (!modalBackdrop.hidden && e.key === 'Escape') closeModal();
    });
})();
