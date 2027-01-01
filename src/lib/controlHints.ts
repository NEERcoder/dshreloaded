/** One visual copy of an icon's accessible name, outside scroll-clipped cards. */
export function installControlHints() {
  const hint = document.createElement("div");
  hint.className = "control-hint";
  hint.hidden = true;
  hint.setAttribute("aria-hidden", "true");
  document.body.append(hint);
  let owner: HTMLElement | null = null;
  let timer: number | undefined;
  const events = new AbortController();
  const options = {signal: events.signal};

  function hide() {
    clearTimeout(timer);
    hint.hidden = true;
    owner = null;
  }
  function show(target: EventTarget | null) {
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLElement>("[data-hint][aria-label]");
    if (!button || button.matches(":disabled")) return;
    clearTimeout(timer);
    if (owner === button) return;
    owner = button;
    hint.textContent = button.dataset.hint || button.getAttribute("aria-label");
    hint.hidden = false;
    const box = button.getBoundingClientRect();
    const left = box.left + (box.width - hint.offsetWidth) / 2;
    const above = box.top - hint.offsetHeight - 5;
    hint.style.left = Math.max(6, Math.min(left, innerWidth - hint.offsetWidth - 6))+"px";
    hint.style.top = (above >= 6 ? above : box.bottom + 5)+"px";
  }
  function leave(event: PointerEvent) {
    if (!owner || !(event.target instanceof Node)) return;
    if (!owner.contains(event.target) && event.target!==hint) return;
    if (event.relatedTarget instanceof Node &&
        (owner.contains(event.relatedTarget) || hint.contains(event.relatedTarget))) return;
    if (!owner.matches(":focus-visible")) timer=window.setTimeout(hide,160);
  }
  document.addEventListener("focusin", e=>{
    if (e.target instanceof HTMLElement && e.target.matches(":focus-visible")) show(e.target);
  },options);
  document.addEventListener("focusout",e=>{ if (e.target===owner) hide(); },options);
  document.addEventListener("pointerover",e=>{
    if (e.pointerType==="touch") return;
    if (e.target===hint) clearTimeout(timer);
    else show(e.target);
  },options);
  document.addEventListener("pointerout",leave,options);
  document.addEventListener("keydown",e=>{if (e.key==="Escape") hide();},options);
  document.addEventListener("pointerdown",hide,{...options,capture:true});
  document.addEventListener("click",hide,options);
  document.addEventListener("scroll",hide,{...options,capture:true,passive:true});
  window.addEventListener("resize",hide,options);
  window.addEventListener("blur",hide,options);
  window.addEventListener("popstate",hide,options);
  return ()=>{hide();events.abort();hint.remove();};
}
