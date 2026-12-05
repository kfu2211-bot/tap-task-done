(() => {
    document.querySelectorAll('[data-completion-upload]').forEach(root => {
        const input = root.querySelector('input[type=file]');
        const preview = root.querySelector('.completion-upload-preview');
        const video = preview.querySelector('video');
        const feedback = root.querySelector('.completion-upload-feedback');
        const label = root.querySelector('[data-upload-label]');
        let url;
        function clear(resetInput = true) {
            video.pause();
            video.removeAttribute('src');
            video.load();
            if (url) URL.revokeObjectURL(url);
            url = null;
            preview.hidden = true;
            if (resetInput) input.value = '';
            label.textContent = 'Choose a video';
            feedback.hidden = true;
        }
        input.addEventListener('change', () => {
            const file = input.files[0];
            clear(false);
            if (!file) return;
            if (!(file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(file.name)) || file.size > 200 * 1024 * 1024) {
                clear();
                feedback.textContent = window.ttsTranslate?.('Choose a video up to 5 minutes and 200 MB.') || 'Choose a video up to 5 minutes and 200 MB.';
                feedback.hidden = false;
                return;
            }
            url = URL.createObjectURL(file);
            video.src = url;
            root.querySelector('[data-upload-name]').textContent = file.name;
            root.querySelector('[data-upload-size]').textContent = (file.size / (1024 * 1024)).toFixed(1) + ' MB';
            label.textContent = 'Change video';
            preview.hidden = false;
        });
        video.addEventListener('error', () => {
            feedback.textContent = window.ttsTranslate?.('Preview is unavailable in this browser. You can still upload this video; the server will check and convert it.') || 'Preview is unavailable in this browser. You can still upload this video; the server will check and convert it.';
            feedback.hidden = false;
        });
        video.addEventListener('loadedmetadata', () => {
            if (Number.isFinite(video.duration) && video.duration > 300.5) {
                clear(); feedback.textContent = window.ttsTranslate?.('Choose a readable video no longer than 5 minutes.') || 'Choose a readable video no longer than 5 minutes.';
                feedback.hidden = false;
            }
        });
        root.querySelector('[data-upload-remove]').addEventListener('click', () => { clear(); input.focus(); });
        input.form?.addEventListener('submit', event => {
            if (event.defaultPrevented || !input.files.length) return;
            feedback.textContent = window.ttsTranslate?.('Uploading and processing video. Keep this page open until submission finishes.') || 'Uploading and processing video. Keep this page open until submission finishes.';
            feedback.hidden = false;
        });
        window.addEventListener('pagehide', () => { if (url) URL.revokeObjectURL(url); });
    });
})();
