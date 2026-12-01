(() => {
    const t = text => window.ttsTranslate?.(text) || text;
    function element(tag, text, className) {
        const node = document.createElement(tag);
        if (text) { node.textContent = t(text); node.dataset.i18n = ''; }
        if (className) node.className = className;
        return node;
    }
    // Use the revision returned after saving; a stale offer must not be withdrawn.
    window.ttsPendingOffer = (panel, id, revision, token) => {
        panel.classList.add('pending-offer-panel'); panel.dataset.pendingOfferPanel = '';
        const details = element('details', null, 'pending-offer-withdraw');
        const summary = element('summary', 'Withdraw offer');
        const confirmation = element('div', null, 'pending-offer-confirmation');
        confirmation.append(element('strong', 'Withdraw this offer?'),
            element('p', 'The client will be notified. You cannot undo this or reapply to the same task.'));
        const form = document.createElement('form');
        form.method = 'post'; form.action = '/MyJobs?handler=PendingOffer'; form.dataset.withdrawOffer = '';
        for (const [name, value] of Object.entries({ id, revision, action: 'withdraw', __RequestVerificationToken: token })) {
            const input = document.createElement('input'); input.type = 'hidden'; input.name = name; input.value = value || ''; form.append(input);
        }
        const buttons = element('div', null, 'pending-offer-buttons');
        const keep = element('button', 'Keep offer', 'task-chat-action'); keep.type = 'button'; keep.dataset.keepOffer = '';
        const confirm = element('button', 'Confirm withdrawal', 'pending-offer-danger'); confirm.type = 'submit';
        const error = element('p'); error.dataset.withdrawError = ''; error.hidden = true; error.setAttribute('role', 'alert');
        buttons.append(keep, confirm); form.append(buttons, error); confirmation.append(form);
        details.append(summary, confirmation);
        const actions = element('div', null, 'pending-offer-buttons');
        const edit = panel.querySelector('a');
        if (edit) { edit.textContent = t('Edit offer'); edit.dataset.i18n = ''; actions.append(edit); }
        actions.append(details); panel.append(actions);
    };
    document.addEventListener('click', event => {
        const keep = event.target.closest('[data-keep-offer]');
        if (!keep) return;
        const details = keep.closest('details'); details.open = false; details.querySelector('summary').focus();
    });
    document.addEventListener('submit', async event => {
        const form = event.target.closest('form[data-withdraw-offer]');
        if (!form || event.defaultPrevented) return;
        event.preventDefault();
        if (form.dataset.sending) return;
        form.dataset.sending = 'true';
        const button = form.querySelector('button[type="submit"]');
        const label = button.textContent; button.disabled = true; button.setAttribute('aria-busy', 'true');
        button.textContent = t('Withdrawing…');
        const error = form.querySelector('[data-withdraw-error]'); error.hidden = true;
        try {
            const response = await fetch(form.getAttribute('action'), { method: 'POST', body: new FormData(form),
                headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: AbortSignal.timeout(30000) });
            if (response.redirected || !response.headers.get('content-type')?.includes('application/json'))
                throw new Error('Your session may have expired. Reload and check My offers before retrying.');
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error(result.message || 'Could not withdraw the offer. Check My offers before retrying.');
            const panel = form.closest('[data-pending-offer-panel]');
            const notice = element('p', 'Offer withdrawn. You cannot reapply to this task.');
            notice.setAttribute('role', 'status'); notice.tabIndex = -1;
            const link = element('a', 'View withdrawn offers', 'task-chat-action');
            link.href = '/MyJobs?view=closed&closedFilter=withdrawn';
            panel.replaceChildren(notice, link); notice.focus();
        } catch (failure) {
            error.textContent = t(failure.name === 'TimeoutError'
                ? 'The request timed out. Check My offers before retrying.' : failure.message);
            error.hidden = false;
        } finally {
            delete form.dataset.sending; button.disabled = false; button.removeAttribute('aria-busy'); button.textContent = label;
        }
    });
})();
