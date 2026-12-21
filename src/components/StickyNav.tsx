import {forwardRef} from 'react';
import {Receipt} from 'lucide-react';
import {WhatsAppIcon} from './WhatsAppIcon';

interface StickyNavProps {
  showViewCharges: boolean;
  showWhatsApp: boolean;
  onViewCharges: () => void;
  onOpenWhatsAppConfirm: () => void;
}

export const StickyNav = forwardRef<HTMLElement, StickyNavProps>(
  function StickyNav(
    {showViewCharges, showWhatsApp, onViewCharges, onOpenWhatsAppConfirm},
    ref
  ) {
    return (
      <header
        ref={ref}
        aria-hidden={!showViewCharges}
        className={`fixed left-0 right-0 top-0 z-40 w-full bg-white px-3 py-2 shadow-[0_1px_4px_rgba(15,23,42,0.08)] transition-[translate,opacity] duration-[450ms] ease-[cubic-bezier(0.16,1,0.3,1)] sm:px-4 sm:py-2.5 ${
          showViewCharges
            ? 'translate-y-0 opacity-100 pointer-events-auto'
            : '-translate-y-full opacity-0 pointer-events-none'
        }`}
      >
        <nav
          aria-label="Primary actions"
          className="relative mx-auto h-[46px] w-full overflow-hidden sm:h-[48px]"
        >
          <button
            type="button"
            disabled={!showWhatsApp}
            aria-hidden={!showWhatsApp}
            tabIndex={showWhatsApp ? 0 : -1}
            onClick={onOpenWhatsAppConfirm}
            className={`absolute left-0 top-0 flex h-full w-[calc(50%-5px)] items-center justify-center gap-1.5 rounded-lg bg-[#073763] px-2 text-[13px] font-semibold text-white transition-[translate,opacity,background-color] duration-[450ms] ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#052B4F] active:bg-[#04223F] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#073763] whitespace-nowrap min-[370px]:px-3 min-[370px]:text-[14px] sm:w-[calc(50%-6px)] sm:gap-2 sm:px-5 sm:text-[15px] ${
              showWhatsApp
                ? 'translate-x-0 cursor-pointer opacity-100 pointer-events-auto'
                : '-translate-x-[calc(100%+10px)] cursor-default opacity-0 pointer-events-none sm:-translate-x-[calc(100%+12px)]'
            }`}
          >
            <WhatsAppIcon className="h-[18px] w-[18px] shrink-0 sm:h-5 sm:w-5" />
            <span>WhatsApp Now</span>
          </button>

          <button
            type="button"
            data-programmatic-nav="true"
            disabled={!showViewCharges}
            aria-hidden={!showViewCharges}
            tabIndex={showViewCharges ? 0 : -1}
            onClick={onViewCharges}
            className={`absolute right-0 top-0 flex h-full items-center justify-center gap-1.5 rounded-lg bg-[#D4A017] px-2 text-[13px] font-semibold text-slate-900 transition-[width,background-color] duration-[450ms] ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#C29112] active:bg-[#B0830F] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B0830F] whitespace-nowrap min-[370px]:px-3 min-[370px]:text-[14px] sm:gap-2 sm:px-5 sm:text-[15px] ${
              showViewCharges ? 'cursor-pointer' : 'cursor-default pointer-events-none'
            } ${
              showWhatsApp ? 'w-[calc(50%-5px)] sm:w-[calc(50%-6px)]' : 'w-full'
            }`}
          >
            <Receipt
              className="h-[18px] w-[18px] shrink-0 sm:h-5 sm:w-5"
              aria-hidden="true"
            />
            <span>View Charges</span>
          </button>
        </nav>
      </header>
    );
  }
);
