'use strict';
// Paleta cerrada a partir de la referencia de Paco.
const palette=[['Coral','#ff4c52'],['Rosa','#f58bc3'],['Rosa coral','#f06779'],['Rosa medio','#ed74a0'],['Rosa suave','#dfb5ab'],['Ámbar','#ffc21c'],['Naranja','#ff9c20'],['Arena','#dec9a3'],['Hueso','#eee4cf'],['Lima','#dce642'],['Salvia','#b6c6a6'],['Oliva','#8a8e5c'],['Verde','#6a983a'],['Verde profundo','#27633f'],['Tierra','#80664d'],['Carbón','#202c2e'],['Crema','#fffbee'],['Marfil','#f3ead1'],['Oro pálido','#efcc6d'],['Oro','#e8ae2f'],['Ocre','#c28a37'],['Cobre','#e66620'],['Rojo óxido','#bd351d'],['Pardo','#462817'],['Pardo oscuro','#28180f']];
palette.push(['Azul profundo','#344c78'],['Azul grisáceo','#8298b8'],['Lavanda pálido','#d9d8e7']);
const allowed=new Set(palette.map(p=>p[1]));
for(const key of ['c1','c2','c3']){for(const [name,hex]of palette){const o=document.createElement('option');o.value=hex;o.textContent=name;$(key).append(o)}}
for(const [name,hex]of palette){const dot=document.createElement('button');dot.title=name;dot.dataset.color=hex;dot.setAttribute('aria-label',name);dot.style.background=hex;$('paletteSwatches').append(dot)}
// Composición y Palabra comparten el modo 'piece'; cada ventana guarda su propia escena.
let ventana='piece';
let mode='single',items=[],selected=null,format='square',density=55,sceneSeed=351,idCounter=0;
let paper={background:'#fffbee',transparent:false};
let bandAngle=0,bandPosition=0;
let structureScale=100,structureAir=100,compositionLogic='petri',pieceBaseline=null;
let colorWeights={green:33,yellow:33,rose:34};
const colorFamilies={green:['#27633f','#6a983a','#dce642'],yellow:['#ff9c20','#ffc21c','#dce642'],rose:['#ff4c52','#f58bc3','#ff4c52']};
function normalizeColorMix(){const keys=['green','yellow','rose'],sum=keys.reduce((n,k)=>n+Math.max(0,Number(colorWeights[k])||0),0);if(!sum){colorWeights={green:33,yellow:33,rose:34};return}const parts=keys.map(key=>{const exact=100*Math.max(0,Number(colorWeights[key])||0)/sum;return{key,value:Math.floor(exact),fraction:exact-Math.floor(exact)}});let extra=100-parts.reduce((n,p)=>n+p.value,0);for(const p of [...parts].sort((a,b)=>b.fraction-a.fraction).slice(0,extra))p.value++;colorWeights=Object.fromEntries(parts.map(p=>[p.key,p.value]))}
function syncColorMixInputs(){normalizeColorMix();for(const [key,id]of [['green','mixGreen'],['yellow','mixYellow'],['rose','mixRose']]){$(id).value=colorWeights[key];$(id+'Value').value=colorWeights[key]+'%'}}
// El resto se reparte entre los otros dos colores según la proporción que tenían al empezar a mover
// este control: así no se acumula redondeo y al volver de 100 % recuperan su relación.
let mixBase=null;
function setColorMix(key,value){const [a,b]=['green','yellow','rose'].filter(k=>k!==key),igual=mixBase?.key===key&&['green','yellow','rose'].every(k=>mixBase.last[k]===colorWeights[k]);if(!igual)mixBase={key,a:colorWeights[a],b:colorWeights[b]};const rest=100-value,sum=mixBase.a+mixBase.b,va=Math.round(rest*(sum?mixBase.a/sum:.5));colorWeights={...colorWeights,[key]:value,[a]:va,[b]:rest-va};mixBase.last={...colorWeights}}
function applyColorMix(){
 const targets=items.filter(i=>i.type==='shape'&&!['petri-rim','petri-medium','reference-agar'].includes(i.role));if(!targets.length)return;
 const keys=['green','yellow','rose'],sum=keys.reduce((n,k)=>n+Math.max(0,Number(colorWeights[k])||0),0);if(!sum)return;
 const quotas=keys.map(k=>{const exact=targets.length*Math.max(0,Number(colorWeights[k])||0)/sum;return{key:k,count:Math.floor(exact),fraction:exact-Math.floor(exact)}});
 let remainder=targets.length-quotas.reduce((n,q)=>n+q.count,0);for(const q of [...quotas].sort((a,b)=>b.fraction-a.fraction).slice(0,remainder))q.count++;
 const order=[...targets].sort((a,b)=>hash(a.id,510,sceneSeed)-hash(b.id,510,sceneSeed));let cursor=0;
 for(const q of quotas){const colors=colorFamilies[q.key];for(let n=0;n<q.count;n++){const item=order[cursor++];item.style.c1=colors[0];item.style.c2=colors[1];item.style.c3=colors[2]}}
}
syncColorMixInputs();
// Con semilla fija, el mismo ajuste repite la misma distribución (actualización en vivo).
let semillaFija=null;
let customRatio=1,manualViewWidth=null,inlineEditingId=null;
let groups=[],groupCounter=0,boxSelectionIds=[];
let timelineProgress=1,timelinePlaying=false,timelineRaf=0;
const cache=new Map(),singleRender=render,singleChoose=choose;
const ratio=()=>format==='custom'?customRatio:({portrait:1.25,square:1,landscape:2/3})[format];
const active=()=>items.find(i=>i.id===selected);
const textMeasure=document.createElement('canvas').getContext('2d');
const fontFamilies=['Sentient','Arial','Verdana','Trebuchet MS','Georgia','Times New Roman','Courier New'];
function fontStack(i){return `"${fontFamilies.includes(i.fontFamily)?i.fontFamily:'Sentient'}", Arial, sans-serif`}
function textWidth(i){textMeasure.font=`normal ${i.fontSize}px ${fontStack(i)}`;const metrics=textMeasure.measureText?.(i.text||'');const width=metrics?Math.max(metrics.width,(metrics.actualBoundingBoxLeft||0)+(metrics.actualBoundingBoxRight||0)):(i.text||'').length*i.fontSize*.53;return Math.max(4,width+(i.container?i.fontSize*(i.containerPadding??45)/50:4))}

