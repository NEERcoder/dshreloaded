import { flushSync } from "react-dom";

const motion = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
const card = (element?: HTMLElement | null) =>
  element?.closest<HTMLElement>("article,.card,.trend-card,.student-card,.pulse-strip a");
const scrolls = [".feed-scroll", ".location-rail ul", ".event-controls", ".discover-strip", ".pulse-strip", ".trend__row"];
type Position = {
  top: number;
  link?: string;
  index: number;
  offsets: { selector: string; index: number; x: number; y: number }[];
};
const memory = new Map<string, Position>();
let trigger: HTMLElement | null = null;
let expiry: number;
let cancelRestore: (() => void) | undefined;
let transition: ViewTransition | undefined;
let epoch = 0;
history.scrollRestoration = "manual";

document.addEventListener("click", event => {
  trigger = (event.target as Element)?.closest?.("a,button,[role=button],summary");
  clearTimeout(expiry);
  if (trigger) expiry = window.setTimeout(() => { trigger = null; }, 800);
}, true);

function links(url: string) {
  // A fragment link (such as Skip to main content) inherits the new URL
  // immediately after pushState. It must never count as a listing link.
  return Array.from(document.links).filter(link =>
    !link.getAttribute("href")?.startsWith("#") && link.origin === location.origin && link.pathname + link.search === url
  );
}

function remember(from: string, to: string, link?: HTMLAnchorElement | null) {
  const offsets: Position["offsets"] = [];
  for (const selector of scrolls) {
    document.querySelectorAll(selector).forEach((node, index) => {
      if (node.scrollLeft || node.scrollTop) offsets.push({selector, index, x: node.scrollLeft, y: node.scrollTop});
    });
  }
  memory.delete(from);
  memory.set(from, {top: scrollY, offsets, link: link ? to : undefined, index: link ? links(to).indexOf(link) : -1});
  if (memory.size > 50) memory.delete(memory.keys().next().value!);
}

// Restore synchronously when possible. If the list is loading, retry only when
// content arrives, outside the snapshot, and give control back on any user input.
function restore(state: Position) {
  const apply = () => {
    let ready = true;
    for (const {selector, index, x, y} of state.offsets) {
      const node = document.querySelectorAll(selector)[index];
      node?.scrollTo({left:x, top:y, behavior:"instant"});
      if (!node || Math.abs(node.scrollLeft - x) > 1 || Math.abs(node.scrollTop - y) > 1) ready = false;
    }
    window.scrollTo({top:state.top, behavior:"instant"});
    const link = state.link && state.index >= 0 ? links(state.link)[state.index] : undefined;
    if (ready && Math.abs(scrollY - state.top) <= 1 && (state.index < 0 || link)) {
      link?.focus({preventScroll:true});
      return true;
    }
    return false;
  };
  if (apply()) return;
  let frame = 0;
  const observer = new MutationObserver(() => {
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      if (apply()) stop();
    });
  });
  const input = new AbortController();
  const timeout = window.setTimeout(stop, 3500);
  function stop() {
    cancelAnimationFrame(frame);
    observer.disconnect();
    input.abort();
    clearTimeout(timeout);
    cancelRestore = undefined;
  }
  cancelRestore = stop;
  for (const type of ["pointerdown", "wheel", "keydown", "touchstart"]) {
    window.addEventListener(type, stop, {capture:true, passive:true, signal:input.signal});
  }
  observer.observe(document.querySelector("#root") ?? document.body, {childList:true, subtree:true});
}

const marked = new Set<HTMLElement>();
function mark(el: HTMLElement) {
  function name(node: HTMLElement | null, id: string) {
    if (!node || marked.has(node)) return;
    marked.add(node);
    node.style.viewTransitionName = id;
  }
  name(el, "carry");
  name(el.querySelector(".listing-poster-zoom img,.opp-art img:not([aria-hidden=true]),.trend__poster img:not([aria-hidden=true])")
    ?? el.querySelector("img:not([aria-hidden=true])"), "carry-photo");
  name(el.querySelector("h1,h2,h3,.card-title"), "carry-title");
}

function clear() {
  for (const node of marked) node.style.removeProperty("view-transition-name");
  marked.clear();
}

function detail() {
  return document.querySelector<HTMLElement>(".event-focus,.student-heading,main .opp-hero,main .opp-overview")
    ?? document.querySelector<HTMLElement>("main h1")?.closest<HTMLElement>("header,article,section");
}

export function carry(from: string, to: string, update: () => void, back = false) {
  const turn = ++epoch;
  transition?.skipTransition();
  transition = undefined;
  cancelRestore?.();
  clear();
  const link = back ? null : trigger?.closest("a");
  trigger = null;
  const saved = memory.get(to);
  const state = back || (link?.hasAttribute("data-return-list") && saved?.link === from) ? saved : undefined;
  remember(from, to, link);
  const source = state?.link ? detail() : card(link);

  function change() {
    if (turn !== epoch) return;
    clear();
    flushSync(update);
    if (turn !== epoch) return;
    if (state) restore(state);
    else {
      window.scrollTo({top:0, behavior:"instant"});
      document.querySelector(".feed-scroll")?.scrollTo({top:0, behavior:"instant"});
    }
    if (!transition) return;
    const destination = state?.link ? card(links(state.link)[state.index]) : detail();
    // Never hold the last frame while a lazy route or network response arrives.
    if (destination?.getClientRects().length) mark(destination);
    else transition.skipTransition();
  }

  // The ticker already animates its actual destination once it mounts.
  if (!source || source.matches(".trend-card") || !motion() || !document.startViewTransition) {
    queueMicrotask(change);
    return;
  }
  mark(source);
  transition = document.startViewTransition(change);
  const finish = () => {
    if (turn === epoch) {
      clear();
      transition = undefined;
    }
  };
  void transition.finished.then(finish, finish);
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
 box.animate([{scale:".09",borderRadius:"32px"},{scale:"1"}],{duration:220,easing:CSS.supports("animation-timing-function",spring)?spring:"cubic-bezier(.2,.8,.25,1)"});
}
new MutationObserver(records=>{
 if (!trigger || !motion()) return;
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
  const animation=ghost.animate([{scale:"1"},{scale:".01",borderRadius:"30px"}],{duration:190,easing:"cubic-bezier(.25,.82,.28,1)"});
  animation.onfinish=animation.oncancel=()=>ghost.remove();
 });
}
new MutationObserver(records=>{
 for(const record of records)record.removedNodes.forEach(n=>{
 if(n instanceof HTMLElement){exits.get(n)?.();exits.delete(n)}
 });
}).observe(document.documentElement,{childList:true,subtree:true});
