import {useCallback, useEffect, useRef, useState} from 'react';
import {Phone} from 'lucide-react';
import {StickyNav} from './components/StickyNav';
import {WhatsAppConfirmModal} from './components/WhatsAppConfirmModal';
import {
  BROCHURE_PAGES,
  COST_BREAKDOWN_ID,
  PHONE_LINK,
} from './data/brochure';
import {useBrochureProgress} from './hooks/useBrochureProgress';
import {useProgressiveReveal} from './hooks/useProgressiveReveal';
import {trackMagEventOnce} from './utils/pixel';

export default function App() {
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const {showViewCharges, showSecondaryActions} = useProgressiveReveal();
  const headerRef = useRef<HTMLElement | null>(null);
  const callNowButtonRef = useRef<HTMLAnchorElement | null>(null);
  const imageRefs = useRef<(HTMLImageElement | null)[]>([]);

  useEffect(() => {
    trackMagEventOnce('MAG_PageView');
  }, []);

  const {beginProgrammaticScroll} = useBrochureProgress({
    imageRefs,
    headerRef,
    callNowButtonRef,
    totalImages: BROCHURE_PAGES.length,
    paused: isConfirmOpen,
  });

  const handleViewCharges = useCallback(() => {
    trackMagEventOnce('MAG_ViewChargesClick');

    const target = document.getElementById(COST_BREAKDOWN_ID);
    if (!target) {
      return;
    }

    beginProgrammaticScroll();

    const headerHeight = headerRef.current
      ? Math.round(headerRef.current.getBoundingClientRect().height)
      : 0;
    const targetTop = Math.max(
      0,
      Math.round(
        target.getBoundingClientRect().top + window.scrollY - headerHeight
      )
    );

    window.scrollTo({
      top: targetTop,
      behavior: 'smooth',
    });
  }, [beginProgrammaticScroll]);

  const handleOpenConfirm = useCallback(() => {
    setIsConfirmOpen(true);
  }, []);

  const handleCloseConfirm = useCallback(() => {
    setIsConfirmOpen(false);
  }, []);

  const handleCallNowClick = useCallback(() => {
    trackMagEventOnce('MAG_CallNow');
  }, []);

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-white">
      <StickyNav
        ref={headerRef}
        showViewCharges={showViewCharges}
        showWhatsApp={showSecondaryActions}
        onViewCharges={handleViewCharges}
        onOpenWhatsAppConfirm={handleOpenConfirm}
      />

      <main className="w-full bg-white">
        <h1 className="sr-only">
          MAG City, Meydan — Upgraded Studio for Rent
        </h1>

        <div
          aria-label="Property Brochure"
          className="flex w-full flex-col gap-[5px] bg-white"
        >
          {BROCHURE_PAGES.map((page, index) => (
            <img
              key={page.number}
              ref={(el) => {
                imageRefs.current[index] = el;
              }}
              id={page.id}
              src={page.src}
              width={page.width}
              height={page.height}
              alt={page.alt}
              loading={index === 0 ? 'eager' : 'lazy'}
              decoding={index === 0 ? 'sync' : 'async'}
              fetchPriority={index === 0 ? 'high' : 'auto'}
              referrerPolicy="no-referrer"
              className="block aspect-[3/2] h-auto w-full scroll-mt-[62px] select-none bg-white sm:scroll-mt-[68px]"
            />
          ))}
        </div>

        {showSecondaryActions && (
          <section
            aria-labelledby="call-now-heading"
            className="w-full animate-[call-now-fade-in_450ms_cubic-bezier(0.16,1,0.3,1)_both] bg-white px-4 py-10 text-center sm:px-6 sm:py-12"
          >
            <div className="mx-auto w-full max-w-2xl">
              <h2
                id="call-now-heading"
                className="text-[24px] font-bold leading-tight tracking-tight text-[#073763] sm:text-[28px]"
              >
                Have Questions Before Viewing?
              </h2>
              <p className="mt-2.5 text-[15px] leading-relaxed text-slate-700 sm:text-[16px]">
                Need clarification on rental charges or property details? Speak
                directly with our team.
              </p>
              <a
                ref={callNowButtonRef}
                href={PHONE_LINK}
                onClick={handleCallNowClick}
                className="mt-6 flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-lg bg-[#59168B] px-6 py-3.5 text-[16px] font-semibold text-white transition-colors duration-150 hover:bg-[#4A1175] active:bg-[#3C0D60] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#59168B] whitespace-nowrap"
              >
                <Phone className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Call Now</span>
              </a>
            </div>
          </section>
        )}
      </main>

      <WhatsAppConfirmModal open={isConfirmOpen} onClose={handleCloseConfirm} />
    </div>
  );
}