function texturePaddingFraction(i){const s=i.style,size=(s.size??70)/200;let reach=1;if(s.shape==='capsule')reach=1+(s.elongation??0)/50;else if(s.shape==='pair')reach=.7+.9*(s.separation??50)/100;else if(s.shape==='band')reach=.5;else if(s.shape==='hairy')reach=1.5;else if(s.shape==='fan')reach=1.7;else if(s.shape==='branching')reach=1.3*Math.max(1,(s.branchLength??100)/100);else if(s.shape==='cotton')reach=1.3;return Math.max(0,size*reach-.5)+(s.halo??0)/200+Math.max(s.blur??10,s.edgeBlur??0)*3/760+4/64}
function footprint(i){if(i.type==='text')return{x:textWidth(i)/1520+3*(i.blur??0)/760,y:((i.fontSize*1.25+8)/1520+3*(i.blur??0)/760)/ratio()};const margin=i.w*(.5+texturePaddingFraction(i));return{x:margin,y:margin/ratio()}}
function containItem(i){
 if(i.type==='shape'&&i.role==='reference-agar'){
  const scale=i.style.size/200,r=ratio();
  i.w=Math.min(i.w,.5*Math.min(1,r)/scale);
  const radius=i.w*scale;
  i.x=clamp(i.x,radius,1-radius);
  i.y=clamp(i.y,radius/r,1-radius/r);
  return;
 }
 if(i.type==='shape'&&i.petriExampleRim){i.w=Math.min(i.w,.98);const m=Math.min(.49,i.w*((i.style.size??85)/200+3*(i.style.blur??0)/760));i.x=clamp(i.x,m,1-m);i.y=clamp(i.y,m/ratio(),1-m/ratio());return}
 if(i.type==='shape'){const factor=.5+texturePaddingFraction(i),maxWidth=.48*Math.min(1,ratio())/factor;i.w=Math.min(i.w,maxWidth)}

 const m=footprint(i);i.x=clamp(i.x,m.x,1-m.x);i.y=clamp(i.y,m.y,1-m.y);
}
function groupMembers(g){return g.type==='manual'?items.filter(i=>g.memberIds?.includes(i.id)):items.filter(i=>i.groupId===g.id||i.id===g.anchorId)}
function containGroup(g){
 const members=groupMembers(g);if(!members.length)return;
 const extent=()=>members.reduce((v,i)=>{const m=footprint(i);return {l:Math.min(v.l,i.x-m.x),r:Math.max(v.r,i.x+m.x),t:Math.min(v.t,i.y-m.y),b:Math.max(v.b,i.y+m.y)}},{l:Infinity,r:-Infinity,t:Infinity,b:-Infinity});
 let box=extent(),scale=Math.min(1,.96/(box.r-box.l),.96/(box.b-box.t));
 if(scale<1){for(const i of members){i.x=g.cx+(i.x-g.cx)*scale;i.y=g.cy+(i.y-g.cy)*scale;i.w*=scale}g.spacing*=scale;g.memberSize=(g.memberSize??.025)*scale;box=extent()}
 const dx=clamp(0,.02-box.l,.98-box.r),dy=clamp(0,.02-box.t,.98-box.b);g.cx+=dx;g.cy+=dy;for(const i of members){i.x+=dx;i.y+=dy}
}
function fitWholeScene(keepOffset=false){
 if(!items.length)return;
 const box=items.reduce((v,i)=>{const m=footprint(i);return {l:Math.min(v.l,i.x-m.x),r:Math.max(v.r,i.x+m.x),t:Math.min(v.t,i.y-m.y),b:Math.max(v.b,i.y+m.y)}},{l:Infinity,r:-Infinity,t:Infinity,b:-Infinity});
 const cx=keepOffset?.5:(box.l+box.r)/2,cy=keepOffset?.5:(box.t+box.b)/2,k=keepOffset?Math.min(1,.46/Math.max(Math.abs(box.l-.5),Math.abs(box.r-.5)),.46/Math.max(Math.abs(box.t-.5),Math.abs(box.b-.5))):Math.min(1,.92/(box.r-box.l),.92/(box.b-box.t));
 for(const i of items){i.x=.5+(i.x-cx)*k;i.y=.5+(i.y-cy)*k;if(i.type==='text')i.fontSize*=k;else i.w*=k}
 for(const g of groups){g.cx=.5+(g.cx-cx)*k;g.cy=.5+(g.cy-cy)*k;g.spacing*=k;g.memberSize=(g.memberSize??.025)*k}
}
function fitPositionsKeepSizes(){
 if(!items.length)return;
 let reach=0;for(const i of items){const f=footprint(i);reach=Math.max(reach,Math.abs(i.x-.5)+f.x,Math.abs(i.y-.5)+f.y)}
 const k=Math.min(1,.48/Math.max(.001,reach));if(k>=1)return;
 for(const i of items){i.x=.5+(i.x-.5)*k;i.y=.5+(i.y-.5)*k}
 for(const g of groups){g.cx=.5+(g.cx-.5)*k;g.cy=.5+(g.cy-.5)*k;g.spacing*=k}
}
function capturePieceBaseline(){pieceBaseline={items:structuredClone(items),groups:structuredClone(groups),scale:structureScale,air:structureAir,angle:bandAngle,position:bandPosition}}
function editStructure(){
 if(!pieceBaseline)capturePieceBaseline();const b=pieceBaseline;
 const scale=+$('structureScale').value,air=+$('structureAir').value,angle=+$('bandAngle').value,position=+$('bandPosition').value;
 const k=scale/b.scale,size=clamp(Math.pow(b.air/air,.45),.78,1.22),a=(angle-b.angle)*Math.PI/180,r=ratio();
 items=structuredClone(b.items);groups=structuredClone(b.groups);
 const move=(i,xkey,ykey)=>{const x=i[xkey]-.5,y=(i[ykey]-.5)*r;i[xkey]=.5+k*(x*Math.cos(a)-y*Math.sin(a));i[ykey]=.5+(k*(x*Math.sin(a)+y*Math.cos(a))+(position-b.position)/100)/r};
 for(const i of items){move(i,'x','y');if(i.type==='text')i.fontSize*=size;else{i.w*=size;i.style.rotation+=angle-b.angle}}
 for(const g of groups){move(g,'cx','cy');g.spacing*=k;g.memberSize=(g.memberSize??.025)*size;g.angle+=angle-b.angle}
  if(scale!==b.scale||air!==b.air||angle!==b.angle||position!==b.position)fitPositionsKeepSizes();
 structureScale=scale;structureAir=air;bandAngle=angle;bandPosition=position;
 $('structureScaleValue').value=scale+'%';$('structureAirValue').value=air+'%';syncBand();if(active()?.type==='shape')state=active().style;schedule();
}
function containScene(){const grouped=new Set();for(const g of groups){if(g.type==='manual'){g.cx=groupMembers(g).reduce((a,i)=>a+i.x,0)/Math.max(1,groupMembers(g).length);g.cy=groupMembers(g).reduce((a,i)=>a+i.y,0)/Math.max(1,groupMembers(g).length)}containGroup(g);for(const i of groupMembers(g))grouped.add(i.id)}for(const i of items)if(!grouped.has(i.id))containItem(i)}
function minimumContentRatio(){let min=1/3;for(const i of items){const room=1-2*Math.abs(i.y-.5);if(room<=0)continue;const height=i.type==='text'?(i.fontSize*1.25+8)/1520:i.w*(.5+texturePaddingFraction(i));min=Math.max(min,height/room)}return clamp(min,1/3,3)}
function status(s){$('status').textContent=s}
function groupFor(item){return item?groups.find(g=>g.type==='manual'&&g.memberIds?.includes(item.id))??groups.find(g=>g.id===item.groupId||g.anchorId===item.id):null}
function syncGroup(){const g=groupFor(active());$('groupTools').hidden=!g;if(!g)return;const manual=g.type==='manual';if(g.colonyText)syncColonyControls(g.colonyText);$('groupName').textContent=manual?(g.colonyText?`Palabra · ${g.colonyText.word}`:`Grupo manual · ${groupMembers(g).length} capas`):g.type==='axis'?'Secuencia sobre un eje':'Satélites alrededor de un centro';for(const id of ['groupCount','groupSpacing','groupScatter','groupAngle','groupBreaks','groupSweep'])$(id).closest('label').hidden=manual;$('ungroup').textContent=manual?'Desagrupar capas':'Desvincular grupo';if(!manual)for(const [key,value,unit]of [['Count',g.count,''],['Spacing',g.spacing,'%'],['Scatter',g.scatter,'%'],['Angle',g.angle,'°'],['Breaks',g.breaks??50,'%'],['Sweep',g.sweep??245,'°']]){$('group'+key).value=value;$('group'+key+'Value').value=Math.round(value*10)/10+unit}}
function makeManualGroup(){const chosen=[...$('layers').selectedOptions].map(o=>items.find(i=>i.id===+o.value)).filter(Boolean);if(chosen.length<2){status('Seleccioná al menos dos capas con Ctrl o Shift.');return}if(chosen.some(i=>groupFor(i))){status('Desvinculá primero las capas que ya pertenecen a un grupo.');return}const g={id:++groupCounter,type:'manual',angle:0,spacing:0,count:chosen.length,scatter:0,cx:chosen.reduce((s,i)=>s+i.x,0)/chosen.length,cy:chosen.reduce((s,i)=>s+i.y,0)/chosen.length,memberIds:chosen.map(i=>i.id)};groups.push(g);select(chosen.some(i=>i.id===selected)?selected:chosen[0].id);status(`${chosen.length} capas agrupadas. Podés editar cada capa y mover el grupo.`)}
function layoutGroup(g){
 const members=items.filter(i=>i.groupId===g.id),a=g.angle*Math.PI/180,r=ratio(),seed=g.seed??g.id,breaks=(g.breaks??50)/100;
 let offsets=[0];for(let k=1;k<members.length;k++){const h=hash(k,37,seed),gap=h>.7?1+breaks*(1.5+h*2):1-breaks*.45;offsets.push(offsets.at(-1)+gap)}
 const total=offsets.at(-1)||1;
 members.forEach((item,k)=>{const u=offsets[k]/total,jitter=(hash(k,9,seed)-.5)*g.scatter/100;let dx,dy;
 if(g.type==='axis'){dx=(offsets[k]-total/2)*g.spacing/100;dy=0;item.w=(g.memberSize??.028)*(.38+.62*(1-u))*(.72+.45*hash(k,5,seed))}
 else{const angle=u*(g.sweep??250)*Math.PI/180,radius=g.spacing/100*(1+jitter*.85);dx=Math.cos(angle)*radius;dy=Math.sin(angle)*radius;item.w=(g.memberSize??.025)*(.28+.72*hash(k,5,seed))}
 item.x=g.cx+dx*Math.cos(a)-dy*Math.sin(a);item.y=g.cy+(dx*Math.sin(a)+dy*Math.cos(a))/r;
 });containGroup(g)
}
function addGroup(type,cx=.5,cy=.5,count=9,spacing=type==='axis'?2.4:7){
 const g={id:++groupCounter,type,cx,cy,count,spacing,scatter:type==='axis'?20:38,angle:0,breaks:55,sweep:245,seed:sceneSeed+groupCounter*47,anchorId:null};
 if(type==='radial'){const anchor=newItem('mold',cx,cy,.15);Object.assign(anchor.style,{blur:48,porosity:40,core:75,filaments:38});items.push(anchor);g.anchorId=anchor.id}
 groups.push(g);const colors=type==='axis'?['#ff4c52','#ff9c20','#ffc21c']:['#27633f','#6a983a','#dce642'];
 for(let k=0;k<count;k++){const item=newItem(k%7===0?'ring':'halo');item.groupId=g.id;const col=colors[Math.floor(hash(k,4,g.seed)*colors.length)];Object.assign(item.style,{c1:col,c2:col,c3:col,size:82,blur:k%6===0?35:10,core:0,halo:0,grain:22,porosity:k%3===0?38:8,opacity:72+hash(k,3,g.seed)*24});items.push(item)}
 layoutGroup(g);return g;
}
function editGroup(){const g=groupFor(active());if(!g)return;g.count=+$('groupCount').value;g.spacing=+$('groupSpacing').value;g.scatter=+$('groupScatter').value;g.angle=+$('groupAngle').value;g.breaks=+$('groupBreaks').value;g.sweep=+$('groupSweep').value;let members=items.filter(i=>i.groupId===g.id);while(members.length<g.count){const item=newItem('halo');item.groupId=g.id;item.style={...members[0].style,seed:++idCounter};items.push(item);members.push(item)}if(members.length>g.count){const remove=new Set(members.slice(g.count).map(i=>i.id));items=items.filter(i=>!remove.has(i.id));if(remove.has(selected)){selected=members[0].id;state=members[0].style;sync()}}layoutGroup(g);list();syncGroup();schedule()}
function newItem(preset,x=.5,y=.5,w=.28){return {id:++idCounter,type:'shape',name:({halo:'Halo',capsule:'Cápsula',pair:'Pareja',ring:'Anillo',arc:'Arco',fragment:'Fragmento',mold:'Filamentos',band:'Banda',smoothcol:'Colonia lisa',wrinkled:'Colonia plegada',zoned:'Colonia zonada',cotton:'Cobertura algodonosa',hairy:'Colonia peluda',rimmed:'Colonia aureolada',spotted:'Colonia con manchas',branching:'Expansión ramificada',granular:'Colonia granular',fan:'Crecimiento unilateral',patchy:'Pigmentos irregulares'})[preset],x,y,w,style:{...base,...presets[preset],seed:Math.floor((semillaFija===null?Math.random():hash(items.length,77,semillaFija))*100000),blur:Math.max(10,presets[preset]?.blur??base.blur),transparent:true,blend:'source-over'}}}
function dockElementControls(){const target=$('elementInspectorAnchor');for(const id of ['constructionSection','colorSection','materialSection'])target.append($(id))}
function updateModeHelp(){const single=mode==='single';$('addHeading').textContent=single?'Forma base':'Añadir elementos';$('addHelp').textContent=single?'Elegí una forma y ajustá sus propiedades en este panel.':'Elegí una forma para sumar a la composición. Después podés moverla y editarla.';$('groupAddTools').hidden=single;$('canvasHelp').textContent=single?'Elegí una forma a la izquierda y ajustala a la derecha.':'Elegí un elemento para ver sus propiedades. Arrastrá los bordes del lienzo para cambiar el formato.'}
function list(){const sel=$('layers'),counts=new Map();sel.replaceChildren();for(const [index,item]of [...items].reverse().entries()){const label=item.type==='text'?`Texto: ${item.text}`:item.name,count=(counts.get(label)||0)+1;counts.set(label,count);let opt=document.createElement('option');opt.value=item.id;opt.textContent=`${String(index+1).padStart(2,'0')} · ${label}${item.type==='text'?'':` ${String(count).padStart(2,'0')}`}`;sel.append(opt);opt.selected=boxSelectionIds.includes(item.id)}if(!boxSelectionIds.length)sel.value=selected??''}
function select(id,preserveMulti=false){if(!preserveMulti)boxSelectionIds=[];if(inlineEditingId!==null&&inlineEditingId!==id&&typeof finishInlineEdit==='function')finishInlineEdit();selected=id;const item=active();if(item?.type==='shape')state=item.style;else state={...base,...paper};state.background=paper.background;state.transparent=paper.transparent;sync();$('selectedControls').hidden=mode!=='piece'||!item;$('selectionHint').hidden=mode!=='piece'||!!item;$('textTools').hidden=item?.type!=='text';$('itemWidthLabel').hidden=item?.type==='text';$('itemWidth').disabled=!item||item.type==='text';$('itemWidth').value=(item?.w??.28)*100;$('widthValue').value=Math.round((item?.w??0)*100)+'%';for(const id of ['constructionSection','colorSection','materialSection'])$(id).hidden=mode==='piece'&&item?.type!=='shape';if(item?.type==='text'){$('textContent').value=item.text;$('fontSize').value=item.fontSize;$('fontValue').value=Math.round(item.fontSize*10)/10+' px';$('textContainer').checked=!!item.container;$('fontFamily').value=fontFamilies.includes(item.fontFamily)?item.fontFamily:'Sentient';$('containerControls').hidden=!item.container;$('containerColor').value=item.containerColor??'#202c2e';$('textColor').value=item.textColor??'#fffbee';for(const key of ['containerPadding','containerRadius','containerBlur']){const v=item[key]??({containerPadding:45,containerRadius:100,containerBlur:0})[key];$(key).value=v;$(key+'Value').value=v+(key==='containerBlur'?' px':'%')}$('textBlur').value=item.blur??0;$('textBlurValue').value=(item.blur??0)+' px';$('textOpacityLabel').textContent=item.container?'Opacidad de cápsula':'Opacidad de texto';const opacity=item.container?(item.containerOpacity??88):(item.opacity??100);$('textOpacity').value=opacity;$('textOpacityValue').value=opacity+'%'}for(const key of ['shape','gradient','c1','c2','c3','blend',...ranges.map(r=>r[1])])$(key).disabled=mode==='piece'&&item?.type!=='shape';$('modeTag').textContent=mode==='piece'?(item?`Editando · ${item.type==='text'?item.text:item.name}`:'Composición'):'Elemento';list();syncGroup();schedule()}
function setMode(next){mode=next;dockElementControls();$('compositionTools').hidden=mode!=='piece';$('layerTools').hidden=mode!=='piece';$('singleMode').setAttribute('aria-pressed',mode==='single');$('pieceMode').setAttribute('aria-pressed',mode==='piece');updateModeHelp();$('modeTag').textContent=mode==='piece'?'Composición':'Elemento';if(mode==='piece'){if(!items.length)generate();else select(selected)}else{state={...base,...presets[current],...paper,blur:Math.max(10,presets[current]?.blur??base.blur)};sync();for(const key of ['shape','gradient','c1','c2','c3','blend',...ranges.map(r=>r[1])])$(key).disabled=false;for(const id of ['constructionSection','colorSection','materialSection'])$(id).hidden=false;$('selectedControls').hidden=true;$('selectionHint').hidden=true;schedule()}fit();}
function fit(){const box=document.querySelector('.workspace');const r=mode==='piece'?ratio():1;const rect=box.getBoundingClientRect();const available=Math.max(100,Math.min(rect.width-60,(rect.height-40)/r)),w=mode==='piece'&&manualViewWidth?Math.min(manualViewWidth,available):available;$('art').style.width=w+'px';$('art').style.height=(w*r)+'px';$('art').style.aspectRatio='1 / '+r;if(typeof updateDirectUI==='function')updateDirectUI();}
window.addEventListener('resize',fit);
function syncTimeline(){if(!$('timelinePosition'))return;$('timelinePosition').value=Math.round(timelineProgress*1000);$('timelineValue').value=Math.round(timelineProgress*100)+'%';$('playTimeline').textContent=timelinePlaying?'Ⅱ':'▶';$('playTimeline').setAttribute('aria-label',timelinePlaying?'Pausar animación':'Reproducir animación')}
function setTimeline(value){timelineProgress=clamp(value,0,1);syncTimeline();schedule()}
function playTimeline(){timelinePlaying=!timelinePlaying;const start=performance.now()-timelineProgress*9000;syncTimeline();if(!timelinePlaying)return;const tick=now=>{if(!timelinePlaying)return;timelineProgress=Math.min(1,(now-start)/9000);syncTimeline();schedule();if(timelineProgress>=1){timelinePlaying=false;syncTimeline();return}timelineRaf=requestAnimationFrame(tick)};timelineRaf=requestAnimationFrame(tick)}
async function exportTimelineMp4(){if(mode!=='piece'||!items.length){status('Generá una composición antes de exportar el MP4.');return}const button=$('exportMp4');button.disabled=true;timelinePlaying=false;syncTimeline();status('Preparando exportación MP4…');try{const {Output,Mp4OutputFormat,BufferTarget,CanvasSource,Quality}=await import('https://esm.sh/mediabunny');const width=640,height=Math.round(width*ratio()),fps=24,duration=9,frames=fps*duration,frame=document.createElement('canvas');frame.width=width;frame.height=height;const target=new BufferTarget(),output=new Output({format:new Mp4OutputFormat(),target}),source=new CanvasSource(frame,{codec:'avc',quality:new Quality('high'),latencyMode:'quality',transform:{frameRate:fps}});output.addVideoTrack(source,{frameRate:fps});await output.start();for(let n=0;n<frames;n++){paintScene(frame,width,false,n/(frames-1));await source.add(n/fps,1/fps);if(n%24===0)status(`Generando MP4 · ${Math.round(n/frames*100)}%`)}await source.close();await output.finalize();const blob=new Blob([target.buffer],{type:'video/mp4'});download(blob,`colonias-crecimiento-${Date.now()}.mp4`);setTimeline(1);status(`MP4 listo · ${(blob.size/1048576).toFixed(1)} MB.`)}catch(error){status('No se pudo exportar MP4: '+(error.message||'revisá tu conexión e intentá otra vez.'))}finally{button.disabled=false}}
$('timelinePosition').oninput=()=>{timelinePlaying=false;setTimeline(+$('timelinePosition').value/1000)};$('playTimeline').onclick=playTimeline;$('exportMp4').onclick=exportTimelineMp4;
function generatePetri(){
 items=[];groups=[];sceneSeed=semillaFija??Math.floor(Math.random()*1000000000);const rnd=k=>hash(k,sceneSeed,sceneSeed),r=ratio(),diameter=.76*Math.min(1,r);
 const colors=[['#ff4c52','#f58bc3','#fffbee'],['#ff9c20','#ffc21c','#fffbee'],['#27633f','#6a983a','#dce642'],['#f58bc3','#ff4c52','#ffc21c']];
 const edge=newItem('ring',.5,.5,diameter);edge.role='petri-rim';Object.assign(edge.style,{size:85,ringWidth:2,blur:10,halo:0,grain:18,opacity:48,c1:'#27633f',c2:'#6a983a',c3:'#dce642'});items.push(edge);
 const rotation=rnd(10)*Math.PI*2,turn=rnd(11)<.5?1:-1;
 let serial=0;
 function colony(x,y,w,preset,family,kind){
  const k=serial++,limit=Math.max(0,diameter*.38-w*.48),dist=Math.hypot(x,y);if(dist>limit){x*=limit/dist;y*=limit/dist}
  const item=newItem(preset,.5+x,.5+y/r,w),c=colors[family%colors.length];
  Object.assign(item.style,{c1:c[0],c2:c[1],c3:c[2],size:kind==='fine'?68:78,blur:kind==='soft'?32+rnd(k+90)*20:10+rnd(k+90)*8,halo:kind==='soft'?12:2,core:kind==='soft'?25:65+rnd(k+180)*25,grain:18+rnd(k+280)*25,porosity:kind==='rough'?35+rnd(k+380)*30:5+rnd(k+380)*18,irregularity:kind==='rough'?22:3,opacity:65+rnd(k+480)*30,seed:Math.floor(rnd(k+580)*100000)});items.push(item);return item;
 }
 const family0=Math.floor(rnd(32)*colors.length),anchors=[];
 // Veladuras editables conectan el fondo sin cubrir toda la placa.
 for(let j=0;j<3;j++){const angle=rotation+j*2.1,rad=diameter*.12;const wash=colony(Math.cos(angle)*rad,Math.sin(angle)*rad,diameter*(.38+rnd(40+j)*.1),'halo',(family0+j)%colors.length,'soft');Object.assign(wash.style,{opacity:30,core:0,blur:55,porosity:20})}
 // Cada masa parte de la anterior y la invade parcialmente.
 for(let j=0;j<4;j++){
  const w=diameter*(.29+rnd(60+j)*.09),angle=rotation+turn*(j*1.8+.2),prev=anchors[j-1];
  let x=j===0?Math.cos(angle)*diameter*.10:prev.x+Math.cos(angle)*(prev.w+w)*.26;
  let y=j===0?Math.sin(angle)*diameter*.10:prev.y+Math.sin(angle)*(prev.w+w)*.26;
  const limit=diameter*.38-w*.48,d=Math.hypot(x,y);if(d>limit){x*=limit/d;y*=limit/d}
  const item=colony(x,y,w,j%2?'halo':'mold',(family0+j)%colors.length,j%2?'smooth':'rough');
  anchors.push({x,y,w,family:(family0+j)%colors.length,item});
 }
 // Algunas colonias dejan un borde concéntrico visible sobre su centro.
 for(let j=0;j<anchors.length;j++)if(rnd(850+j)>.35){const a=anchors[j],rim=colony(a.x,a.y,a.w*(.70+rnd(860+j)*.16),'ring',a.family,'smooth');Object.assign(rim.style,{ringWidth:3+rnd(870+j)*4,blur:10,opacity:48,core:0})}
 // Formas medianas se apoyan sobre bordes existentes; algunas quedan más encima.
 const medium=12+Math.round(density*.13);
 for(let j=0;j<medium;j++){const a=anchors[j%anchors.length],angle=rotation+turn*(j*2.4+rnd(100+j)*.6),w=diameter*(.075+rnd(200+j)*.075),rad=(a.w+w)*(.25+rnd(300+j)*.12);colony(a.x+Math.cos(angle)*rad,a.y+Math.sin(angle)*rad,w,j%6===0?'ring':'halo',j%3===0?(a.family+1)%colors.length:a.family,j%5===0?'rough':'smooth')}
 // Un arco de microcolonias sigue el borde hacia el encuentro entre dos masas.
 const first=anchors[Math.floor(rnd(880)*anchors.length)],second=anchors[(anchors.indexOf(first)+1)%anchors.length],trail=9+Math.round(density/12);
 const joinAngle=Math.atan2(second.y-first.y,second.x-first.x);
 // Cada placa elige una relación: borde, superposición libre o mezcla.
 const smallLogic=Math.min(2,Math.floor(rnd(1200)*3));
 function behind(item,anchor){const pos=items.indexOf(item),before=items.indexOf(anchor.item);if(pos>=0&&before>=0&&pos>before){items.splice(pos,1);items.splice(before,0,item)}}
 if(smallLogic!==1)for(let j=0;j<trail;j++){const angle=joinAngle+(j/(trail-1)-.5)*1.35,rad=first.w*(.39+(rnd(900+j)-.5)*.10),w=diameter*(.014+rnd(930+j)*.024),item=colony(first.x+Math.cos(angle)*rad,first.y+Math.sin(angle)*rad,w,'halo',j%3===0?second.family:first.family,'fine');if(j%3!==0)behind(item,first)}
 // La mezcla asigna cada punto a un borde o a la superficie de una colonia.
 const small=18+Math.round(density*.32);
 for(let j=0;j<small;j++){const n=Math.floor(rnd(1250+j)*anchors.length),a=anchors[n],next=anchors[(n+1)%anchors.length],onEdge=smallLogic===0||(smallLogic===2&&rnd(1350+j)<.5),base=Math.atan2(next.y-a.y,next.x-a.x),angle=onEdge?base+(rnd(500+j)-.5)*2.3:rnd(500+j)*Math.PI*2,rad=onEdge?a.w*(.39+(rnd(600+j)-.5)*.17):a.w*.32*Math.sqrt(rnd(600+j)),w=diameter*(.012+Math.pow(rnd(700+j),2)*.028),item=colony(a.x+Math.cos(angle)*rad,a.y+Math.sin(angle)*rad,w,j%11===0?'pair':'halo',j%4===0?(a.family+1)%colors.length:a.family,'fine');if(onEdge&&j%4!==0)behind(item,a)}
  compositionLogic='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}applyColorMix();syncBand();fitWholeScene();pieceBaseline=null;selected=null;timelineProgress=1;select(null);syncTimeline();status('Placa generada · colonias editables.');
}
function generateFigurativeExample(){
 items=[];groups=[];cache.clear();sceneSeed=20261109;timelineProgress=1;format='square';$('format').value='square';paper={background:'#fffbee',transparent:false};
 const put=(preset,x,y,w,extra={})=>{const item=newItem(preset,x,y,w);item.style={...item.style,...extra,seed:1000+items.length*173};items.push(item);return item};
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642'});rim.role='petri-rim';rim.petriExampleRim=true;
 // Veladuras compartidas: conectan los grupos sin ocultar sus capas editables.
 for(const [x,y,w,c1,c2] of [[.38,.46,.30,'#b6c6a6','#eee4cf'],[.48,.51,.34,'#dec9a3','#eee4cf'],[.57,.56,.29,'#dfb5ab','#eee4cf'],[.66,.48,.31,'#b6c6a6','#eee4cf'],[.42,.65,.30,'#dec9a3','#dfb5ab'],[.62,.66,.27,'#b6c6a6','#dec9a3']]){const veil=put('halo',x,y,w,{size:80,blur:75,halo:20,grain:12,core:0,opacity:32,c1,c2,c3:'#fffbee'});veil.role='transition'}
 put('cotton',.70,.38,.40,{opacity:72,detail:82,filaments:60,grain:17,focusCount:4,focusSize:18,focusSpread:48,c1:'#202c2e',c2:'#fffbee',c3:'#b6c6a6'});put('hairy',.30,.41,.25,{opacity:55,detail:70,filaments:65,grain:17,c2:'#b6c6a6'});
 put('branching',.70,.63,.38,{opacity:76,detail:86,branchLength:125,branchSpread:115,branchDensity:10});
 put('smoothcol',.49,.22,.18,{c1:'#dec9a3',c2:'#eee4cf',c3:'#fffbee',detail:22});
 put('smoothcol',.58,.29,.14,{c1:'#dec9a3',c2:'#eee4cf',c3:'#fffbee'});
 put('wrinkled',.44,.38,.18,{detail:82,c1:'#dec9a3',c2:'#eee4cf',c3:'#fffbee'});put('smoothcol',.35,.48,.15,{c1:'#dec9a3',c2:'#eee4cf',c3:'#fffbee'});
 put('wrinkled',.42,.62,.21,{detail:76,c1:'#dfb5ab',c2:'#eee4cf',c3:'#fffbee'});
 put('rimmed',.57,.47,.13,{c1:'#ff4c52',c2:'#f58bc3',c3:'#ff9c20'});
 put('zoned',.53,.59,.18,{zones:4,detail:72});
 put('granular',.43,.80,.14,{c1:'#202c2e',c2:'#ff4c52',c3:'#f58bc3'});put('spotted',.43,.80,.10,{opacity:65,zones:4});put('zoned',.51,.82,.12,{zones:3,detail:80});
 const anchors=[[.38,.47],[.40,.59],[.52,.55],[.61,.62],[.68,.66],[.31,.60],[.44,.38],[.55,.48],[.35,.70]];
 for(let i=0;i<150;i++){const a=anchors[i%anchors.length],u=hash(i,7,sceneSeed),angle=hash(i,8,sceneSeed)*Math.PI*2,rad=.012+Math.sqrt(hash(i,9,sceneSeed))*.083,w=.006+u*u*.027,green=i%4===0,item=put('halo',a[0]+Math.cos(angle)*rad,a[1]+Math.sin(angle)*rad,w,{size:80,blur:27,halo:10,grain:10,core:20,opacity:52+Math.round(u*30),c1:green?'#8a8e5c':'#ffc21c',c2:green?'#b6c6a6':'#ff9c20',c3:green?'#dec9a3':'#dec9a3'});item.role='satellite'}
 for(const i of items)if(i!==rim){i.x=.5+(i.x-.5)*1.12;i.y=.5+(i.y-.5)*1.12;i.w*=1.08}
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;containScene();
 // La circunferencia visible depende de la escala interna del anillo, no de su caja.
 rim.w=.98;const radius=rim.w*rim.style.size/200-.015;
 for(const i of items){if(i===rim)continue;const s=i.style,reach=s.shape==='branching'?1.45:s.shape==='hairy'?1.18:s.shape==='cotton'?1.1:1,extent=i.w*((s.size/200)*reach+Math.min(.08,s.blur/760*1.5)+s.halo/200),distance=Math.hypot(i.x-.5,i.y-.5),room=Math.max(0,radius-extent);if(distance>room&&distance){i.x=.5+(i.x-.5)*room/distance;i.y=.5+(i.y-.5)*room/distance}}
 setMode('piece');select(null);syncTimeline();fit();status('Placa figurativa editable · seleccioná una forma para ajustarla.');
}
$('figureExample').onclick=generateFigurativeExample;
function generateAmberPlate(){
 items=[];groups=[];sceneSeed=semillaFija??Math.floor(Math.random()*1000000);timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra)=>{const item=newItem(preset,x,y,w);item.style={...item.style,...extra};items.push(item);return item};
 const medium=put('halo',.5,.5,.98,{shape:'disk',size:83,irregularity:0,halo:0,blur:10,core:0,grain:12,porosity:0,opacity:100,c1:'#c28a37',c2:'#e8ae2f',c3:'#efcc6d',seed:482});medium.role='petri-medium';medium.name='Medio ámbar';medium.petriExampleRim=true;
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,halo:0,blur:6,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:910});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 const count=350+Math.round(density*8),r=.375,anchors=Array.from({length:18},(_,j)=>{const a=hash(j,31,sceneSeed)*Math.PI*2,d=Math.sqrt(hash(j,32,sceneSeed))*.29;return [.5+Math.cos(a)*d,.5+Math.sin(a)*d]});
 for(let j=0;j<count;j++){
  const u=hash(j,7,sceneSeed),a=hash(j,8,sceneSeed)*Math.PI*2,cluster=hash(j,10,sceneSeed)<.38,anchor=anchors[j%anchors.length],d=Math.sqrt(hash(j,9,sceneSeed))*(cluster?.065:r),origin=cluster?anchor:[.5,.5];let x=origin[0]+Math.cos(a)*d,y=origin[1]+Math.sin(a)*d;
  const variant=Math.floor(hash(j,11,sceneSeed)*8),size=u<.60?.0065:u<.88?.0105:u<.98?.017:.025,dist=Math.hypot(x-.5,y-.5),room=r-size*.5;if(dist>room){x=.5+(x-.5)*room/dist;y=.5+(y-.5)*room/dist}
  const item=put('smoothcol',x,y,size,{size:80,irregularity:variant*3,blur:18,halo:4,core:35,detail:15,grain:12,porosity:0,opacity:variant%3===0?72:90,c1:'#fffbee',c2:variant%2?'#f3ead1':'#eee4cf',c3:'#dec9a3',seed:200+variant});item.role='small-colony';item.name='Colonia pequeña';
 }
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status(`Placa ámbar editable · ${count} colonias.`);
}
$('lacticPlate').onclick=generateAmberPlate;
function generateYeastPlate(){
 items=[];groups=[];cache.clear();sceneSeed=1152026;timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra)=>{const item=newItem(preset,x,y,w);item.style={...item.style,...extra};items.push(item);return item};
 const medium=put('halo',.5,.5,.98,{shape:'disk',size:83,irregularity:0,halo:0,blur:12,core:0,grain:14,porosity:0,opacity:100,c1:'#80664d',c2:'#80664d',c3:'#dec9a3',seed:115});medium.role='petri-medium';medium.name='Medio';medium.petriExampleRim=true;
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,halo:0,blur:6,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:116});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 const paths=[[[.20,.75],[.19,.55],[.25,.31],[.29,.20],.032],[[.46,.49],[.43,.37],[.48,.23],[.51,.18],.027],[[.63,.69],[.62,.51],[.67,.27],[.69,.17],.040],[[.72,.73],[.73,.50],[.76,.30],[.76,.22],.037],[[.81,.72],[.82,.53],[.83,.35],[.85,.28],.048],[[.30,.82],[.48,.80],[.71,.67],[.88,.61],.040],[[.27,.74],[.44,.73],[.65,.61],[.78,.58],.023],[[.38,.62],[.46,.61],[.55,.57],[.62,.55],.018]];
 function curve(p,t){const u=1-t;return [0,1].map(k=>u*u*u*p[0][k]+3*u*u*t*p[1][k]+3*u*t*t*p[2][k]+t*t*t*p[3][k])}
 function colony(x,y,w,variant,opacity=90){const distance=Math.hypot(x-.5,y-.5),room=.38-w*.4;if(distance>room){x=.5+(x-.5)*room/distance;y=.5+(y-.5)*room/distance}const streak=opacity<70,item=put('smoothcol',x,y,w,{size:80,irregularity:12+variant*3,blur:streak?38:19,halo:4,core:streak?0:36,detail:streak?4:18,grain:streak?8:13,porosity:0,opacity,c1:'#fffbee',c2:'#f3ead1',c3:'#dec9a3',seed:820+variant});item.role='yeast-colony';item.name='Crecimiento de levadura';return item}
 for(const [n,path] of paths.entries()){const count=path[4]>.025?78:44;for(let j=0;j<count;j++){const t=j/(count-1),[x,y]=curve(path,t),jitter=(hash(j,n+29,sceneSeed)-.5)*.006,w=path[4]*(.88+.25*hash(j,n+42,sceneSeed));colony(x+jitter,y-jitter,w,(j+n)%6,54)}}
 const dotted=[[[.21,.72],[.20,.52],[.24,.29],[.28,.20]],[[.30,.59],[.31,.43],[.33,.30],[.35,.22]],[[.38,.63],[.38,.47],[.39,.34],[.39,.25]],[[.50,.55],[.52,.47],[.52,.30],[.54,.19]],[[.60,.69],[.64,.49],[.66,.32],[.67,.23]],[[.24,.74],[.39,.73],[.60,.64],[.78,.56]]];
 for(let n=0;n<dotted.length;n++)for(let j=0;j<26;j++){const t=(j+hash(j,n+67,sceneSeed)*.8)/27,[x,y]=curve(dotted[n],t),a=hash(j,n+91,sceneSeed)*Math.PI*2,scatter=.003+hash(j,n+92,sceneSeed)*.014,w=.005+Math.pow(hash(j,n+93,sceneSeed),2)*.017;colony(x+Math.cos(a)*scatter,y+Math.sin(a)*scatter,w,(j+n)%6,86)}
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status('L-115-CAR · estudio preliminar de la referencia de S. cerevisiae.');
}
function generateBeerPlate(){
 items=[];groups=[];cache.clear();sceneSeed=115262;timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra={})=>{const i=newItem(preset,x,y,w);i.style={...i.style,...extra};items.push(i);return i};
 const agar=put('halo',.5,.5,.98,{shape:'disk',size:83,irregularity:0,halo:0,blur:12,core:0,grain:12,porosity:0,opacity:90,c1:'#c28a37',c2:'#dec9a3',c3:'#efcc6d',seed:115});agar.role='petri-medium';agar.name='Medio ámbar';agar.petriExampleRim=true;
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:116});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 function mark(x,y,w,v,opacity,pop){const i=put('smoothcol',x,y,w,{size:80,c1:'#fffbee',c2:'#f3ead1',c3:'#dec9a3',opacity,blur:opacity<70?30:15,core:opacity<70?0:35,detail:14,grain:12,porosity:0,irregularity:8+v*2,seed:1100+v});i.role=pop;i.name=pop==='beer-saccharomyces'?'S. cerevisiae · referencia':'K. marxianus · referencia';return i}
 // Las dos zonas interpretan estrías observadas en cultivos distintos; no son rasgos diagnósticos.
 for(let row=0;row<3;row++)for(let j=0;j<48;j++){const t=j/47,x=.25+t*(.37+hash(row,1,sceneSeed)*.07)+(hash(j,row+40,sceneSeed)-.5)*.005,y=.70-t*.28+row*.014+.013*Math.sin(t*4+row*.6)+(hash(j,row+41,sceneSeed)-.5)*.004,w=.027+hash(j,row+42,sceneSeed)*.009;mark(x,y,w,(j+row)%6,50,'beer-saccharomyces')}
 for(let row=0;row<4;row++)for(let j=0;j<42;j++){const t=j/41,x=.36+t*(.29+hash(row,2,sceneSeed)*.08)+(hash(j,row+50,sceneSeed)-.5)*.005,y=.30+row*.014+.012*Math.sin(t*4+row*.7)+(hash(j,row+51,sceneSeed)-.5)*.004,w=.025+hash(j,row+52,sceneSeed)*.009;mark(x,y,w,(j+row)%6,50,'beer-kluyveromyces')}
 for(let j=0;j<105;j++){const v=hash(j,7,sceneSeed),pop=j%2?'beer-saccharomyces':'beer-kluyveromyces',x=(pop==='beer-saccharomyces'?.28:.42)+hash(j,8,sceneSeed)*.30,y=(pop==='beer-saccharomyces'?.48:.31)+hash(j,9,sceneSeed)*.26,dist=Math.hypot(x-.5,y-.5);if(dist>.36)continue;mark(x,y,.007+v*v*.018,j%6,82,pop)}
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status('L-115-CAR · composición propuesta con dos referencias de levaduras.');
}
$('yeastPlate').onclick=generateBeerPlate;
$('honeyPlate').onclick=()=>{generateYeastPlate();status('L-108-PDA · estudio de la misma referencia de S. cerevisiae usada para L-115-CAR.')};
function generateMoldPlate(){
 items=[];groups=[];cache.clear();sceneSeed=2592026;timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra={})=>{const item=newItem(preset,x,y,w);item.style={...item.style,...extra};items.push(item);return item};
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:259});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 // Pequeños focos difusos, más numerosos y separados del grupo principal.
 for(let j=0;j<68;j++){const a=hash(j,1,sceneSeed)*Math.PI*2,d=Math.sqrt(hash(j,2,sceneSeed))*.34,x=.47+Math.cos(a)*d,y=.50+Math.sin(a)*d;if(x>.68)continue;const w=.018+hash(j,3,sceneSeed)*.030,item=put('cotton',x,y,w,{size:70,focusCount:1,c1:'#dec9a3',c2:'#fffbee',c3:'#eee4cf',opacity:26+Math.round(hash(j,4,sceneSeed)*18),blur:36,filaments:35,detail:40,grain:15,porosity:8,seed:900+j%8});item.role='mold-fleck';item.name='Foco tenue'}
 // Cuerpos blancos que se superponen y comparten una envolvente.
 const masses=[[.66,.41,.27],[.72,.49,.31],[.68,.59,.29],[.78,.40,.24],[.78,.53,.24]];
 for(const [j,[x,y,w]] of masses.entries()){const veil=put('halo',x,y,w*1.05,{size:76,c1:'#b6c6a6',c2:'#eee4cf',c3:'#fffbee',opacity:32,blur:48,halo:8,core:0,grain:12,seed:300+j});veil.role='mold-veil';veil.name='Velo compartido'}
 for(const [j,[x,y,w]] of masses.entries()){const body=put('cotton',x,y,w,{size:72,focusCount:1,c1:'#dec9a3',c2:'#fffbee',c3:'#eee4cf',opacity:100,blur:22,filaments:60,detail:75,grain:23,porosity:10,irregularity:30,seed:500+j*47});body.role='mold-body';body.name='Micelio claro'}
 for(const [j,[x,y,w]] of [[.68,.41,.105],[.73,.50,.12],[.69,.59,.105],[.79,.40,.115],[.79,.51,.105]].entries()){const center=put('granular',x,y,w,{size:72,c1:'#c28a37',c2:'#e8ae2f',c3:'#efcc6d',opacity:88,blur:15,detail:72,grain:28,porosity:14,irregularity:26,seed:700+j*91});center.role='mold-center';center.name='Centro dorado'}
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status('M-259-SDG · estudio preliminar de la referencia de Aspergillus sp.');
}
$('moldPlate').onclick=generateMoldPlate;
function generateMilkPlate(){
 items=[];groups=[];cache.clear();sceneSeed=1502026;timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra={})=>{const i=newItem(preset,x,y,w);i.style={...i.style,...extra};items.push(i);return i};
 const agar=put('halo',.5,.5,.98,{shape:'disk',size:83,irregularity:0,halo:0,blur:12,core:0,grain:12,porosity:0,opacity:100,c1:'#80664d',c2:'#dec9a3',c3:'#eee4cf',seed:150});agar.role='petri-medium';agar.name='Medio translúcido';agar.petriExampleRim=true;
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:151});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 function mark(x,y,w,variant,opacity=80){const streak=opacity<70,i=put('smoothcol',x,y,w,{size:80,c1:'#fffbee',c2:'#f3ead1',c3:'#dec9a3',opacity,blur:streak?36:18,core:streak?0:35,detail:streak?4:16,grain:streak?8:12,porosity:0,irregularity:7+variant*2,seed:410+variant});i.role='milk-colony';i.name='Crecimiento cremoso';return i}
 // En la referencia, dos zonas de estrías densas se resuelven en puntos aislados.
 for(let row=0;row<6;row++)for(let j=0;j<36;j++){const t=j/35,x=.39+t*(.21+hash(row,1,sceneSeed)*.04)+(hash(j,row+60,sceneSeed)-.5)*.003,y=.245+row*.016+.006*Math.sin(t*5+row)+(hash(j,row+61,sceneSeed)-.5)*.004,w=.037+hash(j,row+62,sceneSeed)*.010;mark(x,y,w,(j+row)%5,48)}
 for(let row=0;row<5;row++)for(let j=0;j<65;j++){const t=j/64,x=.18+t*(.55+hash(row,2,sceneSeed)*.08)+(hash(j,row+70,sceneSeed)-.5)*.003,y=.46+row*.017+.014*Math.sin(t*2.5+row*.35)+(hash(j,row+71,sceneSeed)-.5)*.004,w=.032+hash(j,row+72,sceneSeed)*.010;mark(x,y,w,(j+row)%5,52)}
 for(let j=0;j<125;j++){const u=hash(j,5,sceneSeed),x=.21+hash(j,7,sceneSeed)*.57,y=.54+Math.pow(hash(j,9,sceneSeed),2)*.27,dist=Math.hypot(x-.5,y-.5);if(dist>.365)continue;mark(x,y,.009+u*u*.018,j%5,80)}
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status('B-150-LCR · estudio de P. fluorescens en agar TY.');
}
$('milkPlate').onclick=generateMilkPlate;
function generateSoilPlate(){
 items=[];groups=[];cache.clear();sceneSeed=3022026;timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra={})=>{const i=newItem(preset,x,y,w);i.style={...i.style,...extra};items.push(i);return i};
 const agar=put('halo',.5,.5,.98,{shape:'disk',size:83,irregularity:0,halo:0,blur:12,core:0,grain:12,porosity:0,opacity:90,c1:'#80664d',c2:'#dec9a3',c3:'#eee4cf',seed:302});agar.role='petri-medium';agar.name='Medio';agar.petriExampleRim=true;
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:303});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 for(const [j,[x,y,w]] of [[.36,.57,.28],[.51,.42,.25],[.55,.67,.25]].entries()){const v=put('halo',x,y,w,{size:75,c1:'#dec9a3',c2:'#eee4cf',c3:'#fffbee',opacity:20,blur:55,halo:10,core:0,grain:10,seed:320+j});v.role='soil-veil';v.name='Transición suave'}
 for(let j=0;j<60;j++){let x=.20+hash(j,13,sceneSeed)*.60,y=.19+hash(j,14,sceneSeed)*.63;if(j<30){x=.22+hash(j,15,sceneSeed)*.31;y=.43+hash(j,16,sceneSeed)*.34}const distance=Math.hypot(x-.5,y-.5);if(distance>.345){x=.5+(x-.5)*.345/distance;y=.5+(y-.5)*.345/distance}const w=.038+hash(j,17,sceneSeed)*.031,i=put('smoothcol',x,y,w,{size:78,c1:'#eee4cf',c2:'#dec9a3',c3:'#dec9a3',opacity:80+Math.round(hash(j,18,sceneSeed)*16),blur:16,core:40,detail:30,grain:14,porosity:0,irregularity:22,studyLobes:5+(j%3),studyDepth:22,studyUneven:55,seed:610+j%9});i.role='soil-bacillus';i.name='B. subtilis · referencia'}
 for(let j=0;j<50;j++){const a=hash(j,32,sceneSeed)*Math.PI*2,d=Math.sqrt(hash(j,33,sceneSeed))*.34,x=.5+Math.cos(a)*d,y=.5+Math.sin(a)*d,w=.022+hash(j,34,sceneSeed)*.035,i=put('smoothcol',x,y,w,{size:80,c1:'#fffbee',c2:'#f3ead1',c3:'#dec9a3',opacity:88,blur:16,core:42,detail:25,grain:12,porosity:0,irregularity:10,seed:720+j%8});i.role='soil-pseudomonas';i.name='P. fluorescens · referencia'}
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status('B-302-SDC · composición propuesta con dos referencias bacterianas.');
}
$('soilPlate').onclick=generateSoilPlate;
function generateOrangePlate(){
 items=[];groups=[];cache.clear();sceneSeed=432026;timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra={})=>{const i=newItem(preset,x,y,w);i.style={...i.style,...extra};items.push(i);return i};
 const agar=put('halo',.5,.5,.98,{shape:'disk',size:83,irregularity:0,halo:0,blur:12,core:0,grain:12,porosity:0,opacity:88,c1:'#c28a37',c2:'#dec9a3',c3:'#eee4cf',seed:43});agar.role='petri-medium';agar.name='Medio cálido';agar.petriExampleRim=true;
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:44});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 const specs=[['smoothcol',.36,.36,.18],['smoothcol',.53,.32,.17],['smoothcol',.39,.57,.18],['smoothcol',.58,.58,.17],['wrinkled',.66,.40,.17],['wrinkled',.54,.73,.16],['wrinkled',.73,.60,.16]];
 for(const [j,[shape,x,y,w]] of specs.entries()){const veil=put('halo',x,y,w*1.3,{size:75,c1:'#dec9a3',c2:'#eee4cf',c3:'#fffbee',opacity:25,blur:50,core:0,halo:10,grain:10,seed:500+j});veil.role='orange-veil';veil.name='Transición suave'}
 for(const [j,[shape,x,y,w]] of specs.entries()){const isYeast=shape==='wrinkled',i=put(shape,x,y,w,{size:78,c1:isYeast?'#dec9a3':'#eee4cf',c2:isYeast?'#eee4cf':'#f3ead1',c3:isYeast?'#f3ead1':'#dec9a3',opacity:96,blur:12,core:45,detail:isYeast?82:25,foldBreak:45,foldWidth:90,grain:20,porosity:0,irregularity:18,studyLobes:isYeast?0:6,studyDepth:18,studyUneven:55,seed:520+j});i.role=isYeast?'orange-debaryomyces':'orange-bacillus';i.name=isYeast?'D. hansenii · referencia':'B. subtilis · referencia'}
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status('BL-043-CDN · composición propuesta con referencias de bacteria y levadura.');
}
$('orangePlate').onclick=generateOrangePlate;
function generateCiderPlate(){
 items=[];groups=[];cache.clear();sceneSeed=2302026;timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra={})=>{const i=newItem(preset,x,y,w);i.style={...i.style,...extra};items.push(i);return i};
 const agar=put('halo',.5,.5,.98,{shape:'disk',size:83,irregularity:0,halo:0,blur:12,core:0,grain:12,porosity:0,opacity:90,c1:'#80664d',c2:'#80664d',c3:'#dec9a3',seed:230});agar.role='petri-medium';agar.name='Medio';agar.petriExampleRim=true;
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:231});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 function mark(x,y,w,v,opacity){const i=put('smoothcol',x,y,w,{size:80,c1:'#fffbee',c2:'#f3ead1',c3:'#dec9a3',opacity,blur:opacity<70?32:16,core:opacity<70?0:35,detail:12,grain:12,porosity:0,irregularity:8+v*2,seed:780+v});i.role='cider-colony';i.name='Crecimiento de levadura';return i}
 // Dos sectores inspirados en las cepas YH178 e YH179 de la figura de referencia.
 for(const [n,angle] of [-1.05,.55].entries())for(let row=0;row<(n?3:4);row++)for(let j=0;j<45;j++){const t=j/44,dist=.04+t*(n?.22:.27),a=angle+(row-1.5)*.075+.09*Math.sin(t*3+row*.6),x=.48+Math.cos(a)*dist+(hash(j,row+32,sceneSeed)-.5)*.004,y=.51+Math.sin(a)*dist+(hash(j,row+33,sceneSeed)-.5)*.004;mark(x,y,.024+(1-t)*.011+hash(j,row+34,sceneSeed)*.004,(j+row+n)%6,55)}
 for(let j=0;j<90;j++){const n=j%2,angle=(n?-1.05:.55)+(hash(j,3,sceneSeed)-.5)*.65,dist=.13+hash(j,4,sceneSeed)*.22,x=.48+Math.cos(angle)*dist,y=.51+Math.sin(angle)*dist;mark(x,y,.008+hash(j,5,sceneSeed)*.014,j%6,85)}
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status('L-230-SID · estudio de referencia de T. delbrueckii.');
}
$('ciderPlate').onclick=generateCiderPlate;
function generateFridgePlate(){
 items=[];groups=[];cache.clear();sceneSeed=1892026;timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra={})=>{const i=newItem(preset,x,y,w);i.style={...i.style,...extra};items.push(i);return i};
 const agar=put('halo',.5,.5,.98,{shape:'disk',size:83,irregularity:0,halo:0,blur:12,core:0,grain:12,porosity:0,opacity:88,c1:'#c28a37',c2:'#e8ae2f',c3:'#efcc6d',seed:189});agar.role='petri-medium';agar.name='Medio miel';agar.petriExampleRim=true;
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:190});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 const large=[[.36,.33,.26],[.64,.32,.25],[.52,.68,.27]];
 for(const [j,[x,y,w]] of large.entries()){const base=put('smoothcol',x,y,w,{size:80,c1:'#fffbee',c2:'#eee4cf',c3:'#dec9a3',opacity:76,blur:28,halo:10,core:0,grain:14,irregularity:20+j*4,seed:100+j});base.role='penicillium-margin';base.name='Base clara';const halo=put('cotton',x,y,w*1.03,{size:78,focusCount:1,c1:'#eee4cf',c2:'#fffbee',c3:'#eee4cf',opacity:100,blur:18,filaments:70,detail:85,grain:24,porosity:8,irregularity:22+j*4,seed:110+j});halo.role='penicillium-margin';halo.name='Margen micelial claro';const core=put('granular',x-.005*j,y+.004*j,w*(.62+j*.05),{size:75,c1:j===1?'#80664d':'#8a8e5c',c2:'#b6c6a6',c3:'#eee4cf',opacity:78,blur:22,detail:78,grain:36,porosity:16,irregularity:20+j*5,rotation:j*38,seed:220+j});core.role='penicillium-core';core.name='Centro aterciopelado';const fibers=put('hairy',x,y,w*.9,{size:75,c1:'#8a8e5c',c2:'#b6c6a6',c3:'#eee4cf',opacity:44,blur:12,filaments:85,detail:90,grain:20,porosity:15,irregularity:26+j*4,rotation:j*38,seed:230+j});fibers.role='penicillium-fibers';fibers.name='Textura radial'}
 const dark=put('cotton',.29,.54,.19,{size:78,focusCount:1,c1:'#202c2e',c2:'#27633f',c3:'#b6c6a6',opacity:90,blur:18,filaments:45,detail:72,grain:35,porosity:12,irregularity:17,seed:1891});dark.role='penicillium-dark';dark.name='Colonia oscura';
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status('M-189-BDH · estudio de referencia de Penicillium.');
}
$('fridgePlate').onclick=generateFridgePlate;
function generateJamPlate(){
 items=[];groups=[];cache.clear();sceneSeed=482026;timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra={})=>{const i=newItem(preset,x,y,w);i.style={...i.style,...extra};items.push(i);return i};
 const agar=put('halo',.5,.5,.98,{shape:'disk',size:83,irregularity:0,halo:0,blur:12,core:0,grain:12,porosity:0,opacity:88,c1:'#c28a37',c2:'#e8ae2f',c3:'#efcc6d',seed:48});agar.role='petri-medium';agar.name='Medio ámbar';agar.petriExampleRim=true;
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:49});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 const shared=put('halo',.50,.50,.42,{size:75,c1:'#dec9a3',c2:'#eee4cf',c3:'#fffbee',opacity:26,blur:65,halo:10,core:0,grain:12,seed:469});shared.role='jam-transition';shared.name='Velo compartido';
 for(const [j,[x,y,w]] of [[.37,.34,.25],[.56,.40,.22],[.41,.55,.20],[.63,.61,.28]].entries()){
  const under=put('smoothcol',x,y,w,{size:82,c1:'#fffbee',c2:'#eee4cf',c3:'#dec9a3',opacity:85,blur:24,core:0,halo:10,grain:16,irregularity:22,seed:470+j});under.role='jam-margin';under.name='Base clara';
  const halo=put('cotton',x,y,w*1.03,{size:80,focusCount:1,c1:'#eee4cf',c2:'#fffbee',c3:'#eee4cf',opacity:100,blur:16,filaments:65,detail:85,grain:24,porosity:8,irregularity:25,seed:480+j});halo.role='jam-margin';halo.name='Margen micelial';
  const core=put('granular',x-.006,y+.004,w*(.51+j*.045),{size:77,c1:'#80664d',c2:'#344c78',c3:'#8298b8',opacity:82,blur:22,detail:75,grain:40,porosity:14,irregularity:25+j*4,rotation:j*37,seed:490+j});core.role='jam-core';core.name='Centro gris azulado';
  const rays=put('hairy',x,y,w*.90,{size:75,c1:'#344c78',c2:'#8298b8',c3:'#eee4cf',opacity:52+j*3,blur:12,detail:85+j*4,filaments:80+j*3,fiberWeight:220+j*35,grain:22,porosity:12,irregularity:25+j*4,rotation:j*37,seed:500+j});rays.role='jam-rays';rays.name='Estrías radiales';
 }
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status('M-048-MAB · estudio de P. verrucosum a partir de un cultivo de huevo.');
}
$('jamPlate').onclick=generateJamPlate;
function generateKombuchaPlate(){
 items=[];groups=[];cache.clear();sceneSeed=1832026;timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra={})=>{const i=newItem(preset,x,y,w);i.style={...i.style,...extra};items.push(i);return i};
 const agar=put('halo',.5,.5,.98,{shape:'disk',size:83,irregularity:0,halo:0,blur:12,core:0,grain:12,porosity:0,opacity:90,c1:'#c28a37',c2:'#e8ae2f',c3:'#efcc6d',seed:183});agar.role='petri-medium';agar.name='Medio ámbar';agar.petriExampleRim=true;
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:184});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 // Textura conceptual basada en una matriz microscópica, no en una colonia aislada.
 const matrix=put('granular',.39,.51,.43,{size:76,c1:'#8a8e5c',c2:'#b6c6a6',c3:'#eee4cf',opacity:58,blur:30,halo:16,core:0,detail:72,grain:30,porosity:48,irregularity:35,seed:1831});matrix.role='kombucha-matrix';matrix.name='K. rhaeticus · matriz conceptual';
 const fibers=put('hairy',.39,.51,.42,{size:76,c1:'#8a8e5c',c2:'#b6c6a6',c3:'#eee4cf',opacity:40,blur:16,filaments:75,detail:80,grain:20,porosity:30,irregularity:30,seed:1832});fibers.role='kombucha-matrix';fibers.name='K. rhaeticus · textura conceptual';
 const anchors=[[.40,.30],[.58,.32],[.66,.47],[.49,.52],[.34,.54],[.57,.67],[.73,.62],[.30,.43]];
 for(let j=0;j<110;j++){const a=anchors[j%anchors.length],angle=hash(j,8,sceneSeed)*Math.PI*2,dist=Math.sqrt(hash(j,9,sceneSeed))*.105;let x=a[0]+Math.cos(angle)*dist,y=a[1]+Math.sin(angle)*dist;const u=hash(j,7,sceneSeed),w=.010+u*u*.033,fromCenter=Math.hypot(x-.5,y-.5),max=.385-w*.45;if(fromCenter>max){x=.5+(x-.5)*max/fromCenter;y=.5+(y-.5)*max/fromCenter}const i=put('smoothcol',x,y,w,{size:80,c1:j%4===0?'#ed74a0':'#f06779',c2:'#dfb5ab',c3:'#f3ead1',opacity:85,blur:14,core:40,detail:35,grain:14,porosity:0,irregularity:9,seed:1830+j%7});i.role='kombucha-colony';i.name='Colonia rosada'}
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status('BL-183-KOM · levadura y textura conceptual de matriz bacteriana.');
}
$('kombuchaPlate').onclick=generateKombuchaPlate;
function generateChichaPlate(){
 items=[];groups=[];cache.clear();sceneSeed=1632026;timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra={})=>{const i=newItem(preset,x,y,w);i.style={...i.style,...extra};items.push(i);return i};
 const agar=put('halo',.5,.5,.98,{shape:'disk',size:83,irregularity:0,halo:0,blur:12,core:0,grain:12,porosity:0,opacity:90,c1:'#80664d',c2:'#8a8e5c',c3:'#dec9a3',seed:163});agar.role='petri-medium';agar.name='Medio';agar.petriExampleRim=true;
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:164});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 function mark(x,y,w,v,opacity){const i=put('smoothcol',x,y,w,{size:80,c1:'#fffbee',c2:'#f3ead1',c3:'#dfb5ab',opacity,blur:opacity<70?42:15,core:opacity<70?0:40,detail:opacity<70?4:20,grain:12,porosity:0,irregularity:10+v*2,seed:1630+v});i.role='chicha-lactobacillus';i.name='Lactobacillus sp. · referencia';return i}
 for(let j=0;j<35;j++){const angle=hash(j,7,sceneSeed)*Math.PI*2,r=Math.sqrt(hash(j,8,sceneSeed))*.28;let x=.55+Math.cos(angle)*r,y=.55+Math.sin(angle)*r,dist=Math.hypot(x-.5,y-.5);if(dist>.36){x=.5+(x-.5)*.36/dist;y=.5+(y-.5)*.36/dist}mark(x,y,.018+hash(j,9,sceneSeed)*.028,j%6,85)}
 for(const [n,[sx,sy]] of [[.49,.30],[.68,.66]].entries())for(let row=0;row<3;row++)for(let j=0;j<24;j++){const t=j/23,x=sx+(t-.5)*(.10+hash(row,n+20,sceneSeed)*.04)+(hash(j,row+70,sceneSeed)-.5)*.004,y=sy+(t-.5)*.07+(row-1)*.012+.008*Math.sin(t*4+row+n),w=.025+hash(j,row+71,sceneSeed)*.008;mark(x,y,w,(j+row)%6,50)}
 // Recorrido complementario de levadura a partir de su propia referencia de cultivo.
 for(let row=0;row<3;row++)for(let j=0;j<38;j++){const t=j/37,x=.29+t*(.25+hash(row,4,sceneSeed)*.06)+(hash(j,row+80,sceneSeed)-.5)*.004,y=.45-t*.17+row*.014+.011*Math.sin(t*4+row*.7),i=put('smoothcol',x,y,.025+hash(j,row+81,sceneSeed)*.008,{size:80,c1:'#fffbee',c2:'#f3ead1',c3:'#dec9a3',opacity:50,blur:40,core:0,detail:4,grain:10,porosity:0,irregularity:14,seed:1700+(j+row)%6});i.role='chicha-saccharomyces';i.name='S. cerevisiae · referencia'}
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status('BL-163-CHI · composición propuesta con Lactobacillus sp. y S. cerevisiae.');
}
$('chichaPlate').onclick=generateChichaPlate;
function generateYogurtReference(){
 items=[];groups=[];cache.clear();sceneSeed=832026;timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra={})=>{const i=newItem(preset,x,y,w);i.style={...i.style,...extra};items.push(i);return i};
 const agar=put('halo',.5,.5,.98,{shape:'disk',size:83,irregularity:0,halo:0,blur:12,core:0,grain:12,porosity:0,opacity:90,c1:'#dec9a3',c2:'#dec9a3',c3:'#eee4cf',seed:83});agar.role='petri-medium';agar.name='Medio crema';agar.petriExampleRim=true;
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:84});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 const toCanvas=v=>.084+.832*v;
 function colony(px,py,w,j,pop){const x=toCanvas(px),y=toCanvas(py),r=Math.hypot(x-.5,y-.5);if(r+w*.42>.402)return;const tiny=w<.009,i=put('smoothcol',x,y,w,{size:80,c1:tiny?'#80664d':'#fffbee',c2:tiny?'#c28a37':'#eee4cf',c3:tiny?'#dec9a3':'#c28a37',opacity:tiny?82:94,blur:tiny?16:14,core:tiny?35:42,detail:tiny?6:20,grain:tiny?9:12,porosity:0,irregularity:5+(j%4)*2,seed:830+j%8});i.role=pop;i.name=pop==='yogurt-lactobacillus'?'Colonia · referencia L. bulgaricus':'Colonia · S. thermophilus, interpretación';}
 // Pocas colonias reconocibles en la mitad derecha; son pequeñas frente al plato.
 const anchors=[[.63,.22],[.66,.31],[.70,.39],[.86,.48],[.61,.60],[.57,.72],[.60,.81],[.64,.86],[.27,.34]];
 for(const [n,[x,y]] of anchors.entries()){const count=n===8?2:2+(n%3);for(let j=0;j<count;j++){const a=hash(j,n+20,sceneSeed)*Math.PI*2,d=(j?0.008+hash(j,n+30,sceneSeed)*.015:0),w=.010+hash(j,n+40,sceneSeed)*.009;colony(x+Math.cos(a)*d,y+Math.sin(a)*d,w,n*5+j,(n+j)%3?'yogurt-lactobacillus':'yogurt-streptococcus')}}
 // El área inferior izquierda se desgrana en varias estrías de puntos mucho más finos.
 for(let band=0;band<11;band++)for(let j=0;j<95;j++){const t=hash(j,band+50,sceneSeed),px=.09+.46*t+(hash(j,band+60,sceneSeed)-.5)*.012,py=.62+.27*t+(band-5)*.012+.004*Math.sin(t*6+band)+(hash(j,band+70,sceneSeed)-.5)*.004,w=.0025+Math.pow(hash(j,band+80,sceneSeed),2)*.0045;colony(px,py,w,band*100+j,(j+band)%2?'yogurt-lactobacillus':'yogurt-streptococcus')}
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status('B-083-YNA · traducción crema basada en la disposición de la referencia.');
}
$('yogurtReference').onclick=generateYogurtReference;
function generateBotrytisPlate(){
 items=[];groups=[];cache.clear();sceneSeed=259032;timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra={})=>{const i=newItem(preset,x,y,w);i.style={...i.style,...extra};items.push(i);return i};
 const agar=put('halo',.5,.5,.98,{shape:'disk',size:83,irregularity:0,halo:0,blur:12,core:0,grain:12,porosity:0,opacity:88,c1:'#c28a37',c2:'#dec9a3',c3:'#8a8e5c',seed:259});agar.role='petri-medium';agar.name='Medio oliva';agar.petriExampleRim=true;
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:260});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 for(const [j,[x,y,w]] of [[.50,.50,.68],[.44,.48,.49],[.56,.55,.45]].entries()){const i=put('cotton',x,y,w,{size:76,focusCount:1,c1:'#eee4cf',c2:'#fffbee',c3:'#dec9a3',opacity:78,blur:35,halo:14,filaments:48,detail:72,grain:20,porosity:12,irregularity:28,seed:2590+j*31});i.role='botrytis-body';i.name='Micelio compartido'}
 for(let j=0;j<39;j++){if(j===3||j===7||j===24)continue;const a=j/39*Math.PI*2,r=.175+(hash(j,1,sceneSeed)-.5)*.025,x=.5+Math.cos(a)*r,y=.5+Math.sin(a)*r,w=.014+hash(j,2,sceneSeed)*.018,i=put('granular',x,y,w,{size:76,c1:'#202c2e',c2:'#8a8e5c',c3:'#b6c6a6',opacity:74,blur:20,detail:65,grain:25,porosity:14,irregularity:26,seed:300+j%7});i.role='botrytis-focus';i.name='Foco oliva'}
 const center=put('granular',.5,.5,.035,{size:76,c1:'#202c2e',c2:'#8a8e5c',c3:'#b6c6a6',opacity:80,blur:20,detail:65,grain:25,porosity:14,irregularity:26,seed:390});center.role='botrytis-focus';center.name='Foco central';
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status('M-259-SDG · estudio de referencia de B. cinerea.');
}
function generateSeedMixPlate(){
 items=[];groups=[];cache.clear();sceneSeed=259326;timelineProgress=1;format='square';manualViewWidth=null;$('format').value='square';paper={background:'#fffbee',transparent:true};
 const put=(preset,x,y,w,extra={})=>{const i=newItem(preset,x,y,w);i.style={...i.style,...extra};items.push(i);return i};
 const agar=put('halo',.5,.5,.98,{shape:'disk',size:83,irregularity:0,halo:0,blur:12,core:0,grain:12,porosity:0,opacity:88,c1:'#80664d',c2:'#c28a37',c3:'#dec9a3',seed:259});agar.role='petri-medium';agar.name='Medio';agar.petriExampleRim=true;
 const rim=put('ring',.5,.5,.98,{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642',seed:260});rim.role='petri-rim';rim.name='Borde de placa';rim.petriExampleRim=true;
 function group(x,y,ids){groups.push({id:++groupCounter,type:'manual',angle:0,spacing:0,count:ids.length,scatter:0,cx:x,cy:y,memberIds:ids})}
 const veil=put('halo',.50,.49,.59,{size:75,c1:'#dec9a3',c2:'#eee4cf',c3:'#fffbee',opacity:22,blur:65,halo:12,core:0,grain:10,seed:264});veil.role='seed-transition';veil.name='Velo de transición';
 for(const [j,[x,y,w]] of [[.33,.34,.22],[.50,.29,.18],[.38,.52,.24],[.55,.49,.20]].entries()){
  const ids=[],under=put('smoothcol',x,y,w,{size:78,c1:'#fffbee',c2:'#eee4cf',c3:'#dec9a3',opacity:70,blur:30,halo:12,core:0,grain:15,irregularity:27,seed:260+j});under.role='seed-botrytis';under.name='Botrytis · base clara';ids.push(under.id);
  const body=put('cotton',x,y,w*1.05,{size:78,focusCount:1,c1:'#eee4cf',c2:'#fffbee',c3:'#dec9a3',opacity:100,blur:20,halo:10,filaments:70,detail:85,grain:24,porosity:8,irregularity:30,seed:270+j});body.role='seed-botrytis';body.name='Botrytis · cuerpo';ids.push(body.id);
  const fibers=put('hairy',x,y,w*1.03,{size:78,c1:'#8a8e5c',c2:'#eee4cf',c3:'#fffbee',opacity:55,blur:10,filaments:85,fiberWeight:320,detail:90,grain:20,porosity:14,irregularity:32,seed:280+j});fibers.role='seed-botrytis';fibers.name='Botrytis · fibras';ids.push(fibers.id);
  for(let k=0;k<10+j*2;k++){const a=hash(k,j+50,sceneSeed)*Math.PI*2,r=w*(.10+hash(k,j+51,sceneSeed)*.17),spot=put('granular',x+Math.cos(a)*r,y+Math.sin(a)*r,w*(.035+hash(k,j+52,sceneSeed)*.055),{size:76,c1:'#202c2e',c2:'#8a8e5c',c3:'#b6c6a6',opacity:45,blur:28,detail:60,grain:24,porosity:12,irregularity:28,seed:300+k%7});spot.role='seed-botrytis';spot.name='Botrytis · foco';ids.push(spot.id)}group(x,y,ids)
 }
 const fx=.64,fy=.38,fus=put('cotton',fx,fy,.23,{size:78,focusCount:1,c1:'#dfb5ab',c2:'#eee4cf',c3:'#fffbee',opacity:100,blur:25,halo:10,filaments:50,detail:68,grain:19,porosity:8,irregularity:14,seed:401});fus.role='seed-fusarium';fus.name='Fusarium · centro rosa y periferia clara';
 const fusCore=put('smoothcol',fx,fy,.14,{size:75,c1:'#dfb5ab',c2:'#dfb5ab',c3:'#eee4cf',opacity:82,blur:30,halo:8,core:0,grain:16,irregularity:12,seed:402});fusCore.role='seed-fusarium';fusCore.name='Fusarium · centro rosado';const fusFibers=put('hairy',fx,fy,.22,{size:76,c1:'#dfb5ab',c2:'#eee4cf',c3:'#fffbee',opacity:48,blur:12,filaments:80,fiberWeight:260,detail:85,grain:20,porosity:15,irregularity:22,seed:403});fusFibers.role='seed-fusarium';fusFibers.name='Fusarium · fibras claras';group(fx,fy,[fus.id,fusCore.id,fusFibers.id]);
 const rx=.59,ry=.62,rids=[],rhizBase=put('granular',rx,ry,.22,{size:76,c1:'#80664d',c2:'#8298b8',c3:'#eee4cf',opacity:62,blur:32,halo:12,core:0,detail:70,grain:35,porosity:25,irregularity:30,seed:429});rhizBase.role='seed-rhizopus';rhizBase.name='Rhizopus · base gris';rids.push(rhizBase.id);const rhiz=put('cotton',rx,ry,.24,{size:78,focusCount:1,c1:'#202c2e',c2:'#8298b8',c3:'#eee4cf',opacity:100,blur:20,halo:12,filaments:80,detail:85,grain:28,porosity:10,irregularity:30,seed:430});rhiz.role='seed-rhizopus';rhiz.name='Rhizopus · cobertura gris';rids.push(rhiz.id);
 const rhizFibers=put('hairy',rx,ry,.24,{size:78,c1:'#80664d',c2:'#8298b8',c3:'#eee4cf',opacity:45,blur:12,filaments:80,fiberWeight:270,detail:85,grain:22,porosity:20,irregularity:32,seed:431});rhizFibers.role='seed-rhizopus';rhizFibers.name='Rhizopus · fibras';rids.push(rhizFibers.id);
 for(let k=0;k<18;k++){const a=hash(k,41,sceneSeed)*Math.PI*2,r=Math.sqrt(hash(k,42,sceneSeed))*.065,spot=put('halo',rx+Math.cos(a)*r,ry+Math.sin(a)*r,.004+hash(k,43,sceneSeed)*.006,{size:80,c1:'#202c2e',c2:'#202c2e',c3:'#202c2e',opacity:32,blur:35,halo:0,grain:15,seed:440+k%5});spot.role='seed-rhizopus';spot.name='Rhizopus · foco';rids.push(spot.id)}group(rx,ry,rids);
 compositionLogic='petri';$('compositionLogic').value='petri';structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}syncBand();pieceBaseline=null;selected=null;setMode('piece');select(null);syncTimeline();fit();status('M-259-SDG · propuesta con referencias de tres mohos.');
}
$('botrytisPlate').onclick=generateSeedMixPlate;
function recreateReferencePlate(){
 items=[];groups=[];cache.clear();sceneSeed=38271;format='square';manualViewWidth=null;
 $('format').value=format;compositionLogic='petri';$('compositionLogic').value='petri';
 paper={background:'#fffbee',transparent:false};

 // Medidas sobre la referencia anotada (696 × 690). El diámetro es el visible.
 function layer(x,y,diameter,preset,style){
  const size=style.size??80;
  const item=newItem(preset,x/696,y/690,diameter/696*100/size);
  Object.assign(item.style,{size,halo:0,blur:8,grain:22,porosity:0,opacity:100,seed:38271+items.length*173,...style});
  items.push(item);
  return item;
 }
 const agar=layer(364,352,659,'halo',{size:85,c1:'#f3ead1',c2:'#f3ead1',c3:'#eee4cf',irregularity:0,core:0,blur:3,grain:8});
 agar.role='reference-agar';
 const rim=layer(348,345,657,'ring',{size:85,ringWidth:4,blur:6,halo:0,grain:18,opacity:75,c1:'#27633f',c2:'#6a983a',c3:'#dce642'});rim.role='petri-rim';rim.name='Borde de placa';
 const dust={c1:'#462817',c2:'#80664d',c3:'#dec9a3',detail:100,blur:30,edgeSoft:75,grain:70,porosity:90,core:0};
 const upper=layer(414,235,333,'granular',{...dust,rotation:-25,irregularity:48,opacity:91});
 const right=layer(436,343,292,'granular',{...dust,irregularity:45,opacity:94});
 const lower=layer(393,434,247,'granular',{...dust,rotation:35,irregularity:40,opacity:97});
 for(const [cloud,contacts] of [[upper,[[449,156,-1.05,15],[482,199,-.6,18]]],[right,[[482,199,-.6,18],[532,381,.15,23]]],[lower,[[407,462,1.45,19],[532,381,.15,20]]]]){
  cloud.softNotches=contacts.map(([x,y,angle,radius])=>[(x/696-cloud.x)/cloud.w,(y/690-cloud.y)/cloud.w,angle,radius/696/cloud.w]);
 }
 layer(356,314,142,'patchy',{c1:'#28180f',c2:'#28180f',c3:'#462817',irregularity:69,detail:90,blur:12,core:85,grain:45,porosity:24});
 layer(358,310,110,'granular',{c1:'#28180f',c2:'#28180f',c3:'#462817',irregularity:82,detail:90,blur:12,core:70,grain:52,porosity:19});

 const warm={
  gold:['#ff9c20','#e8ae2f','#efcc6d'],
  ochre:['#80664d','#c28a37','#efcc6d'],
  pale:['#c28a37','#dec9a3','#eee4cf'],
  rust:['#bd351d','#e66620','#efcc6d']
 };
 function colony(x,y,d,tone,shape='smoothcol',extra={}){
  const [c1,c2,c3]=warm[tone];
  return layer(x,y,d,shape,{c1,c2,c3,detail:55,blur:9,edgeSoft:16,core:50,...extra});
 }
 const main=[
  [255,115,46,'ochre'],[303,127,34,'gold'],[340,140,39,'ochre'],[382,140,41,'ochre','patchy'],
  [449,158,33,'ochre'],[485,198,41,'ochre','granular'],[573,296,69,'ochre'],[541,431,48,'ochre'],
  [409,533,59,'ochre'],[408,460,44,'ochre','granular'],[296,488,39,'ochre'],[295,445,30,'ochre'],
  [283,199,39,'ochre','granular'],[325,192,32,'ochre','patchy'],[233,212,26,'gold'],[218,237,28,'gold'],
  [175,245,51,'gold'],[147,242,28,'pale'],[57,292,42,'ochre'],[85,368,38,'pale'],
  [99,307,26,'rust','patchy'],[73,326,18,'rust'],[200,491,48,'rust','patchy'],[230,485,18,'ochre'],
  [234,502,18,'pale'],[342,410,20,'rust'],[411,349,15,'rust']
 ];
 main.forEach(([x,y,d,tone,kind])=>colony(x,y,d,tone,kind,{irregularity:kind==='patchy'?59:18,studyLobes:kind==='patchy'?3:0,studyDepth:24}));
 colony(531,382,48,'pale','rimmed',{c1:'#462817',c2:'#80664d',c3:'#eee4cf',detail:93,core:62});

 const bands=[
  [ [150,308,24],[163,297,24],[187,286,20],[199,274,18],[211,281,17],[222,253,23],[209,313,13],[213,331,14],[191,322,18],[175,332,17],[231,315,15],[240,337,12] ],
  [ [105,340,27],[115,358,32],[135,351,37],[146,372,25],[158,380,20],[166,355,16],[181,361,18],[194,348,14],[209,350,18],[224,358,13],[215,373,14],[231,381,12],[211,389,16],[222,403,17],[244,389,12],[241,412,13] ],
  [ [223,425,23],[215,443,29],[239,443,25],[253,446,27],[230,454,16],[252,425,14],[267,418,13],[282,426,17],[299,414,24],[320,443,24],[321,423,18],[301,467,28],[284,472,19],[263,459,19],[276,452,15] ],
  [ [253,365,11],[263,354,9],[271,372,14],[285,361,11],[293,375,12],[306,360,9],[321,376,12],[264,391,15],[277,386,13],[286,404,17],[256,403,11],[303,398,16],[314,388,12],[329,396,14],[337,380,13],[346,393,11],[365,387,12] ],
  [ [280,224,11],[286,235,14],[298,252,17],[310,248,13],[326,251,14],[336,263,10],[350,271,9],[368,233,17],[386,232,19],[398,248,14],[422,269,27],[451,258,24],[465,247,29],[471,285,21],[458,300,21],[468,304,19],[451,322,24],[448,340,20],[411,392,19],[368,452,25],[382,445,20] ]
 ];
 bands.forEach((band,i)=>band.forEach(([x,y,d],j)=>colony(x,y,d,i===4||j%4===1?'ochre':'gold',i>=3?'granular':'smoothcol',{opacity:i===3?86:96,blur:i===4?7:9})));
 const flecks=[
  [114,285,6],[119,289,4],[123,298,4],[253,345,5],[266,339,5],[278,351,7],
  [288,327,5],[297,340,6],[303,352,5],[245,383,6],[259,379,5],[273,410,6],
  [297,387,5],[315,372,6],[327,362,6],[319,292,6],[352,261,6],[371,272,5],
  [224,487,6],[219,501,6]
 ];
 flecks.forEach(([x,y,d],i)=>colony(x,y,d,i<3?'rust':'gold','granular',{blur:3,opacity:83}));
 const crowded=[
  [137,427,40],[151,410,28],[167,421,36],[182,407,31],[170,392,27],[190,387,24],[199,399,25]
 ].map(([x,y,d],i)=>colony(x,y,d,i===0||i===2?'ochre':'gold','smoothcol',{blur:5,edgeBlur:7,irregularity:23,studyLobes:4,studyDepth:14,rotation:i*37}));
 for(const item of crowded){
  item.softContacts=crowded.filter(other=>other!==item).flatMap(other=>{
   const dx=other.x-item.x,dy=other.y-item.y,distance=Math.hypot(dx,dy);
   if(distance>(item.w+other.w)*.40)return [];
   return [[dx/distance,dy/distance,distance/(2*item.w)]];
  });
 }

 structureScale=100;structureAir=100;bandAngle=0;bandPosition=0;
 for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}
 syncBand();pieceBaseline=null;selected=null;timelinePlaying=false;timelineProgress=1;
 state={...base,...paper};select(null);syncTimeline();fit();
 status('Placa de referencia recreada · elementos editables.');
}
function generate(){
 if(Object.values(colorWeights).every(v=>v===0)){status('Elegí al menos un porcentaje de color para generar.');return}
 if($('compositionLogic').value==='petri'){generatePetri();return}
 timelineProgress=1;sceneSeed=semillaFija??Math.floor(Math.random()*1000000000);
 compositionLogic=$('compositionLogic').value||'field';
 ({items,groups,idCounter,groupCounter,bandAngle,bandPosition,selected}=composicionColonias.generar({
  structure:compositionLogic,aspectRatio:ratio(),density,seed:sceneSeed,weights:colorWeights,
  nextItemId:idCounter,nextGroupId:groupCounter,
  ...(semillaFija===null?{}:{random:(n=>()=>hash(++n,91,semillaFija))(0)}),
 }));
 structureScale=100;structureAir=100;for(const id of ['structureScale','structureAir']){$(id).value=100;$(id+'Value').value='100%'}
 syncBand();pieceBaseline=null;select(selected);status('Composición lista · elementos editables.');
}
function sprite(item,res){const key=JSON.stringify([item.style,res,item.softNotches,item.softContacts]);if(cache.has(key))return cache.get(key);const old=state;state={...item.style,transparent:true,opacity:100,blend:'source-over'};const c=document.createElement('canvas');const pad=Math.ceil(res*texturePaddingFraction(item));c.texturePadding=pad;try{singleRender(c,res,pad)}finally{state=old}
 if(item.softNotches?.length||item.softContacts?.length){const ctx=c.getContext('2d'),image=ctx.getImageData(0,0,c.width,c.height),data=image.data;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){const i=(y*c.width+x)*4;if(!data[i+3])continue;const px=(x-pad)/res-.5,py=(y-pad)/res-.5;let alpha=1;for(const [nx,ny,angle,r] of item.softNotches||[]){const ux=Math.cos(angle),uy=Math.sin(angle),dx=px-nx,dy=py-ny,along=dx*ux+dy*uy,side=Math.abs(-dx*uy+dy*ux),distance=Math.hypot(Math.max(-along,0),side)-r;const grain=(hash(x,y,item.style.seed+931)-.5)*.045;alpha*=smooth((distance+grain+.035)/.085)}for(const [nx,ny,offset] of item.softContacts||[]){const distance=offset-(px*nx+py*ny);alpha*=smooth((distance+.012)/.028)}data[i+3]*=alpha}ctx.putImageData(image,0,0)}if(cache.size>350)cache.clear();cache.set(key,c);return c;}
