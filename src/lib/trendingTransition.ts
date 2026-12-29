import type { MouseEvent } from "react";

// Keep only geometry, never listing data. The destination can arrive after a lazy
// route import and an API read, so starting a native snapshot here would block input.
let origin: {href:string;rect:DOMRect;at:number}|undefined;

export function rememberTrendingCard(event:MouseEvent<HTMLAnchorElement>) {
  if(event.button!==0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
     matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const link=event.currentTarget;
  origin={href:link.href,rect:link.getBoundingClientRect(),at:performance.now()};
}

export function expandTrendingDetail(node:HTMLElement|null) {
  if("startViewTransition" in document)return;
  if(!node || !origin) return;
  const {rect,href,at}=origin;
  origin=undefined;
  if(href!==location.href || performance.now()-at>6000 || !node.animate ||
    matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const target=node.getBoundingClientRect();
  if(!target.width || !target.height || !rect.width || !rect.height) return;
  const x=rect.x+rect.width/2-target.x-target.width/2;
  const y=rect.y+rect.height/2-target.y-target.height/2;
  const scale=Math.min(rect.height/target.height,rect.width/target.width,0.96);
  // Transform the actual destination from the card centre. Uniform scale protects
  // the poster's aspect ratio and avoids a second copy with duplicate controls.
  node.animate([
    {transform:"translate("+x+"px,"+y+"px) scale("+scale+")",opacity:.48},
    {opacity:1,offset:.48},
    {transform:"translate(0,0) scale(1)",opacity:1}
  ],{duration:390,easing:"cubic-bezier(.2,.77,.22,1)"});
}
