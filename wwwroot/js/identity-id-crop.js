(() => {
    const el = id => document.getElementById(id), editor = el('idCropEditor'), file = el('governmentId');
    if (!editor || !file) return;
    const preview = el('idCropPreview'), controls = el('idCropControls'), message = el('idCropMessage');
    const selection = el('governmentIdSelection'), edges = ['Left','Right','Top','Bottom'];
    let source, original, selected, loading, version = 0, applying = false, drag;
    const say = text => { message.textContent = window.ttsTranslate?.(text) || text; };
    const reset = () => edges.forEach(edge => { el('crop'+edge).value = '0'; });
    function bounds() {
        const t = edge => Number(el('crop'+edge).value)/100;
        return [source.width*t('Left'), source.height*t('Top'), source.width*(1-t('Left')-t('Right')), source.height*(1-t('Top')-t('Bottom'))];
    }
    function draw() {
        if (!source) return;
        const s = Math.min(1,640/source.width,420/source.height);
        preview.width = Math.max(1,Math.round(source.width*s)); preview.height = Math.max(1,Math.round(source.height*s));
        const c = preview.getContext('2d'); c.drawImage(source,0,0,preview.width,preview.height);
        const [x,y,w,h] = bounds().map(v=>v*s);
        c.fillStyle='rgba(0,0,0,.5)'; c.beginPath(); c.rect(0,0,preview.width,preview.height); c.rect(x,y,w,h); c.fill('evenodd');
        c.strokeStyle='#fff'; c.lineWidth=2; c.strokeRect(x,y,w,h);
        for (const [cx,cy] of [[x,y],[x+w,y],[x,y+h],[x+w,y+h]]) { c.fillStyle='#18765b'; c.fillRect(cx-7,cy-7,14,14); c.strokeRect(cx-7,cy-7,14,14); }
        edges.forEach(edge=>{ el('crop'+edge+'Value').value=el('crop'+edge).value+'%'; });
    }
    async function decode(next) {
        const url=URL.createObjectURL(next);
        try {
            const image=new Image();
            // Safari can display some photos for which Image.decode rejects.
            await new Promise((resolve,reject)=>{ image.onload=resolve; image.onerror=reject; image.src=url; });
            const canvas=document.createElement('canvas'), s=Math.min(1,2400/image.naturalWidth,2400/image.naturalHeight);
            canvas.width=Math.max(1,Math.round(image.naturalWidth*s)); canvas.height=Math.max(1,Math.round(image.naturalHeight*s));
            canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height); return canvas;
        } finally { URL.revokeObjectURL(url); }
    }
    async function load() {
        if (applying) return;
        const next=file.files[0]; if (selected===next && source || next && loading===next) return;
        const current=++version; source=null; selected=next; loading=next; controls.hidden=preview.hidden=true;
        if (!next || !(/^image\/(jpeg|png)$/.test(next.type) || /\.(jpe?g|png)$/i.test(next.name))) { loading=null; say('Crop is available for JPG and PNG photos. PDFs use their first page.'); return; }
        if (next.size>5*1024*1024) { loading=null; say('Choose a photo no larger than 5 MB.'); return; }
        say('Opening photo…');
        try {
            const decoded=await decode(next); if (current!==version || file.files[0]!==next) return;
            source=decoded; reset(); controls.hidden=preview.hidden=false; draw();
            say('Drag the crop corners or use the trim sliders. Keep every ID edge visible.');
        } catch { if (current===version) say('The crop preview could not open this photo. You can use the original photo or choose another JPG or PNG.'); }
        finally { if (current===version) loading=null; }
    }
    editor.addEventListener('toggle',()=>{ if(editor.open) load(); });
    file.addEventListener('change',()=>{
        ++version; source=null; selected=null; loading=null; original=file.files[0];
        selection.textContent=original?`${original.name} · ${(original.size/(1024*1024)).toFixed(2)} MB`:'';
        controls.hidden=preview.hidden=true; editor.open=Boolean(original); load();
    });
    edges.forEach(edge=>el('crop'+edge).addEventListener('input',draw));
    el('resetIdCrop').addEventListener('click',()=>{ reset(); draw(); });
    el('rotateIdCrop').addEventListener('click',()=>{
        if(!source)return;
        const canvas=document.createElement('canvas'); canvas.width=source.height; canvas.height=source.width;
        const c=canvas.getContext('2d'); c.translate(canvas.width,0); c.rotate(Math.PI/2); c.drawImage(source,0,0); source=canvas; reset(); draw();
    });
    // Sliders provide a keyboard and single-pointer alternative to dragging.
    preview.addEventListener('pointerdown',e=>{
        if(!source)return;
        const r=preview.getBoundingClientRect(),[x,y,w,h]=bounds();
        drag=[(e.clientX-r.left)/r.width<(x+w/2)/source.width?'Left':'Right',(e.clientY-r.top)/r.height<(y+h/2)/source.height?'Top':'Bottom'];
        preview.setPointerCapture(e.pointerId);
    });
    preview.addEventListener('pointermove',e=>{
        if(!drag||!source)return;
        const r=preview.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
        for(const edge of drag) { const v=edge==='Left'?x:edge==='Right'?1-x:edge==='Top'?y:1-y; el('crop'+edge).value=String(Math.max(0,Math.min(35,Math.round(v*100)))); } draw();
    });
    for(const name of ['pointerup','pointercancel','lostpointercapture'])preview.addEventListener(name,()=>{drag=null;});
    el('useOriginalId').addEventListener('click',()=>{
        if(original&&file.files[0]!==original){ const dt=new DataTransfer();dt.items.add(original);file.files=dt.files;source=null;selected=null;loading=null;++version;file.dispatchEvent(new Event('input',{bubbles:true}));selection.textContent=original.name; }
        editor.open=false; say('Original photo selected. Cropping is optional.');
    });
    el('applyIdCrop').addEventListener('click',async()=>{
        if(!source||applying)return;
        applying=true;const current=version,input=file.files[0];el('applyIdCrop').disabled=true;
        try {
            const [x,y,w,h]=bounds(),s=Math.min(1,1800/w,1800/h),canvas=document.createElement('canvas');
            canvas.width=Math.max(1,Math.round(w*s));canvas.height=Math.max(1,Math.round(h*s));
            const c=canvas.getContext('2d');c.fillStyle='white';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(source,x,y,w,h,0,0,canvas.width,canvas.height);
            const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));
            if(current!==version||file.files[0]!==input)return;
            if(!blob||blob.size>5*1024*1024)throw new Error();
            const dt=new DataTransfer();dt.items.add(new File([blob],'cropped-id.jpg',{type:'image/jpeg'}));file.files=dt.files;file.dispatchEvent(new Event('input',{bubbles:true}));
            source=null;selected=null;++version;controls.hidden=preview.hidden=true;
            selection.textContent=window.ttsTranslate?.('Cropped photo selected for submission.')||'Cropped photo selected for submission.';
            say('Crop applied. Open camera to check the ID, or use the original photo.');editor.open=false;
        } catch { say('Could not crop this photo. Try again or use the original.'); }
        finally { applying=false;el('applyIdCrop').disabled=false; }
    });
})();