function bounds(i,w,h){const width=i.type==='text'?textWidth(i)*w/760:i.w*w,height=i.type==='text'?(i.fontSize*1.25+8)*w/760:i.w*w;return{x:i.x*w-width/2,y:i.y*h-height/2,w:width,h:height}}
function paintScene(target,width,guide=false,progress=1){const h=Math.round(width*ratio()),c=target.getContext('2d');target.width=width;target.height=h;if(!paper.transparent){c.fillStyle=paper.background;c.fillRect(0,0,width,h)}const step=.82/Math.max(1,items.length);for(const [index,item]of items.entries()){const phase=clamp((progress-index*step)/.18,0,1);if(phase<=0)continue;const growth=.04+.96*(phase*phase*(3-2*phase));let b=bounds(item,width,h);c.save();c.globalAlpha*=phase;c.translate(item.x*width,item.y*h);c.scale(growth,growth);c.translate(-item.x*width,-item.y*h);if(item.type==='shape'){c.globalAlpha*=item.style.opacity/100;c.globalCompositeOperation=item.style.blend;const res=Math.max(64,Math.ceil(b.w));const image=sprite(item,res),pad=(image.texturePadding||0)*b.w/res;if(Array.isArray(item.cutouts)&&item.cutouts.length){c.beginPath();c.rect(b.x-pad,b.y-pad,b.w+pad*2,b.h+pad*2);for(const hole of item.cutouts){const x=item.x*width+hole[0]*b.w,y=item.y*h+hole[1]*b.w,r=hole[2]*b.w;c.moveTo(x+r,y);c.arc(x,y,r,0,Math.PI*2)}c.clip('evenodd')}if(Array.isArray(item.edgeNotches)){c.beginPath();c.rect(b.x-pad,b.y-pad,b.w+2*pad,b.h+2*pad);for(const [nx,ny,angle,rad] of item.edgeNotches){const x=item.x*width+nx*b.w,y=item.y*h+ny*b.w,ux=Math.cos(angle),uy=Math.sin(angle),tx=-uy,ty=ux,r=rad*b.w,L=b.w*2;c.moveTo(x+tx*r+ux*L,y+ty*r+uy*L);c.lineTo(x+tx*r,y+ty*r);c.quadraticCurveTo(x-ux*r,y-uy*r,x-tx*r,y-ty*r);c.lineTo(x-tx*r+ux*L,y-ty*r+uy*L);c.closePath()}c.clip('evenodd')}if(Array.isArray(item.contactPlanes)){for(const [nx,ny,offset] of item.contactPlanes){const cx=item.x*width+nx*offset*b.w,cy=item.y*h+ny*offset*b.w,tx=-ny,ty=nx,L=b.w*4;c.beginPath();c.moveTo(cx+tx*L,cy+ty*L);c.lineTo(cx-tx*L,cy-ty*L);c.lineTo(cx-tx*L-nx*L,cy-ty*L-ny*L);c.lineTo(cx+tx*L-nx*L,cy+ty*L-ny*L);c.closePath();c.clip()}}c.drawImage(image,b.x-pad,b.y-pad,b.w+pad*2,b.h+pad*2)}else{if(item.container){c.fillStyle=item.containerColor??'#202c2e';c.globalAlpha=(item.containerOpacity??88)/100*phase;c.filter='blur('+((item.containerBlur??0)*width/760)+'px)';c.beginPath();c.roundRect(b.x,b.y,b.w,b.h,b.h/2*(item.containerRadius??100)/100);c.fill();c.filter='none'}c.globalAlpha=(item.opacity??100)/100*phase;c.filter='blur('+((item.blur??0)*width/760)+'px)';const px=item.fontSize*width/760;c.font=`normal ${px}px ${fontStack(item)}`;c.fillStyle=item.container?(item.textColor??'#fffbee'):'#202c2e';c.textAlign='center';c.textBaseline='middle';if(!guide||item.id!==inlineEditingId)c.fillText(item.text,item.x*width,item.y*h)}c.restore()}
 if(guide&&active()){const targets=boxSelectionIds.length?items.filter(i=>boxSelectionIds.includes(i.id)):[active()];c.save();c.strokeStyle='#668947';c.lineWidth=1;c.setLineDash([4,5]);for(const item of targets){const b=bounds(item,width,h);c.strokeRect(b.x,b.y,b.w,b.h)}c.restore()}}
