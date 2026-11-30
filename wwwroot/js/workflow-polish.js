(() => {
    function openCancellation(hash) {
        if (!/^#job-cancellation-\d+$/.test(hash)) return;
        const section = document.getElementById(hash.slice(1));
        if (!section) return;
        const editor = section.querySelector('[data-cancellation-editor]');
        if (editor) editor.open = true;
        section.scrollIntoView({ block:'start', behavior:'auto' });
        const focus = editor?.querySelector('summary') || section;
        if (!editor) focus.setAttribute('tabindex', '-1');
        focus.focus({ preventScroll:true });
    }
    openCancellation(location.hash);
    window.addEventListener('hashchange', () => openCancellation(location.hash));
    document.addEventListener('click', event => {
        const cancellation = event.target.closest('[data-cancellation-request]');
        if (cancellation) {
            const target = new URL(cancellation.href, location.href);
            if (target.origin === location.origin && target.pathname === location.pathname && target.search === location.search) {
                event.preventDefault(); history.replaceState(history.state, '', target.hash); openCancellation(target.hash);
            }
            return;
        }
        const link = event.target.closest('a[href^="#work-details-"]');
        if (!link) return;
        const section = document.getElementById(link.getAttribute('href').slice(1));
        if (link.hasAttribute('data-review-details') && section) {
            event.preventDefault();
            section.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
            section.setAttribute('tabindex','-1'); section.focus({preventScroll:true}); return;
        }
        const editor = section?.querySelector('[data-agreement-editor]');
        if (!editor) return;
        event.preventDefault(); editor.open = true;
        editor.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
        editor.querySelector('input:not([type="hidden"])')?.focus({preventScroll:true});
    });
})();
