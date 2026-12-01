(() => {
    document.querySelectorAll('[data-job-type-field]').forEach(root => {
        const type = root.querySelector('[name="jobType"]');
        const end = root.querySelector('[data-job-end]');
        const form = type.form;
        const durationSummary = root.querySelector('[data-duration-summary]');
        const durationWarning = root.querySelector('[data-duration-warning]');
        const durationConfirm = root.querySelector('[data-duration-confirm]');
        let reviewedSchedule = '';
        function update() {
            const multi = type.value === 'multi-day';
            const help = root.querySelector('[data-job-type-help]');
            if(help) { const source = type.selectedOptions[0]?.dataset.help || help.dataset.defaultHelp; help.textContent = window.ttsTranslate?.(source) || source; }
            end.required = true;
            for (const control of form.querySelectorAll('#preferredDateInput, #preferredTimeInput')) control.required = true;
            const date = form.querySelector('#preferredDateInput');
            const time = form.querySelector('#preferredTimeInput');
            const nativeStart = form.querySelector('input[name="schedule"][type="datetime-local"]');
            const start = nativeStart?.value || (date?.value && time?.value ? date.value + 'T' + time.value : '');
            end.min = start;
            let error = '';
            if (end.value && start) {
                if (end.value <= start) error = 'Choose a finish after the work start.';
                else if (multi && end.value.slice(0, 10) <= start.slice(0, 10)) error = 'Multi-Day Job must finish on a later date.';
                else if (!multi && end.value.slice(0, 10) !== start.slice(0, 10)) error = 'Short and Long Jobs must finish on their start date.';
            }
            end.setCustomValidity(window.ttsTranslate?.(error) || error);
            if (durationWarning && durationConfirm && durationSummary) {
                const key = [type.value, start, end.value].join('|');
                if (key !== reviewedSchedule) { durationConfirm.checked = false; reviewedSchedule = key; }
                const minutes = Math.round((Date.parse(end.value + 'Z') - Date.parse(start + 'Z')) / 60000);
                const valid = Boolean(type.value && start && end.value && !error && Number.isFinite(minutes) && minutes > 0);
                durationSummary.hidden = !valid;
                if (valid) {
                    const t = text => window.ttsTranslate?.(text) || text;
                    const format = value => new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(value + 'Z'));
                    durationSummary.textContent = t('Arrival') + ': ' + format(start) + ' · ' + t('Expected finish') + ': ' + format(end.value) + ' · ' + t('Duration') + ': ' + minutes + ' ' + t(minutes === 1 ? 'minute' : 'minutes') + ' (PHT)';
                }
                const needsConfirmation = valid && minutes < 30;
                durationWarning.hidden = !needsConfirmation;
                durationConfirm.disabled = !needsConfirmation;
                durationConfirm.required = needsConfirmation;
            }
        }
        type.addEventListener('change', update);
        end.addEventListener('input', update);
        form.querySelectorAll('#preferredDateInput, #preferredTimeInput, input[name="schedule"]').forEach(control => control.addEventListener('input', update));
        form.addEventListener('reset', () => setTimeout(update, 0));
        window.addEventListener('site-language-changed', update);
        update();
    });
})();