schedule=function(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;if(mode==='piece'){paper.background=state.background;paper.transparent=state.transparent;paintScene(canvas,640,true,timelineProgress);$('name').textContent=ventana==='palabra'?`Palabra / ${items.length} colonias`:`Pieza / ${items.length} elementos`;$('timeline').hidden=false}else{singleRender(canvas,760);$('timeline').hidden=true} $('art').classList.toggle('checker',state.transparent);$('art').style.backgroundColor=state.background;if(typeof updateDirectUI==='function')updateDirectUI();})};
choose=function(name){if(mode==='single'){singleChoose(name);return}current=name;const item=newItem(name);containItem(item);items.push(item);select(item.id)};
$('singleMode').onclick=()=>setMode('single');$('pieceMode').onclick=()=>setMode('piece');$('format').onchange=()=>{format=$('format').value;manualViewWidth=null;if(format==='custom')customRatio=Math.max(customRatio,minimumContentRatio());fit();schedule()};$('density').oninput=()=>{density=+$('density').value;$('densityValue').value=density};$('newPiece').onclick=generate;$('clearCanvas').onclick=()=>{if(!items.length)return;items=[];groups=[];selected=null;pieceBaseline=null;cache.clear();timelinePlaying=false;timelineProgress=1;syncTimeline();select(null);status('Lienzo vacío. Podés deshacerlo con Ctrl+Z.')};$('referencePlate').onclick=recreateReferencePlate;
for(const [key,id]of [['green','mixGreen'],['yellow','mixYellow'],['rose','mixRose']])$(id).oninput=()=>{setColorMix(key,clamp(Math.round(Number($(id).value)||0),0,100));syncColorMixInputs()};
 $('layers').onchange=()=>{const chosen=[...$('layers').selectedOptions].map(o=>+o.value);boxSelectionIds=chosen;if(chosen.length>1){select(chosen.includes(selected)?selected:chosen[0],true);for(const o of $('layers').options)o.selected=chosen.includes(+o.value)}else select(chosen[0]??null)};$('makeGroup').onclick=makeManualGroup;
