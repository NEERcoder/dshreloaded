import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "../Icon";

type Props = {
  item: { id: string; title: string };
  saved: boolean;
  onToggleSave: (id: string) => void;
};

/** One bookmark control shared by home, search results and listing feeds. */
export default function SaveButton({ item, saved, onToggleSave }: Props) {
  const [feedback, setFeedback] = useState("");
  const timer = useRef<number>();
  useEffect(() => {
    const clear = () => setFeedback("");
    window.addEventListener("javlin:bookmark-feedback", clear);
    return () => {
      window.clearTimeout(timer.current);
      window.removeEventListener("javlin:bookmark-feedback", clear);
    };
  }, []);
  function toggle() {
    window.dispatchEvent(new Event("javlin:bookmark-feedback"));
    onToggleSave(item.id);
    setFeedback(saved ? "Removed from Saved" : item.id.startsWith("event:") ? "Event saved on this device" : "Saved to your list");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFeedback(""), 1800);
  }
  return (
    <>
      <button type="button" className={`jv-save listing-bookmark${feedback && saved ? " just-saved" : ""}`}
        aria-pressed={saved} aria-label={saved ? `Remove ${item.title} from saved listings` : `Save ${item.title}`}
        data-hint={saved ? "Remove from Saved" : "Save"} onClick={toggle}>
        <Icon name="bookmark" fill={saved ? "currentColor" : "none"} className="h-[18px] w-[18px]" />
      </button>
      {feedback && createPortal(
        <div className="save-feedback" role="status" key={feedback}>
          <Icon name={saved ? "check-circle" : "bookmark"} className="h-5 w-5" /> {feedback}
        </div>, document.body)}
    </>
  );
}
