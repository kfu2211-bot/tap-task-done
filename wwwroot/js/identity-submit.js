(() => {
    const form = document.getElementById('identityForm');
    if (!form) return;
    const button = document.getElementById('submitIdentity');
    const error = document.getElementById('identitySubmitError');
    const feedback = document.getElementById('identitySubmitFeedback');
    const t = text => window.ttsTranslate?.(text) || text;
    let sending = false;
    form.addEventListener('submit', async event => {
        // The camera script must first accept the captured/reviewed evidence.
        if (event.defaultPrevented) return;
        event.preventDefault();
        if (sending) return;
        sending = true; error.hidden = true; error.replaceChildren();
        form.setAttribute('aria-busy', 'true');
        button.disabled = true; button.textContent = t('Submitting…');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 90000);
        try {
            const url = new URL(form.getAttribute('action') || location.href, location.href);
            url.searchParams.delete('handler');
            const response = await fetch(url, { method: 'POST', body: new FormData(form),
                headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: controller.signal });
            if (response.status === 401 || response.redirected && /\/Login$/i.test(new URL(response.url).pathname)) {
                const link = document.createElement('a'); link.href = '/Login?returnUrl=%2FIdentityVerification';
                link.target = '_blank'; link.rel = 'noopener'; link.textContent = t('Log in again');
                error.append(t('Your session expired. Your selected files are still on this page. Sign in again in another tab, then retry.'), ' ', link);
                error.hidden = false; return;
            }
            if (response.redirected || !response.headers.get('content-type')?.includes('application/json'))
                throw new Error(response.status === 413 ? 'The upload is too large. Reduce the attachment sizes and try again.'
                    : response.status === 400 ? 'The page security check expired. Reload the page and select your files again.'
                    : 'The server did not confirm your submission. Your files are still here. Check your verification status before retrying.');
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error(result.message || 'Could not save the request. Please try again later.');
            if (result.status !== 'pending' || !Number.isSafeInteger(result.requestId) || result.requestId <= 0)
                throw new Error('The server did not confirm your submission. Your files are still here. Check your verification status before retrying.');
            const heading = document.createElement('strong'); heading.textContent = t('Submitted for admin review');
            const message = document.createElement('p'); message.textContent = t(result.message);
            const reference = document.createElement('p'); reference.textContent = t('Request reference') + ': #' + result.requestId;
            feedback.replaceChildren(heading, message, reference); feedback.hidden = false;
            const status = document.querySelector('.status-text');
            if (status) {
                const title = document.createElement('strong'); title.textContent = t('Pending');
                const text = document.createElement('p'); text.textContent = t('Your submission is waiting for review.');
                status.replaceChildren(title, text);
            }
            form.hidden = true; feedback.focus(); feedback.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } catch (failure) {
            error.textContent = t(failure.name === 'AbortError'
                ? 'Submission timed out. Your files are still here. Check your verification status before retrying.'
                : failure instanceof TypeError ? 'Connection interrupted. Your files are still here. Check your verification status before retrying.' : failure.message);
            error.hidden = false;
        } finally {
            clearTimeout(timer); sending = false; form.removeAttribute('aria-busy');
            button.disabled = false; button.textContent = t('Submit for verification');
        }
    });
})();