$('itemWidth').oninput=()=>{if(active()?.type==='shape'){active().w=+$('itemWidth').value/100;/* El recorte se conserva al cambiar el tamaño. */$('itemWidth').value=active().w*100}$('widthValue').value=Math.round(+$('itemWidth').value)+'%';schedule()};

const ctKeys=['Scale','Dot','Spacing','Variation','Blur','Grain','Opacity'];
function syncColonyControls(o){$('colonyWord').value=o.word;$('ctColor').value=o.color;$('ctModule').value=o.module||'halo';$('ctColorMode').value=o.colorMode||'gradient';for(const k of ctKeys){$('ct'+k).value=o[k];$('ct'+k+'Value').value=o[k]+(k==='Blur'?' px':'%')}}
function colonySettings(){const o={word:$('colonyWord').value.trim().toUpperCase().slice(0,24),color:$('ctColor').value,module:$('ctModule').value,colorMode:$('ctColorMode').value};for(const k of ctKeys)o[k]=Number($('ct'+k).value);return o}
const colonyAlphabet={
 A:['00100','01110','11011','11111','10001'], B:['11110','11011','11110','11011','11110'], C:['01110','11011','10000','11011','01110'], D:['11110','11011','11011','11011','11110'], E:['11111','11000','11111','11000','11111'],
 F:['11111','11000','11110','11000','11000'], G:['01110','11011','10000','11011','01111'], H:['11011','11011','11111','11011','11011'], I:['11111','00100','00100','00100','11111'], J:['00111','00011','00011','11011','01110'],
 K:['11011','11110','11100','11110','11011'], L:['11000','11000','11000','11000','11111'], M:['10001','11011','10101','10001','10001'], N:['10001','11001','10101','10011','10001'], Ñ:['01010','11011','11111','11111','11011'], O:['01110','11011','11011','11011','01110'],
 P:['11111','10001','11111','10000','10000'], Q:['01110','11011','11011','01110','00011'], R:['11111','10001','11111','10010','10001'], S:['01111','11000','01110','00011','11110'], T:['11111','00100','00100','00100','00100'],
 U:['11011','11011','11011','11011','01110'], V:['10001','10001','11011','01110','00100'], W:['10001','10001','10101','11011','01010'], X:['11011','01110','00100','01110','11011'], Y:['11011','01110','00100','00100','00100'], Z:['11111','00011','00100','11000','11111'], ' ':['00000','00000','00000','00000','00000']
};
function colonyLetters(word){return [...word].map(ch=>{const key=ch==='Ñ'?ch:ch.normalize('NFD').replace(/[\u0300-\u036f]/g,'');const pattern=colonyAlphabet[key];if(!pattern)throw Error('Por ahora solo letras y espacios.');const dots=[];pattern.forEach((row,y)=>[...row].forEach((cell,x)=>{if(cell==='1')dots.push([x,y])}));return dots})}
function buildColonyText(replace=false){const cfg=colonySettings();if(!cfg.word){status('Escribí una palabra.');return}let g=replace?groupFor(active()):null;if(!g?.colonyText)g=null;let letters;try{letters=colonyLetters(cfg.word)}catch(e){status(e.message);return}const count=letters.reduce((n,a)=>n+a.length,0);if(!count){status('Usá letras o números.');return}if(items.length-(g?.memberIds.length??0)+count>1200){status('La composición admite hasta 1200 elementos.');return}const previa=g?null:[...groups].reverse().find(v=>v.colonyText&&groupMembers(v).length),alto=v=>v.Scale/100*.8/Math.max(5,v.word.length*6-1)*v.Spacing/100*5/ratio(),cx=g?.cx??.5,cy=g?.cy??(previa?Math.min(.9,previa.cy+(alto(previa.colonyText)+alto(cfg))*.65):.5);if(g){const remove=new Set(g.memberIds);items=items.filter(i=>!remove.has(i.id));g.memberIds=[]}else{g={id:++groupCounter,type:'manual',cx,cy,angle:0,spacing:0,count:0,scatter:0,memberIds:[]};groups.push(g)}g.colonyText=cfg;const step=cfg.Scale/100*.8/Math.max(5,cfg.word.length*6-1),space=cfg.Spacing/100,seed=g.id*319;let n=0;for(const [letter,dots] of letters.entries())for(const [x,y] of dots){const jitter=cfg.Variation/100,dx=(hash(n,12,seed)-.5)*jitter,dy=(hash(n,13,seed)-.5)*jitter;const px=(letter*6+x-(cfg.word.length*6-2)/2)*step*space,py=(y-2)*step*space;const kinds=['halo','smoothcol','zoned','granular','ring'];const kind=cfg.module==='mixed'?kinds[Math.floor(hash(n,89,seed)*kinds.length)]:cfg.module;const item=newItem(kind,cx+px+dx*step,cy+(py+dy*step)/ratio(),step*cfg.Dot/100);let family=cfg.color;if(family==='mix'){const v=hash(n,71,seed)*100;family=v<colorWeights.green?'green':v<colorWeights.green+colorWeights.yellow?'yellow':'rose'}const palettes={rose:['#ff4c52','#f06779','#ed74a0','#f58bc3'],green:['#27633f','#6a983a','#dce642','#8a8e5c'],yellow:['#ffc21c','#ff9c20','#e8ae2f','#efcc6d']};const colors=colorFamilies[family]||colorFamilies.rose,tones=palettes[family]||palettes.rose,k=Math.floor(hash(n,53,seed)*tones.length),stops=cfg.colorMode==='solid'?[tones[k],tones[k],tones[k]]:cfg.colorMode==='varied'?[tones[k],tones[(k+1)%tones.length],tones[(k+2)%tones.length]]:colors;Object.assign(item.style,{size:100,c1:stops[0],c2:stops[1],c3:stops[2],blur:cfg.Blur,grain:cfg.Grain,opacity:cfg.Opacity,seed:seed+n});item.name='Colonia tipográfica';items.push(item);g.memberIds.push(item.id);n++}g.count=n;pieceBaseline=null;select(g.memberIds[0]);status('Palabra creada con '+n+' colonias editables.')}
// Cambiar el panel edita la palabra elegida, la última de la pieza o crea la primera.
function palabraEnVivo(){if(groupFor(active())?.colonyText){buildColonyText(true);return}const cfg=colonySettings();if(!cfg.word)return;const g=[...groups].reverse().find(g=>g.colonyText&&groupMembers(g).length);if(!g){buildColonyText(false);return}select(g.memberIds[0]);syncColonyControls(cfg);buildColonyText(true)}
$('createColonyText').onclick=()=>buildColonyText(false);
for(const id of ['colonyWord','ctColor','ctModule','ctColorMode',...ctKeys.map(k=>'ct'+k)])$(id).addEventListener('input',()=>{for(const k of ctKeys)$('ct'+k+'Value').value=$('ct'+k).value+(k==='Blur'?' px':'%');palabraEnVivo()});

