import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Mount while open. The browser makes the background inert, including the fixed phone dock. */
export default function DialogLayer({ children, label, labelledBy, initial, dismiss }: {
  children:ReactNode; label?:string; labelledBy?:string; initial?:string; dismiss:()=>void;
}) {
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const dialog=ref.current!;
    const opener=document.activeElement;
    dialog.showModal();
    if(initial) dialog.querySelector<HTMLElement>(initial)?.focus({preventScroll:true});
    return ()=>{
      dialog.close();
      if(opener instanceof HTMLElement && opener.isConnected && document.activeElement===document.body)
        opener.focus({preventScroll:true});
    };
  },[initial]);
  return <dialog ref={ref} className="jv-modal-layer" aria-label={label} aria-labelledby={labelledBy}
    aria-modal="true" data-swipe-ignore
    onCancel={event=>{
      event.preventDefault();
      event.stopPropagation();
      if(event.target===event.currentTarget)dismiss();
    }}
    onKeyDown={event=>{
      if(event.key==="Escape" || event.key==="Tab")event.stopPropagation();
      if(event.key!=="Tab" || event.defaultPrevented) return;
      const controls=Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
        'a[href],button,input,select,textarea,summary,[tabindex],[contenteditable=true]'
      )).filter(element=>element.tabIndex>=0 && !element.matches(":disabled") &&
        element.getClientRects().length>0 && getComputedStyle(element).visibility!=="hidden");
      const first=controls[0], last=controls[controls.length-1];
      if(!first){event.preventDefault();return;}
      if(event.shiftKey ? document.activeElement===first : document.activeElement===last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }}>
    {children}
  </dialog>;
}
