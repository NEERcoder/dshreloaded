import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { campusPhotos, type CampusPhoto } from "../lib/campusPhotos";
import type { CollegeRecord } from "../data/colleges";
import "./gallery.css";

type Props = { college: CollegeRecord };
function useCampusImages(college: CollegeRecord) {
  const [errors, setErrors] = useState<string[]>([]);
  const photos = campusPhotos(college).filter(photo => !errors.includes(photo.full));
  return {photos, failed: (p: CampusPhoto) => setErrors(previous => [...previous, p.full])};
}

export function CampusCover({ college }: Props) {
  const {photos,failed} = useCampusImages(college);
  const cover = photos[0];
  if (!cover) return <span className="dir-fallback" aria-hidden="true"><Icon name="building" /></span>;
  return <>
    <img src={cover.small} alt="" loading="lazy" decoding="async" onError={() => failed(cover)} />
    {photos.length > 1 && <small className="photo-total"><Icon name="photos" />{photos.length}<span className="sr-only"> photos</span></small>}
  </>;
}

export default function CampusGallery({ college }: Props) {
  const {photos,failed} = useCampusImages(college);
  const [index,choose] = useState(0);
  const [open,show] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const origin = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const n = photos.length;
  const hasPhotos = n > 0;
  const active = Math.min(index, n - 1);
  const current = photos[active];
  const move = (delta: number) => choose((active + delta + n) % n);
  const label = college.name + " · Campus photo " + (active + 1) + " of " + n;

  useEffect(() => {
    if (!open || !hasPhotos) return;
    const el = dialog.current!;
    el.showModal();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      el.close();
    };
  },[open,hasPhotos]);

  if (!current) return <div className="cg-empty"><Icon name="building"/></div>;
  const controls = n > 1 && <>
    <button className="cg-prev" aria-label="Previous campus photo" onClick={() => move(-1)}><Icon name="chevron-left"/></button>
    <button className="cg-next" aria-label="Next campus photo" onClick={() => move(1)}><Icon name="chevron-right"/></button>
  </>;
  const gestures = {
    onTouchStart(e: React.TouchEvent) {
      suppressClick.current = false;
      origin.current = e.touches.length === 1 ? e.touches[0].clientX : null;
    },
    onTouchEnd(e: React.TouchEvent) {
      const dx = origin.current === null ? 0 : e.changedTouches[0].clientX - origin.current;
      origin.current = null;
      if (Math.abs(dx) > 42 && n > 1) {
        suppressClick.current = true;
        move(dx > 0 ? -1 : 1);
      }
    },
    onKeyDown(e: React.KeyboardEvent) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        move(e.key === "ArrowLeft" ? -1 : 1);
      }
    },
  };
  return <>
    <section className="cg-strip" aria-label="Campus photos" {...gestures}>
      <button className="cg-open" aria-label={"Enlarge " + college.name + " photo " + (active+1) + " / " + n} onClick={(e) => {
        if (!suppressClick.current || e.detail === 0) show(true);
        suppressClick.current = false;
      }} onPointerDown={() => {suppressClick.current = false;}}>
        <img key={current.full} src={current.full} alt={label} onError={() => failed(current)} />
        <span className="cg-expand"><Icon name="expand"/></span>
        <span className="cg-total" aria-live="polite"><Icon name="photos"/>{active+1} / {n}</span>
      </button>
      {controls}
    </section>
    {open && <dialog className="cg-modal" ref={dialog} aria-label="Campus photo viewer"
      onCancel={() => show(false)} onClick={e => { if(e.target === e.currentTarget) show(false); }} {...gestures}>
      <div>
        <header><strong>{college.name}</strong><button autoFocus aria-label="Close photos" onClick={() => show(false)}><Icon name="close"/></button></header>
        <div className="cg-stage">
          <img key={current.full} src={current.full} alt={label} onError={()=>failed(current)} />
          {controls}
        </div>
        <div className="cg-caption">
          <span aria-live="polite">{active + 1} of {n}</span>
          {current.credit && <a href={current.credit} target="_blank" rel="noopener noreferrer">Source · {new URL(current.credit).hostname.replace(/^www\./,"")} <Icon name="external"/></a>}
        </div>
        {n > 1 && <div className="cg-thumbs">
          {photos.map((photo,j)=><button key={photo.full} aria-pressed={active===j} aria-label={"View photo "+(j+1)} onClick={()=>choose(j)}>
            <img src={photo.small} alt=""/>
          </button>)}
        </div>}
      </div>
    </dialog>}
  </>;
}