$('textContent').oninput=()=>{if(active()?.type==='text'){active().text=$('textContent').value;list();schedule()}};
 for(const id of ['containerColor','textColor'])for(const [name,hex] of palette){const o=document.createElement('option');o.value=hex;o.textContent=name;$(id).append(o)}
 $('fontFamily').onchange=async()=>{if(active()?.type==='text'){active().fontFamily=$('fontFamily').value;if(active().fontFamily==='Sentient'){status('Cargando Sentient…');try{await document.fonts.load(`normal ${active().fontSize}px Sentient`)}catch{status('Sentient no está disponible; se usará la fuente de respaldo.')}}schedule()}};
for(const id of ['containerColor','textColor','containerPadding','containerRadius','containerBlur'])$(id).oninput=()=>{if(active()?.type==='text'){active()[id]=id.includes('Color')?$(id).value:+$(id).value;if($(id+'Value'))$(id+'Value').value=$(id).value+(id==='containerBlur'?' px':'%');schedule()}};
$('textContainer').onchange=()=>{if(active()?.type==='text'){active().container=$('textContainer').checked;select(active().id)}};
 $('textOpacity').oninput=()=>{if(active()?.type==='text'){const i=active(),value=+$('textOpacity').value;if(i.container)i.containerOpacity=value;else i.opacity=value;$('textOpacityValue').value=value+'%';schedule()}};
