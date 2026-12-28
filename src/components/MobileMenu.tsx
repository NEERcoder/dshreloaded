import DialogLayer from "./DialogLayer";
import Icon from "./Icon";
import BrandMark from "./BrandMark";
import { SidebarContent } from "./HomeSidebar";
import CollegeSearch from "./CollegeSearch";

type MobileMenuProps = {
  open: boolean;
  onClose: () => void;
};

/**
 * The phone drawer. It renders the exact same SidebarContent as the desktop
 * rail — primary nav, Pulse News, bottom-anchored Dashboard — so the two
 * cannot drift, and it adds no mobile-only destinations of its own.
 */
export default function MobileMenu({ open, onClose }: MobileMenuProps) {
  if (!open) return null;

  return (
    <DialogLayer label="Navigation menu" dismiss={onClose}>
      <div className="absolute inset-0 bg-ink-900/30" onClick={onClose}/>
      <div className="drawer-scroll absolute top-0 left-0 flex h-full w-[86%] max-w-[320px] flex-col border-r border-surface-border bg-white shadow-lift">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-surface-border px-4">
          <BrandMark className="h-8 w-auto" />
          <button
            onClick={onClose}
            aria-label="Close menu"
            className="-mr-2 flex min-h-[44px] min-w-[44px] items-center justify-center text-ink-700 hover:text-brand-blue active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue rounded-xl"
          >
            <Icon name="close" className="h-6 w-6" />
          </button>
        </div>

        <div className="shrink-0 px-4 pt-3">
          <CollegeSearch />
        </div>

        <div className="flex flex-1 flex-col gap-2 px-4 py-3">
          <SidebarContent onNavigate={onClose} />
        </div>
      </div>
    </DialogLayer>
  );
}
