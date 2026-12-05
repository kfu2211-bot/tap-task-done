(() => {
    const section = document.querySelector('.messages-current');
    if (!section) return;
    // Reuse loaded photos when polling replaces conversation rows.
    const participantPhotos = new Map();
    function loadParticipantPhotos(root = section) {
        root.querySelectorAll('.conversation-avatar[data-photo-user-id]').forEach(avatar => {
            const userId = avatar.dataset.photoUserId;
            if (!/^\d+$/.test(userId || '') || avatar.dataset.photoRequested) return;
            avatar.dataset.photoRequested = 'true';
            function showPhoto(image) {
                avatar.replaceChildren(image.cloneNode(true));
                avatar.classList.add('has-profile-photo');
            }
            if (participantPhotos.has(userId)) {
                showPhoto(participantPhotos.get(userId));
                return;
            }
            const image = new Image();
            image.alt = '';
            image.decoding = 'async';
            image.addEventListener('load', () => {
                participantPhotos.set(userId, image);
                showPhoto(image);
            }, { once: true });
            image.src = '/ProfilePhoto?handler=Client&userId=' + encodeURIComponent(userId);
        });
    }
    loadParticipantPhotos();
    let updating = false;
    const search = section.querySelector('#conversationSearch');
    function filterConversations() {
        const query = (search?.value || '').trim().toLowerCase();
        const links = [...section.querySelectorAll('.conversation-link')];
        links.forEach(link => { link.hidden = !(link.dataset.search || '').includes(query); });
        const empty = section.querySelector('#conversationNoMatches');
        if (empty) empty.hidden = !links.length || links.some(link => !link.hidden);
    }
    search?.addEventListener('input', filterConversations);

    const taskPicker = section.querySelector('#messageTask');
    if (taskPicker?.form) {
        taskPicker.form.querySelector('[data-task-submit]').hidden = true;
        taskPicker.addEventListener('change', () => taskPicker.form.requestSubmit());
    }

    section.addEventListener('keydown', event => {
        const input = event.target;
        if (!(input instanceof HTMLTextAreaElement) || !input.closest('.thread-form')) return;
        if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
        if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        event.preventDefault();
        if (input.value.trim()) input.form?.requestSubmit();
    });

    async function updateConversation() {
        if (document.hidden || updating) return;
        updating = true;
        try {
            const response = await fetch(window.location.href, { credentials: 'same-origin', cache: 'no-store' });
            if (!response.ok || response.redirected) return;
            const page = new DOMParser().parseFromString(await response.text(), 'text/html');
            if (page.querySelector('.messages-current [role="alert"]')) return;

            const list = section.querySelector('.conversation-results');
            const updatedList = page.querySelector('.conversation-results');
            if (list && updatedList && list.innerHTML !== updatedList.innerHTML) {
                list.replaceChildren(...Array.from(updatedList.childNodes, node => document.importNode(node, true)));
                loadParticipantPhotos(list);
                filterConversations();
            }
            const count = section.querySelector('.conversation-count');
            const updatedCount = page.querySelector('.conversation-count');
            if (count && updatedCount) count.textContent = updatedCount.textContent;

            const messages = section.querySelector('.thread-messages');
            const updatedMessages = page.querySelector('.thread-messages');
            if (!messages || !updatedMessages || messages.dataset.account !== updatedMessages.dataset.account) return;
            if (messages.dataset.taskContext !== updatedMessages.dataset.taskContext && !section.querySelector('#messageBody')?.value) {
                window.location.reload();
                return;
            }
            if (messages.innerHTML !== updatedMessages.innerHTML) {
                const stayAtBottom = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 80;
                messages.replaceChildren(...Array.from(updatedMessages.childNodes, node => document.importNode(node, true)));
                if (stayAtBottom) messages.scrollTop = messages.scrollHeight;
                window.dispatchEvent(new Event('message-read-state-changed'));
            }
        } catch (error) {
            // Keep the current conversation and draft if the connection is temporarily unavailable.
        } finally {
            updating = false;
        }
    }

    const messages = section.querySelector('.thread-messages');
    if (messages) messages.scrollTop = messages.scrollHeight;
    setInterval(updateConversation, 5000);
    section.addEventListener('submit', async event => {
        const form = event.target.closest('.thread-form');
        if (!form) return;
        event.preventDefault();
        if (form.dataset.sending) return;
        const input = form.querySelector('[name=body]'), button = form.querySelector('button[type=submit]');
        if (!input.value.trim()) return;
        const draft = input.value;
        let feedback = form.parentElement.querySelector('[data-send-feedback]');
        if (!feedback) { feedback = document.createElement('p'); feedback.dataset.sendFeedback = ''; feedback.setAttribute('role', 'status'); form.after(feedback); }
        const t = text => window.ttsTranslate?.(text) || text;
        form.dataset.sending = 'true'; button.disabled = true;
        feedback.textContent = t('Sending…');
        let sent = false;
        try {
            const response = await fetch(form.getAttribute('action'), { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: AbortSignal.timeout(20000) });
            if (response.redirected || !response.headers.get('content-type')?.includes('application/json')) throw new Error('Your session may have expired. Sign in again before sending.');
            const result = await response.json();
            if (!response.ok || !result.success) throw new Error(result.message || 'Message could not be sent. Please try again.');
            sent = true; if (input.value === draft) input.value = '';
            feedback.textContent = t('Message sent.'); await updateConversation();
        } catch (error) { feedback.textContent = t(error.name === 'TimeoutError' ? 'Sending timed out. Check the conversation before retrying.' : error.message); }
        finally {
            if (sent) await new Promise(resolve => setTimeout(resolve, 2000));
            delete form.dataset.sending; button.disabled = false; input.focus();
        }
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) updateConversation(); });
})();