$('textBlur').oninput=()=>{if(active()?.type==='text'){active().blur=clamp(+$('textBlur').value,0,4);$('textBlurValue').value=active().blur+' px';schedule()}};
$('structureScale').oninput=editStructure;$('structureAir').oninput=editStructure;
$('fontSize').oninput=()=>{if(active()?.type==='text'){active().fontSize=+$('fontSize').value;$('fontValue').value=active().fontSize+' px';schedule()}};
$('duplicate').onclick=()=>{if(!active())return;const copy=JSON.parse(JSON.stringify(active()));copy.id=++idCounter;delete copy.groupId;copy.x+=.035;copy.y+=.025;items.push(copy);select(copy.id)};
$('delete').onclick=()=>{const gone=new Set(boxSelectionIds.length?boxSelectionIds:[selected]);items=items.filter(i=>!gone.has(i.id));for(const g of groups){if(g.type==='manual')g.memberIds=g.memberIds.filter(id=>!gone.has(id));if(g.anchorId&&gone.has(g.anchorId))g.anchorId=null}groups=groups.filter(g=>g.type==='manual'?g.memberIds.length>1:items.some(i=>i.groupId===g.id)||g.anchorId);pieceBaseline=null;select(null);status(gone.size+' elementos eliminados.')};
function reorder(delta){let k=items.findIndex(i=>i.id===selected),j=clamp(k+delta,0,items.length-1);if(k<0)return;[items[k],items[j]]=[items[j],items[k]];list();schedule()}
$('front').onclick=()=>reorder(1);$('back').onclick=()=>reorder(-1);
let drag=null,marquee=null;function point(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height}}
function hitsAt(p){return [...items].reverse().filter(item=>{const b=bounds(item,canvas.width,canvas.height),x=p.x*canvas.width-b.x,y=p.y*canvas.height-b.y;if(item.type==='text'){const pad=Math.max(6,(item.blur??0)*canvas.width/760*3);return x>=-pad&&y>=-pad&&x<=b.w+pad&&y<=b.h+pad}if(item.style.opacity<=0)return false;const res=Math.max(64,Math.ceil(b.w)),image=sprite(item,res),pad=image.texturePadding||0,px=Math.floor(x/b.w*res)+pad,py=Math.floor(y/b.h*res)+pad;if(px<0||py<0||px>=res+pad*2||py>=res+pad*2)return false;const alpha=image.getContext('2d').getImageData(px,py,1,1).data[3];return alpha*item.style.opacity/100>=6})}
const marqueeEl=$('selectionMarquee');
function paintMarquee(p){const x=Math.min(p.x,marquee.x)*canvas.clientWidth,y=Math.min(p.y,marquee.y)*canvas.clientHeight,w=Math.abs(p.x-marquee.x)*canvas.clientWidth,h=Math.abs(p.y-marquee.y)*canvas.clientHeight;Object.assign(marqueeEl.style,{display:'block',left:x+'px',top:y+'px',width:w+'px',height:h+'px'})}
function finishMarquee(p){marqueeEl.style.display='none';const l=Math.min(p.x,marquee.x),r=Math.max(p.x,marquee.x),t=Math.min(p.y,marquee.y)*ratio(),b=Math.max(p.y,marquee.y)*ratio();const ids=items.filter(i=>{const q=bounds(i,1,ratio());return q.x+q.w>=l&&q.x<=r&&q.y+q.h>=t&&q.y<=b}).map(i=>i.id);marquee=null;boxSelectionIds=ids;select(ids[0]??null,true);for(const o of $('layers').options)o.selected=ids.includes(+o.value);status(ids.length?ids.length+' elementos seleccionados.':'No hay elementos dentro del marco.')}
canvas.addEventListener('pointerdown',e=>{if(mode!=='piece')return;const p=point(e),hits=hitsAt(p);let hit=hits.find(i=>i.type==='text')??hits[0];if(e.altKey&&hits.length){const index=hits.findIndex(i=>i.id===selected);hit=hits[(index+1)%hits.length]}if(!hit){drag=null;marquee={x:p.x,y:p.y};select(null);canvas.setPointerCapture(e.pointerId);return}const multi=boxSelectionIds.length>1&&boxSelectionIds.includes(hit.id);select(hit.id,multi);status(multi?boxSelectionIds.length+' elementos seleccionados. Arrastrá para moverlos.':(hit.type==='text'?'Texto':hit.name)+' seleccionado. Arrastralo para moverlo.');drag={x:p.x-hit.x,y:p.y-hit.y,multi};canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{const p=point(e);if(marquee){paintMarquee(p);return}if(!drag||!active())return;pieceBaseline=null;const x=p.x-drag.x,y=p.y-drag.y,item=active(),g=groupFor(item);if(drag.multi){const dx=x-item.x,dy=y-item.y,chosen=new Set(boxSelectionIds);for(const member of items)if(chosen.has(member.id)){member.x+=dx;member.y+=dy}for(const group of groups){const members=groupMembers(group);if(members.length&&members.every(m=>chosen.has(m.id))){group.cx+=dx;group.cy+=dy}}}else if(g&&$('moveGroup').checked){const dx=x-item.x,dy=y-item.y;g.cx+=dx;g.cy+=dy;for(const member of groupMembers(g)){member.x+=dx;member.y+=dy}}else{item.x=x;item.y=y}schedule()});canvas.addEventListener('pointerup',e=>{if(marquee)finishMarquee(point(e));drag=null});canvas.addEventListener('pointercancel',()=>{marquee=null;marqueeEl.style.display='none';drag=null});
$('random').onclick=()=>{if(mode==='piece'){if(active()?.type==='shape')active().style.seed=Math.floor(Math.random()*100000);schedule()}else{state.seed=Math.floor(Math.random()*100000);schedule()}};
$('reset').onclick=()=>{if(mode==='piece'){if(active()?.type==='shape'){active().style={...base,...presets[current],...paper,blur:Math.max(10,presets[current]?.blur??base.blur)};select(selected)}}else choose(current)};
$('export').onclick=()=>{status('Preparando PNG…');setTimeout(()=>{try{const n=+$('resolution').value,c=document.createElement('canvas');mode==='piece'?paintScene(c,n):singleRender(c,n);c.toBlob(blob=>{if(!blob){status('No se pudo generar el PNG.');return}download(blob,`colonias-${mode==='piece'?ventana:mode}-${Date.now()}.png`);status(`PNG ${c.width} × ${c.height} descargado.`)},'image/png')}catch(e){status('Error al exportar: '+e.message)}},50)};
$('save').onclick=()=>download(new Blob([JSON.stringify({version:2,mode,ventana,state,current,paper,format,customRatio,density,sceneSeed,bandAngle,bandPosition,structureScale,structureAir,compositionLogic,colorWeights,selected,groups,items},null,2)],{type:'application/json'}),ventana==='palabra'&&mode==='piece'?'colonias-palabra.json':'colonias-composicion.json');
function checkedStyle(input){if(!input||typeof input!=='object')throw Error('Receta inválida');let s={...base};for(const k in base){const v=input[k];if(v===undefined)continue;if(typeof v!==typeof base[k]||typeof v==='number'&&!Number.isFinite(v))throw Error('Valor inválido: '+k);s[k]=v}for(const [,k,,min,max]of ranges)s[k]=clamp(s[k],min,max);for(const k of ['c1','c2','c3'])if(!allowed.has(s[k]))throw Error('La receta usa colores fuera de la paleta.');if(!['#fffbee','#202c2e'].includes(s.background))s.background='#fffbee';if(!['disk','capsule','pair','ring','arc','fragment','band','smoothcol','wrinkled','zoned','cotton','hairy','rimmed','spotted','branching','granular','fan','patchy'].includes(s.shape)||!['radial','linear','rings'].includes(s.gradient)||!['source-over','multiply','screen'].includes(s.blend))throw Error('Receta inválida');return s;}
$('file').onchange=async()=>{try{const r=JSON.parse(await $('file').files[0].text());const s=checkedStyle(r.state);if(r.version===1){mode='single';state=s;setMode('single');state=s;sync();schedule();return}if(r.version!==2||!Array.isArray(r.items)||r.items.length>1200)throw Error('Receta no reconocida');const idMap=new Map();const clean=r.items.map(i=>{if(!i||!['shape','text'].includes(i.type)||![i.x,i.y].every(Number.isFinite)||(i.type==='shape'&&(!Number.isFinite(i.w)||i.w<.001||i.w>2)))throw Error('Elemento inválido');let item={...i,id:++idCounter};idMap.set(i.id,item.id);if(i.type==='shape')item.style=checkedStyle(i.style);else{delete item.w;item.text=String(i.text).slice(0,100);item.fontFamily=fontFamilies.includes(i.fontFamily)?i.fontFamily:'Sentient';item.containerColor=allowed.has(i.containerColor)?i.containerColor:'#202c2e';item.textColor=allowed.has(i.textColor)?i.textColor:'#fffbee';item.containerPadding=clamp(Number.isFinite(i.containerPadding)?i.containerPadding:45,0,200);item.containerRadius=clamp(Number.isFinite(i.containerRadius)?i.containerRadius:100,0,100);item.containerBlur=clamp(Number(i.containerBlur)||0,0,20);item.blur=clamp(Number(i.blur)||0,0,4);item.fontSize=clamp(Number(i.fontSize)||28,10,56);item.container=typeof i.container==='boolean'?i.container:true;item.containerOpacity=clamp(Number.isFinite(i.containerOpacity)?i.containerOpacity:(Number.isFinite(i.opacity)?i.opacity:88),20,100);item.opacity=typeof i.container==='boolean'?clamp(Number.isFinite(i.opacity)?i.opacity:100,0,100):100}return item});items=clean;pieceBaseline=null;compositionLogic=['band','nuclei','constellation','radial','field','grid','petri'].includes(r.compositionLogic)?r.compositionLogic:'field';$('compositionLogic').value=compositionLogic;colorWeights={green:clamp(Number(r.colorWeights?.green??33),0,100),yellow:clamp(Number(r.colorWeights?.yellow??33),0,100),rose:clamp(Number(r.colorWeights?.rose??34),0,100)};syncColorMixInputs();groups=Array.isArray(r.groups)?r.groups.filter(g=>g&&['axis','radial','manual'].includes(g.type)&&Number.isFinite(g.cx)&&Number.isFinite(g.cy)&&(g.type==='manual'?Array.isArray(g.memberIds)&&g.memberIds.length>1:[g.count,g.spacing,g.scatter,g.angle].every(Number.isFinite))).map(g=>({...g,count:clamp(Math.round(Number.isFinite(g.count)?g.count:3),3,24),spacing:clamp(Number.isFinite(g.spacing)?g.spacing:0,0,18),scatter:clamp(Number.isFinite(g.scatter)?g.scatter:0,0,100),angle:clamp(Number.isFinite(g.angle)?g.angle:0,-180,180),breaks:clamp(Number.isFinite(g.breaks)?g.breaks:50,0,100),sweep:clamp(Number.isFinite(g.sweep)?g.sweep:245,30,360),memberSize:clamp(Number.isFinite(g.memberSize)?g.memberSize:.025,.002,.1),seed:Number.isFinite(g.seed)?g.seed:g.id,anchorId:idMap.get(g.anchorId)??null,memberIds:g.type==='manual'?g.memberIds.map(id=>idMap.get(id)).filter(Boolean):undefined})):[];groupCounter=Math.max(0,...groups.map(g=>Number(g.id)||0));paper={background:['#fffbee','#202c2e'].includes(r.paper?.background)?r.paper.background:'#fffbee',transparent:!!r.paper?.transparent};customRatio=Number.isFinite(r.customRatio)?clamp(r.customRatio,1/3,3):1;format=['portrait','square','landscape','custom'].includes(r.format)?r.format:'portrait';manualViewWidth=null;bandAngle=Number.isFinite(r.bandAngle)?clamp(r.bandAngle,-90,90):0;bandPosition=Number.isFinite(r.bandPosition)?clamp(r.bandPosition,-40,40):0;structureScale=clamp(Number(r.structureScale)||100,50,150);structureAir=clamp(Number(r.structureAir)||100,40,180);for(const [id,value]of [['structureScale',structureScale],['structureAir',structureAir]]){$(id).value=value;$(id+'Value').value=value+'%'}syncBand();$('format').value=format;density=clamp(Number(r.density)||55,15,100);$('density').value=density;$('densityValue').value=density;current=r.current in presets?r.current:'halo';state=s;selected=idMap.get(r.selected)??items.at(-1)?.id??null;sceneSeed=Number.isFinite(r.sceneSeed)?r.sceneSeed:sceneSeed;cache.clear();setMode(r.mode==='piece'?'piece':'single');if(mode==='single'){state=s;sync();schedule()}status('Composición restaurada.')}catch(e){status(e.message)}$('file').value=''};
function syncBand(){$('bandAngle').value=bandAngle;$('bandAngleValue').value=bandAngle+'°';$('bandPosition').value=bandPosition;$('bandPositionValue').value=bandPosition+'%'}
function placeBand(angle,position){const r=ratio(),a=bandAngle*Math.PI/180,b=angle*Math.PI/180,d=b-a;const oldOffset=bandPosition/100,newOffset=position/100;for(const item of items){const x=item.x-.5+Math.sin(a)*oldOffset,y=(item.y-.5)*r-Math.cos(a)*oldOffset;item.x=.5+x*Math.cos(d)-y*Math.sin(d)-Math.sin(b)*newOffset;item.y=.5+(x*Math.sin(d)+y*Math.cos(d)+Math.cos(b)*newOffset)/r;if(item.type==='shape')item.style.rotation=((item.style.rotation+angle-bandAngle+540)%360)-180;}for(const g of groups){const x=g.cx-.5+Math.sin(a)*oldOffset,y=(g.cy-.5)*r-Math.cos(a)*oldOffset;g.cx=.5+x*Math.cos(d)-y*Math.sin(d)-Math.sin(b)*newOffset;g.cy=.5+(x*Math.sin(d)+y*Math.cos(d)+Math.cos(b)*newOffset)/r;g.angle=((g.angle+angle-bandAngle+540)%360)-180;}bandAngle=angle;bandPosition=position;syncBand();fitWholeScene();schedule()}
$('bandAngle').oninput=editStructure;
$('bandPosition').oninput=editStructure;
for(const key of ['groupCount','groupSpacing','groupScatter','groupAngle','groupBreaks','groupSweep'])$(key).oninput=editGroup;
$('addAxis').onclick=()=>{const i=active(),g=addGroup('axis',i?.x??.5,i?.y??.5);select(items.find(i=>i.groupId===g.id).id)};
$('addRadial').onclick=()=>{const i=active(),g=addGroup('radial',i?.x??.5,i?.y??.5);select(g.anchorId)};
$('ungroup').onclick=()=>{const g=groupFor(active());if(!g)return;if(g.type!=='manual')for(const i of items)if(i.groupId===g.id)delete i.groupId;groups=groups.filter(v=>v!==g);select(selected);schedule()};
$('format').value=format;$('compositionLogic').value=compositionLogic;syncBand();sync();setMode('piece');
