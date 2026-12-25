import { useEffect, useRef, useState, type ReactNode } from "react";
import Icon from "../Icon";

/** Swipe, use the arrow keys or step one profile at a time. */
export default function CircleSuggestedProfiles({children, compact = false}: {children: ReactNode; compact?: boolean}) {
  const strip = useRef<HTMLDivElement>(null);
  const [overflow,setOverflow] = useState(false);
  useEffect(()=>{
    const el = strip.current;
    if (!el) return;
    const observer = new ResizeObserver(()=>setOverflow(el.scrollWidth > el.clientWidth+2));
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return ()=>observer.disconnect();
  },[children]);
  function step(direction: number) {
    const el=strip.current;
    if (!el || !el.children[1]) return;
    const size = el.children[1].getBoundingClientRect().left - el.children[0].getBoundingClientRect().left;
    const last = el.scrollWidth-el.clientWidth;
    el.scrollTo({behavior:"instant",left: direction>0 && el.scrollLeft>=last-2 ? 0 :
      direction<0 && el.scrollLeft<=2 ? last : el.scrollLeft+size*direction});
  }
  return <section className={"suggestions" + (compact ? " is-compact" : "")} aria-label="Suggested profiles" data-swipe-ignore>
    <div ref={strip} className="suggestions-row no-scrollbar" tabIndex={overflow ? 0 : undefined}
      onKeyDown={event=>{
        if (event.key==="ArrowRight" || event.key==="ArrowLeft") {
          event.preventDefault();
          step(event.key==="ArrowRight" ? 1 : -1);
        }
      }}>
      {children}
    </div>
    {overflow && [-1,1].map(dir=><button type="button" className="suggestions-step" key={dir}
      aria-label={dir<0?"Previous profile":"Next profile"} onClick={()=>step(dir)}>
      <Icon name="chevron-down" className={dir<0 ? "rotate-90" : "-rotate-90"}/>
    </button>)}
  </section>;
}
