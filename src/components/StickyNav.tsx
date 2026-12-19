import {forwardRef} from 'react';
import {Receipt} from 'lucide-react';
import {WhatsAppIcon} from './WhatsAppIcon';

interface StickyNavProps {
  onViewCharges: () => void;
  onOpenWhatsAppConfirm: () => void;
}

export const StickyNav = forwardRef<HTMLElement, StickyNavProps>(
  function StickyNav({onViewCharges, onOpenWhatsAppConfirm}, ref) {
    return (
      <header
        ref={ref}
        className="sticky top-0 z-40 w-full bg-white px-3 py-2 shadow-[0_1px_4px_rgba(15,23,42,0.08)] sm:px-4 sm:py-2.5"
      >
        <nav
          aria-label="Primary actions"
          className="mx-auto grid w-full grid-cols-2 gap-2.5 sm:gap-3"
        >
          <button
            type="button"
            onClick={onOpenWhatsAppConfirm}
            className="flex h-[46px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#073763] px-3 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#052B4F] active:bg-[#04223F] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#073763] whitespace-nowrap sm:h-[48px] sm:gap-2 sm:px-5 sm:text-[15px]"
          >
            <WhatsAppIcon className="h-[18px] w-[18px] shrink-0 sm:h-5 sm:w-5" />
            <span>WhatsApp Now</span>
          </button>

          <button
            type="button"
            data-programmatic-nav="true"
            onClick={onViewCharges}
            className="flex h-[46px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#D4A017] px-3 text-[14px] font-semibold text-slate-900 transition-colors duration-150 hover:bg-[#C29112] active:bg-[#B0830F] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B0830F] whitespace-nowrap sm:h-[48px] sm:gap-2 sm:px-5 sm:text-[15px]"
          >
            <Receipt className="h-[18px] w-[18px] shrink-0 sm:h-5 sm:w-5" aria-hidden="true" />
            <span>View Charges</span>
          </button>
        </nav>
      </header>
    );
  }
);
