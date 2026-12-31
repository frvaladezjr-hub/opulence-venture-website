import * as pdfjs from './assets/js/pdf.min.mjs';

pdfjs.GlobalWorkerOptions.workerSrc=new URL('./assets/js/pdf.worker.min.mjs',import.meta.url).href;

// Fills the browser window and starts with the whole page in view.
// The caller passes authenticated bytes, never a public or credential-bearing URL.
export async function mountPdf({mount,blob,title,status,isActive,download,onClose}) {
  const loading=pdfjs.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false,useSystemFonts:true});
  const pdf=await loading.promise;
  if(!isActive()){await pdf.destroy();return ()=>{};}
  const el=(tag,text,cls)=>{
    const node=document.createElement(tag);
    if(text)node.textContent=text;
    if(cls)node.className=cls;
    return node;
  };
  const viewer=el('section',null,'agent-pdf-viewer');
  viewer.setAttribute('aria-label',title+' PDF reader');
  const bar=el('div',null,'agent-pdf-toolbar');
  const previous=el('button','Previous','btn btn-outline');
  const next=el('button','Next','btn btn-outline');
  previous.type=next.type='button';
  previous.setAttribute('aria-label','Previous PDF page');
  next.setAttribute('aria-label','Next PDF page');
  const count=el('span',null,'agent-pdf-count');
  count.setAttribute('aria-live','polite');
  const zoom=el('select');
  zoom.setAttribute('aria-label','PDF zoom');
  for(const [value,label] of [['page','Whole page'],['width','Fit width'],['1','100%'],['1.5','150%'],['2','200%']]){
    const option=el('option',label);option.value=value;zoom.append(option);
  }
  const close=el('button','Close','btn btn-outline agent-pdf-close');
  close.type='button';close.addEventListener('click',onClose);
  const pages=el('div',null,'agent-pdf-pages');pages.append(previous,count,next);
  const tools=el('div',null,'agent-pdf-tools');tools.append(zoom,download,close);
  bar.append(el('strong',title,'agent-pdf-title'),pages,tools);
  const viewport=el('div',null,'agent-pdf-viewport');
  viewport.tabIndex=0;viewport.setAttribute('aria-label','PDF page. Scroll to view zoomed content.');
  const canvas=el('canvas');
  canvas.setAttribute('aria-hidden','true');
  const text=el('div',null,'agent-pdf-text');
  viewport.append(canvas);viewer.append(bar,viewport,text);mount.prepend(viewer);
  document.documentElement.classList.add('agent-pdf-open');
  let pageNumber=1,task=null,generation=0,disposed=false,resizeTimer;
  async function draw(){
    const turn=++generation;
    if(task){task.cancel();try{await task.promise;}catch{}task=null;}
    if(disposed||!isActive()||turn!==generation)return;
    const page=await pdf.getPage(pageNumber);
    if(disposed||!isActive()||turn!==generation)return;
    const natural=page.getViewport({scale:1});
    const style=getComputedStyle(viewport);
    const fitWidth=Math.max(200,viewport.clientWidth-parseFloat(style.paddingLeft)*2)/natural.width;
    const fitHeight=Math.max(200,viewport.clientHeight-parseFloat(style.paddingTop)*2)/natural.height;
    // 100% is the printed size: PDF points are 1/72 inch, CSS pixels 1/96.
    const scale=zoom.value==='page'?Math.min(fitWidth,fitHeight):zoom.value==='width'?fitWidth:Number(zoom.value)*96/72;
    const width=natural.width*scale;
    const pixels=Math.min(window.devicePixelRatio||1,2);
    const view=page.getViewport({scale:scale*pixels});
    canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
    canvas.style.width=width+'px';canvas.style.height=(natural.height*scale)+'px';
    task=page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport:view,background:'#ffffff'});
    await task.promise;
    if(disposed||turn!==generation)return;
    const words=await page.getTextContent();
    if(disposed||turn!==generation)return;
    text.textContent=words.items.map(item=>item.str||'').join(' ');
    count.textContent='Page '+pageNumber+' of '+pdf.numPages;
    previous.disabled=pageNumber===1;next.disabled=pageNumber===pdf.numPages;
    status.textContent='';
  }
  const render=()=>draw().catch(error=>{
    if(!disposed&&error.name!=='RenderingCancelledException')status.textContent='This page could not be rendered. You can still download the original PDF.';
  });
  previous.addEventListener('click',()=>{if(pageNumber>1){pageNumber--;viewport.scrollTop=0;viewport.scrollLeft=0;render();}});
  next.addEventListener('click',()=>{if(pageNumber<pdf.numPages){pageNumber++;viewport.scrollTop=0;viewport.scrollLeft=0;render();}});
  zoom.addEventListener('change',render);
  const size=()=>viewport.clientWidth+'x'+viewport.clientHeight;
  let lastSize=size();
  const observer=new ResizeObserver(()=>{
    if(size()===lastSize)return;
    lastSize=size();clearTimeout(resizeTimer);resizeTimer=setTimeout(render,100);
  });
  observer.observe(viewport);
  await render();
  return ()=>{
    disposed=true;generation++;clearTimeout(resizeTimer);observer.disconnect();
    if(task)task.cancel();pdf.destroy().catch(()=>{});viewer.remove();
    document.documentElement.classList.remove('agent-pdf-open');
  };
}
