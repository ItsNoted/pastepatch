(function editor(){
'use strict';
const $=id=>document.getElementById(id), cv=$('canvas'), ctx=cv.getContext('2d'), stage=$('stage');
const specs=[
['select','Select','V','M5 3l14 10-7 1-3 7z','Drag an annotation to move it, or drag the image to pan.'],
['pan','Hand / pan','G','M8 13V6a2 2 0 0 1 4 0v5m0-2V4a2 2 0 0 1 4 0v7m0-2a2 2 0 0 1 4 0v5a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-3l-4-5a2 2 0 0 1 3-2l2 2','Drag the screenshot or workspace to reposition your view.'],
['crop','Crop','C','M6 2v16h16M2 6h16v16','Drag across the area to keep.'],
['arrow','Arrow','A','M4 20L20 4M10 4h10v10','Drag from the tail to the arrow tip.'],
['rect','Rectangle','R','M4 5h16v14H4z','Drag to outline an area.'],
['ellipse','Ellipse','E','M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18','Drag to circle an area.'],
['number','Number','N','M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M10 10l2-2v8m-2 0h4','Click to add the next numbered marker.'],
['text','Text','T','M4 7V4h16v3M12 4v16m-4 0h8','Click to add a text annotation.'],
['pen','Pen','P','M4 20l4-1L20 7l-3-3L5 16z','Draw freehand on the image.'],
['highlight','Highlight','H','M4 17l5 3 11-11-5-5L4 15zM3 22h18','Drag to highlight an area.'],
['blur','Blur','B','M12 3C8 9 5 12 5 15a7 7 0 0 0 14 0c0-3-3-6-7-12z','Drag across the region to blur. Not secure redaction.'],
['pixel','Pixelate','X','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','Drag across the region to pixelate.'],
['redact','Redact','D','M3 7h18v10H3zM6 10h12v4H6z','Drag to cover sensitive pixels with solid black.']];
const lookup=Object.fromEntries(specs.map(s=>[s[0],s]));
const MAX_PIXELS=24e6, MAX_HISTORY=35;
let tool='crop', base=null, objects=[], selected=-1, history=[], future=[], gesture=null, textAction=null, copying=false, loadVersion=0, savingTimer, revision=0, queue=Promise.resolve();
const notify=s=>$('status').textContent=s;
const frame=$('frame');
let panX=0,panY=0,panDrag=null,spaceDown=false;
function applyPan(){
 frame.style.transform='translate('+panX+'px,'+panY+'px)';
 $('centerView').disabled=!base;
}
function centerView(){panX=panY=0;applyPan();if(base)notify('View centered')}
function panCursor(){
 const active=!!base&&(tool==='pan'||spaceDown);
 stage.classList.toggle('can-pan',active);
 stage.classList.toggle('panning',!!panDrag);
 cv.style.cursor=panDrag?'grabbing':active?'grab':tool==='select'?'move':tool==='text'?'text':'crosshair';
}
function clampPan(x,y){
 const s=stage.getBoundingClientRect(),f=frame.getBoundingClientRect();
 const left=f.left-panX,top=f.top-panY;
 const keepX=Math.min(48,f.width,s.width/2),keepY=Math.min(48,f.height,s.height/2);
 return {x:Math.min(s.right-keepX-left,Math.max(s.left+keepX-left-f.width,x)),y:Math.min(s.bottom-keepY-top,Math.max(s.top+keepY-top-f.height,y))};
}
function startPan(e){
 if(!base||gesture||panDrag)return;
 const emptySelect=tool==='select'&&(e.target!==cv||hit(point(e))<0);
 if(!(e.button===1||(e.button===0&&(tool==='pan'||spaceDown||emptySelect))))return;
 e.preventDefault();e.stopPropagation();cv.focus({preventScroll:true});window.getSelection()?.removeAllRanges();
 if(emptySelect&&!spaceDown&&e.button===0){selected=-1;refresh()}
 panDrag={id:e.pointerId,x:e.clientX,y:e.clientY,fromX:panX,fromY:panY};
 stage.setPointerCapture(e.pointerId);panCursor();
}
function updatePan(e){
 if(!panDrag||panDrag.id!==e.pointerId)return;
 e.preventDefault();e.stopPropagation();
 const p=clampPan(panDrag.fromX+e.clientX-panDrag.x,panDrag.fromY+e.clientY-panDrag.y);
 panX=p.x;panY=p.y;applyPan();
}
function endPan(e){
 if(!panDrag||panDrag.id!==e.pointerId)return;
 e.stopPropagation();panDrag=null;panCursor();
 if(stage.hasPointerCapture(e.pointerId))stage.releasePointerCapture(e.pointerId);
}
stage.addEventListener('pointerdown',startPan,true);
stage.addEventListener('pointermove',updatePan,true);
for(const n of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(n,endPan,true);
stage.addEventListener('auxclick',e=>{if(e.button===1&&base)e.preventDefault()});
document.addEventListener('keydown',e=>{
 if(e.code==='Space'&&base&&!editing(e)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();spaceDown=true;panCursor()}
});
document.addEventListener('keyup',e=>{if(e.code==='Space'){spaceDown=false;panCursor()}});
window.addEventListener('blur',()=>{spaceDown=false;panCursor()});
$('centerView').onclick=()=>{centerView();if(base)cv.focus({preventScroll:true})};
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
const surface=canvas(1,1);
function bounds(a,b){return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)}}
function clone(o){return structuredClone(o)}
function snapshot(){return {base,objects:clone(objects),number:Number($('number').value)||1}}
function cap(list){while(list.length>MAX_HISTORY)list.shift();while(list.length>1&&[...new Set(list.map(s=>s.base).filter(Boolean))].reduce((n,c)=>n+c.width*c.height*4,0)>128*1024*1024)list.shift()}
function commit(before){history.push(before);cap(history);future=[];refresh();schedule()}
function restore(s){base=s.base;objects=s.objects;$('number').value=s.number;selected=-1;gesture=null;refresh();schedule()}
function undo(){if(!history.length||gesture)return;future.push(snapshot());cap(future);restore(history.pop());notify('Undone')}
function redo(){if(!future.length||gesture)return;history.push(snapshot());cap(history);restore(future.pop());notify('Redone')}
function choose(id){tool=id;gesture=null;if(id!=='select')selected=-1;refresh();if(base)cv.focus({preventScroll:true})}
for(const [id,name,key,path] of specs){const b=document.createElement('button');b.className='tool';b.dataset.tool=id;b.title=name+' ('+key+')';b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg><span>'+name+'</span><kbd>'+key+'</kbd>';b.onclick=()=>choose(id);$('tools').append(b)}
for(const c of ['#ef4444','#f59e0b','#22c55e','#3b82f6','#ffffff','#111111']){const b=document.createElement('button');b.style.background=c;b.title=c;b.setAttribute('aria-label','Color '+c);b.onclick=()=>{$('color').value=c};$('swatches').append(b)}
function props(){return {color:$('color').value,width:+$('width').value,size:+$('size').value,strength:+$('strength').value}}
function newObject(type,a,b,points=[]){return {type,a:{...a},b:{...b},points:clone(points),...props(),number:Math.max(1,Math.min(999,+$('number').value||1))}}
function paint(c,o){
 const {a,b,type,color,width:w,size:s,strength}=o,r=bounds(a,b);c.save();c.strokeStyle=color;c.fillStyle=color;c.lineWidth=w;c.lineJoin='round';c.lineCap='round';c.beginPath();
 switch(type){
 case 'arrow':{const ang=Math.atan2(b.y-a.y,b.x-a.x),head=Math.max(w*3,14);c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.lineTo(b.x-head*Math.cos(ang-.5),b.y-head*Math.sin(ang-.5));c.moveTo(b.x,b.y);c.lineTo(b.x-head*Math.cos(ang+.5),b.y-head*Math.sin(ang+.5));c.stroke();break}
 case 'rect':c.strokeRect(r.x,r.y,r.w,r.h);break;
 case 'ellipse':if(r.w&&r.h){c.ellipse(r.x+r.w/2,r.y+r.h/2,r.w/2,r.h/2,0,0,Math.PI*2);c.stroke()}break;
 case 'pen':case 'highlight':c.lineWidth=type==='highlight'?w*5:w;c.globalAlpha=type==='highlight'?.35:1;c.moveTo(a.x,a.y);for(const p of o.points)c.lineTo(p.x,p.y);c.lineTo(b.x,b.y);c.stroke();break;
 case 'number':c.arc(a.x,a.y,s*.65,0,Math.PI*2);c.fill();c.strokeStyle='#fff';c.lineWidth=2;c.stroke();c.fillStyle='#fff';c.font='bold '+s*.75+'px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(String(o.number),a.x,a.y);break;
 case 'text':c.font='bold '+s+'px system-ui';c.textBaseline='top';c.fillText(o.text,a.x,a.y);break;
 case 'redact':c.fillStyle='#000';c.fillRect(Math.floor(r.x),Math.floor(r.y),Math.ceil(r.x+r.w)-Math.floor(r.x),Math.ceil(r.y+r.h)-Math.floor(r.y));break;
 case 'pixel':case 'blur':{const x=Math.max(0,Math.floor(r.x)),y=Math.max(0,Math.floor(r.y)),right=Math.min(c.canvas.width,Math.ceil(r.x+r.w)),bottom=Math.min(c.canvas.height,Math.ceil(r.y+r.h)),rw=right-x,rh=bottom-y;if(rw<=0||rh<=0)break;const src=canvas(rw,rh);src.getContext('2d').drawImage(c.canvas,x,y,rw,rh,0,0,rw,rh);if(type==='pixel'){const small=canvas(Math.max(1,Math.ceil(rw/strength)),Math.max(1,Math.ceil(rh/strength)));small.getContext('2d').drawImage(src,0,0,small.width,small.height);c.imageSmoothingEnabled=false;c.drawImage(small,x,y,rw,rh)}else{c.beginPath();c.rect(x,y,rw,rh);c.clip();c.filter='blur('+strength+'px)';c.drawImage(src,x-strength*2,y-strength*2,rw+strength*4,rh+strength*4)}break}
 }c.restore();
}
function clean(){if(!base)return; if(surface.width!==base.width||surface.height!==base.height){surface.width=base.width;surface.height=base.height}const c=surface.getContext('2d');c.clearRect(0,0,surface.width,surface.height);c.drawImage(base,0,0);for(const o of objects)paint(c,o)}
function objectBox(o){const {a,b,type,size:s,width:w}=o;if(type==='number')return {x:a.x-s*.65,y:a.y-s*.65,w:s*1.3,h:s*1.3};if(type==='text'){ctx.save();ctx.font='bold '+s+'px system-ui';const tw=ctx.measureText(o.text).width;ctx.restore();return {x:a.x,y:a.y,w:tw,h:s*1.2}}const pts=[a,b,...o.points],xs=pts.map(p=>p.x),ys=pts.map(p=>p.y),pad=type==='highlight'?w*2.5:w/2;return{x:Math.min(...xs)-pad,y:Math.min(...ys)-pad,w:Math.max(...xs)-Math.min(...xs)+pad*2,h:Math.max(...ys)-Math.min(...ys)+pad*2}}
function scale(){return cv.width/Math.max(1,cv.getBoundingClientRect().width)}
function hit(p){const pad=7*scale();for(let i=objects.length-1;i>=0;i--){const r=objectBox(objects[i]);if(p.x>=r.x-pad&&p.x<=r.x+r.w+pad&&p.y>=r.y-pad&&p.y<=r.y+r.h+pad)return i}return -1}
function outline(r){const z=scale();ctx.save();ctx.strokeStyle='#fff';ctx.lineWidth=3*z;ctx.strokeRect(r.x,r.y,r.w,r.h);ctx.strokeStyle='#657cf7';ctx.lineWidth=1.5*z;ctx.setLineDash([5*z,4*z]);ctx.strokeRect(r.x,r.y,r.w,r.h);ctx.restore()}
function render(){if(!base)return;clean();if(cv.width!==base.width||cv.height!==base.height){cv.width=base.width;cv.height=base.height}ctx.clearRect(0,0,cv.width,cv.height);ctx.drawImage(surface,0,0);
 if(gesture?.type==='draw')paint(ctx,gesture.preview);
 if(gesture?.type==='crop'){const r=bounds(gesture.a,gesture.b);ctx.save();ctx.fillStyle='rgba(0,0,0,.58)';ctx.fillRect(0,0,cv.width,r.y);ctx.fillRect(0,r.y+r.h,cv.width,cv.height-r.y-r.h);ctx.fillRect(0,r.y,r.x,r.h);ctx.fillRect(r.x+r.w,r.y,cv.width-r.x-r.w,r.h);ctx.restore();outline(r)}
 if(tool==='select'&&objects[selected])outline(objectBox(objects[selected]));
 $('zoom').textContent=Math.round(100/scale())+'% · Fit';
}
function refresh(){
 for(const b of $('tools').children){b.classList.toggle('active',b.dataset.tool===tool);b.setAttribute('aria-pressed',String(b.dataset.tool===tool))}
 $('toolTitle').textContent=$('propertyTitle').textContent=lookup[tool][1];$('hint').textContent=$('propertyHint').textContent=lookup[tool][4];
 $('empty').hidden=!!base;$('frame').hidden=!base;for(const id of ['copy','save','clear'])$(id).disabled=!base;$('undo').disabled=!history.length;$('redo').disabled=!future.length;
 $('dimensions').textContent=base?base.width+' × '+base.height+' px · '+objects.length+' annotations':'No image';
 const o=objects[selected];$('delete').disabled=!o;$('editText').disabled=o?.type!=='text';$('selectionInfo').textContent=o?lookup[o.type][1]+' selected. Drag to move.':'Choose Select to move an annotation.';
 applyPan();panCursor();render();
}
for(const id of ['width','size','strength'])$(id).oninput=()=>{$(id+'Label').textContent=$(id).value+(id==='strength'?'':' px')};
function translate(o,dx,dy){const t=clone(o);for(const p of [t.a,t.b,...t.points]){p.x+=dx;p.y+=dy}return t}
function point(e){const r=cv.getBoundingClientRect();return{x:Math.max(0,Math.min(cv.width,(e.clientX-r.left)*cv.width/r.width)),y:Math.max(0,Math.min(cv.height,(e.clientY-r.top)*cv.height/r.height))}}
function openText(action,value=''){textAction=action;$('textDialog').returnValue='cancel';$('textValue').value=value;$('textDialog').showModal();$('textValue').focus()}
function editText(){if(objects[selected]?.type==='text')openText({index:selected},objects[selected].text)}
$('editText').onclick=editText;
$('textDialog').addEventListener('close',()=>{const a=textAction;textAction=null;if(!base||!a||$('textDialog').returnValue!=='ok')return;const text=$('textValue').value.trim();if(!text)return;const before=snapshot();if(a.index!==undefined){if(objects[a.index]?.type!=='text')return;objects[a.index].text=text}else{objects.push({...newObject('text',a.point,a.point),text})}commit(before);cv.focus({preventScroll:true});notify('Text updated')});
cv.addEventListener('pointerdown',e=>{
 if(!base||gesture||panDrag||tool==='pan'||e.button!==0)return;cv.focus({preventScroll:true});window.getSelection()?.removeAllRanges();const p=point(e);
 if(tool==='text'){openText({point:p});return}
 if(tool==='number'){const before=snapshot();objects.push(newObject('number',p,p));$('number').value=Math.min(999,(Number($('number').value)||1)+1);commit(before);notify('Marker added');return}
 if(tool==='select'){selected=hit(p);refresh();if(selected<0)return;gesture={type:'move',a:p,before:snapshot(),original:clone(objects[selected]),index:selected};}
 else if(tool==='crop')gesture={type:'crop',a:p,b:p,before:snapshot()};
 else gesture={type:'draw',a:p,before:snapshot(),preview:newObject(tool,p,p)};
 cv.setPointerCapture(e.pointerId);
});
function move(e){const g=gesture;if(!g)return;const p=point(e);if(g.type==='move')objects[g.index]=translate(g.original,p.x-g.a.x,p.y-g.a.y);else if(g.type==='crop')g.b=p;else{g.preview.b=p;if(['pen','highlight'].includes(g.preview.type))g.preview.points.push(p)}render()}
cv.addEventListener('pointermove',move);
cv.addEventListener('pointerup',e=>{if(!gesture)return;move(e);const g=gesture,p=point(e);gesture=null;const distance=Math.hypot(p.x-g.a.x,p.y-g.a.y);
 if(g.type==='move'){if(distance<.5){objects[g.index]=g.original;refresh();return}commit(g.before);notify('Annotation moved');return}
 if(g.type==='crop'){const r=bounds(g.a,p),x=Math.floor(r.x),y=Math.floor(r.y),w=Math.min(base.width-x,Math.ceil(r.x+r.w)-x),h=Math.min(base.height-y,Math.ceil(r.y+r.h)-y);if(w<2||h<2){refresh();return}const next=canvas(w,h);next.getContext('2d').drawImage(base,x,y,w,h,0,0,w,h);base=next;objects=objects.map(o=>translate(o,-x,-y)).filter(o=>{const b=objectBox(o);return b.x+b.w>0&&b.y+b.h>0&&b.x<w&&b.y<h});commit(g.before);notify('Image cropped');return}
 if(distance<1&&!g.preview.points.length){refresh();return}objects.push(g.preview);commit(g.before);notify('Annotation added');
});
function cancel(){if(!gesture)return;const g=gesture;gesture=null;if(g.type==='move')objects[g.index]=g.original;refresh();notify('Edit canceled')}
cv.addEventListener('pointercancel',cancel);cv.addEventListener('lostpointercapture',cancel);cv.addEventListener('dblclick',()=>{if(tool==='select')editText()});
function remove(){if(selected<0||gesture)return;const before=snapshot();objects.splice(selected,1);selected=-1;commit(before);notify('Annotation deleted')}
$('delete').onclick=remove;
async function load(blob,recovered=null){if(!blob?.type?.startsWith('image/')){notify('Choose a supported image file.');return}const token=++loadVersion;let url;try{url=URL.createObjectURL(blob);const img=new Image();img.src=url;await img.decode();if(token!==loadVersion)return;if(!img.naturalWidth||img.naturalWidth*img.naturalHeight>MAX_PIXELS)throw Error('Image exceeds 24 megapixels');if(!recovered&&base&&!confirm('Replace the current image?'))return;const next=canvas(img.naturalWidth,img.naturalHeight);next.getContext('2d').drawImage(img,0,0);base=next;panX=panY=0;objects=recovered?.objects||[];history=[];future=[];selected=-1;gesture=null;$('number').value=recovered?.number||1;choose('crop');notify(recovered?'Recovered local session':'Image ready · Crop selected');if(!recovered)schedule()}catch(e){notify('Could not open image: '+e.message)}finally{if(url)URL.revokeObjectURL(url)}}
function toBlob(c){return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Image export failed')),'image/png'))}
async function copy(){if(!base||copying||gesture)return;copying=true;try{if(!isSecureContext)throw Error('Use HTTPS or localhost.');if(!navigator.clipboard?.write||!window.ClipboardItem)throw Error('Image clipboard writing is unavailable.');clean();await navigator.clipboard.write([new ClipboardItem({'image/png':toBlob(surface)})]);notify('Edited image copied to clipboard')}catch(e){const msg='Image NOT copied. Your clipboard may still contain the original image. '+e.message+' Use Save PNG instead.';notify(msg);alert(msg)}finally{copying=false}}
async function save(){if(!base||gesture)return;try{clean();const blob=await toBlob(surface),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='pastepatch-'+new Date().toISOString().replace(/[:.]/g,'-')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);notify('PNG download requested')}catch(e){notify('Save failed: '+e.message)}}
async function paste(){try{const items=await navigator.clipboard.read();for(const i of items){const type=i.types.find(t=>t.startsWith('image/'));if(type){await load(await i.getType(type));return}}notify('No image on clipboard')}catch(e){notify('Paste button unavailable. Try Ctrl+V or Open file.')}}
$('open').onclick=$('emptyOpen').onclick=()=>$('file').click();$('paste').onclick=$('emptyPaste').onclick=paste;$('copy').onclick=copy;$('save').onclick=save;$('undo').onclick=undo;$('redo').onclick=redo;$('file').onchange=e=>{load(e.target.files[0]);e.target.value=''};
function editing(e){return /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName)||e.target?.isContentEditable||$('textDialog').open}
document.addEventListener('paste',e=>{if(editing(e))return;const item=[...(e.clipboardData?.items||[])].find(i=>i.type.startsWith('image/'));if(item){e.preventDefault();load(item.getAsFile())}});
document.addEventListener('keydown',e=>{if(editing(e))return;const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();if(mod&&k==='c'&&base&&!getSelection()?.toString()){e.preventDefault();copy()}else if(mod&&k==='s'&&base){e.preventDefault();save()}else if(mod&&k==='z'&&base){e.preventDefault();e.shiftKey?redo():undo()}else if(mod&&k==='y'&&base){e.preventDefault();redo()}else if(!mod&&!e.altKey){if(k==='escape'){cancel();selected=-1;refresh();return}if(k==='delete'||k==='backspace'){if(selected>=0){e.preventDefault();remove()}return}const match=specs.find(t=>t[2].toLowerCase()===k);if(match&&!gesture){e.preventDefault();choose(match[0])}}});
for(const n of ['dragover','dragenter'])stage.addEventListener(n,e=>{e.preventDefault();stage.classList.add('drag')});stage.addEventListener('dragleave',()=>stage.classList.remove('drag'));stage.addEventListener('drop',e=>{e.preventDefault();stage.classList.remove('drag');load(e.dataTransfer.files[0])});
function db(){return new Promise((res,rej)=>{const q=indexedDB.open('pastepatch-local',1);q.onupgradeneeded=()=>q.result.createObjectStore('session');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
async function store(action,value){const d=await db();try{return await new Promise((res,rej)=>{const tx=d.transaction('session',action==='get'?'readonly':'readwrite'),s=tx.objectStore('session');const q=action==='get'?s.get('current'):action==='put'?s.put(value,'current'):s.delete('current');tx.oncomplete=()=>res(q.result);tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error)})}finally{d.close()}}
function enqueue(fn){queue=queue.catch(()=>{}).then(fn);return queue}
function schedule(){clearTimeout(savingTimer);const v=++revision;if(!$('recover').checked||!base)return;const state=snapshot();savingTimer=setTimeout(()=>enqueue(async()=>{if(v!==revision||!$('recover').checked)return;const blob=await toBlob(state.base);if(v===revision&&$('recover').checked)await store('put',{blob,objects:state.objects,number:state.number})}).catch(()=>notify('Local recovery could not save')),250)}
async function forget(){clearTimeout(savingTimer);revision++;try{await enqueue(()=>store('delete'));notify('Local recovery cleared')}catch(e){notify('Could not clear local recovery')}}
$('forget').onclick=()=>{if(gesture)return;$('recover').checked=false;try{localStorage.setItem('pastepatch-recover','false')}catch{}forget()};
$('clear').onclick=()=>{if(!base||!confirm('Clear the image and its local recovery?'))return;++loadVersion;base=null;panX=panY=0;objects=[];history=[];future=[];selected=-1;gesture=null;cv.width=surface.width=1;cv.height=surface.height=1;$('number').value=1;choose('crop');forget()};
$('recover').onchange=()=>{try{localStorage.setItem('pastepatch-recover',String($('recover').checked))}catch{}if($('recover').checked)schedule();else forget()};
$('insecure').hidden=isSecureContext;
window.addEventListener('resize',()=>{if(base&&!gesture&&!panDrag){centerView();render()}});
refresh();
(async()=>{try{$('recover').checked=localStorage.getItem('pastepatch-recover')==='true';if($('recover').checked){const saved=await store('get');if(saved?.blob&&!base&&!loadVersion)await load(saved.blob,saved)}}catch(e){notify('Local recovery unavailable')}})();
})();
