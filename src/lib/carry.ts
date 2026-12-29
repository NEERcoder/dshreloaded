import {flushSync} from "react-dom";
const motion=()=>!matchMedia("(prefers-reduced-motion: reduce)").matches;
let trigger:HTMLElement|null=null;
const find=(q:string,root:ParentNode=document)=>Array.from(root.querySelectorAll<HTMLElement>(q)).find(e=>e.getClientRects().length);
const card=(e?:HTMLElement|null)=>e?.closest<HTMLElement>("article,.card,.trend-card,.student-card,.pulse-strip a,li")||e;
const scrolls=".feed-scroll,.discover-strip,.pulse-strip,.trend-track,[data-swipe-ignore]";
const memory=new Map<string,{top:number;link?:string;index:number;offsets:number[][]}>();
history.scrollRestoration="manual";
document.addEventListener("click",e=>{
 trigger=(e.target as Element)?.closest?.("a,button,[role=button],summary");
},true);
const wait=(n:number)=>new Promise(resolve=>setTimeout(resolve,n));
const mark=(el:HTMLElement|undefined|null)=>{
 if(!el)return;
 el.style.viewTransitionName="carry";
 const img=find(".listing-poster-zoom img,.opp-art img:not([aria-hidden=true]),.trend__poster img:not([aria-hidden=true])",el)||find("img:not([aria-hidden=true])",el),title=find("h1,h2,h3,.card-title,div>div>a",el);
 if(img)img.style.viewTransitionName="carry-photo";
 if(title)title.style.viewTransitionName="carry-title";
};
function clear(){
 document.querySelectorAll<HTMLElement>('[style*="view-transition-name: carry"]').forEach(el=>el.style.removeProperty("view-transition-name"));
}
let epoch=0;
export function carry(from:string,to:string,update:()=>void,back=false){
 const turn=++epoch;
 const a=trigger?.closest("a");
 const saved=memory.get(to);
 const reverse=back||saved?.link===from;
 const state=reverse?saved:undefined;
 const links=()=>Array.from(document.links).filter(l=>l.pathname+l.search===to);
 memory.set(from,{top:scrollY,link:to,index:a?links().indexOf(a):0,offsets:Array.from(document.querySelectorAll(scrolls),x=>[x.scrollLeft,x.scrollTop])});
 if(memory.size>50)memory.delete(memory.keys().next().value!);
 const target=()=>{
 const heading=find("main h1,main .card-title,main h2");
 return find(".event-focus,.student-heading,main .opp-hero")||heading?.closest<HTMLElement>("header,article,section")||heading||find("main");
 };
 const source=reverse?target():card(trigger);
 trigger=null;
 clear();
 const shared=motion()&&!!source&&"startViewTransition" in document;
 if(shared)mark(source);
 async function change(){
 if(turn!==epoch)return;
 flushSync(update);clear();
 window.scrollTo({top:0,behavior:"instant"});
 if(!state)document.querySelector(".feed-scroll")?.scrollTo({top:0,behavior:"instant"});
 for(let i=0;i<16;i++){
 await wait(32);
 if(turn!==epoch)return;
 const dest=state?card(Array.from(document.links).filter(l=>l.pathname+l.search===state.link)[Math.max(0,state.index)]):target();
 if(state){
 document.querySelectorAll(scrolls).forEach((el,j)=>{const o=state.offsets[j];if(o)el.scrollTo({left:o[0],top:o[1],behavior:"instant"})});
 window.scrollTo({top:state.top,behavior:"instant"});
 }
 if(dest?.getClientRects().length&&i>=2&&(!state||Math.abs(scrollY-state.top)<3)&&!find("main .skeleton-shimmer")){
 if(shared)mark(dest);break;
 }
 }
 }
 if(document.startViewTransition){
 const transition=document.startViewTransition(change);
 void transition.finished.finally(()=>{if(turn===epoch)clear()});
 }else void change();
}
const panels='dialog[open], [role="dialog"],[role="menu"],[role="listbox"],[role="tooltip"],details[open]';
const spring="linear(0,.092 7%,.31 16%,.65 32%,.85 48%,.955 67%,.99 84%,1)";
const animated=new WeakSet<Element>();
function reveal(el:HTMLElement){
 if(animated.has(el)||!motion()||!trigger||!el.getClientRects().length)return;
 animated.add(el);
 const box=el.matches("dialog")?el.querySelector<HTMLElement>("section,article,form,[role=dialog],div")||el:el;
 const r=trigger.getBoundingClientRect(),b=box.getBoundingClientRect();
 box.style.transformOrigin=(r.x+r.width/2-b.x)+"px "+(r.y+r.height/2-b.y)+"px";
 if(box!==el)el.style.transformOrigin=(r.x+r.width/2-el.getBoundingClientRect().left)+"px "+(r.y+r.height/2-el.getBoundingClientRect().top)+"px";
 recordExit(el);
 box.animate([{scale:".09",borderRadius:"32px"},{scale:"1"}],{duration:490,easing:CSS.supports("animation-timing-function",spring)?spring:"cubic-bezier(.2,.8,.25,1)"});
}
new MutationObserver(records=>{
 for(const record of records){
 if(record.type==="attributes"){
 const el=record.target as HTMLElement;
 if(el.matches(panels))reveal(el);else animated.delete(el);
 }else record.addedNodes.forEach(n=>{if(n instanceof HTMLElement){if(n.matches(panels))reveal(n);n.querySelectorAll<HTMLElement>(panels).forEach(reveal)}});
 }
}).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["open","hidden"]});

// Preserve the visual shell during unmount without retaining controls or focus.
const exits=new WeakMap<HTMLElement,()=>void>();
function recordExit(panel:HTMLElement){
 if(!motion()||!panel.matches('dialog,[role=menu],[role=listbox],[role=tooltip],[role=dialog]'))return;
 const bounds=panel.getBoundingClientRect();
 const origin=panel.style.transformOrigin;
 exits.set(panel,()=>{
  if(panel.isConnected||!bounds.width||!motion()||document.querySelector("dialog[open]"))return;
  const ghost=panel.cloneNode(true) as HTMLElement;
  ghost.inert=true;ghost.setAttribute("aria-hidden","true");
  ghost.removeAttribute("role");ghost.removeAttribute("id");ghost.removeAttribute("open");
  ghost.querySelectorAll("[id]").forEach(n=>n.removeAttribute("id"));
  ghost.querySelectorAll("iframe,video,audio,form,input,textarea,select").forEach(n=>n.remove());
  Object.assign(ghost.style,{display:"block",position:"fixed",inset:"auto",left:bounds.left+"px",top:bounds.top+"px",margin:"0",width:bounds.width+"px",height:bounds.height+"px",pointerEvents:"none",zIndex:"99999",overflow:"hidden",transformOrigin:origin});
  document.body.append(ghost);
  const animation=ghost.animate([{scale:"1"},{scale:".01",borderRadius:"30px"}],{duration:450,easing:"cubic-bezier(.25,.82,.28,1)"});
  animation.onfinish=animation.oncancel=()=>ghost.remove();
 });
}
new MutationObserver(records=>{
 for(const record of records)record.removedNodes.forEach(n=>{
 if(n instanceof HTMLElement){exits.get(n)?.();exits.delete(n)}
 });
}).observe(document.documentElement,{childList:true,subtree:true});
