import {useCallback, useEffect, useRef, useState} from 'react';
import {Phone} from 'lucide-react';
import {RejectedExitScreen} from './components/RejectedExitScreen';
import {StickyNav} from './components/StickyNav';
import {
  type ContactMethod,
  WhatsAppConfirmModal,
} from './components/WhatsAppConfirmModal';
import {BROCHURE_PAGES, COST_BREAKDOWN_ID} from './data/brochure';
import {useBrochureProgress} from './hooks/useBrochureProgress';
import {useProgressiveReveal} from './hooks/useProgressiveReveal';
import {trackMagEventOnce} from './utils/pixel';
import {isPropertyRejected, markPropertyRejected} from './utils/rejection';

export default function App() {
  const [isRejected, setIsRejected] = useState<boolean>(() =>
    isPropertyRejected()
  );
  const [pendingContact, setPendingContact] = useState<ContactMethod | null>(
    null
  );
  const {showViewCharges, showWhatsApp, showCallNow} =
    useProgressiveReveal(isRejected);
  const headerRef = useRef<HTMLElement | null>(null);
  const callNowButtonRef = useRef<HTMLButtonElement | null>(null);
  const imageRefs = useRef<(HTMLImageElement | null)[]>([]);

  useEffect(() => {
    if (isRejected) {
      return;
    }
    trackMagEventOnce('MAG_PageView');
  }, [isRejected]);

  useEffect(() => {
    if (!isRejected) {
      return;
    }

    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    window.scrollTo(0, 0);

    try {
      window.history.replaceState({magRejected: true}, '');
      window.history.pushState({magRejected: true}, '');
    } catch {
      // Ignore history API restrictions.
    }

    const handlePopState = () => {
      try {
        window.history.pushState({magRejected: true}, '');
      } catch {
        // Ignore history API restrictions.
      }
      setIsRejected(true);
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [isRejected]);

  const {beginProgrammaticScroll} = useBrochureProgress({
    imageRefs,
    headerRef,
    callNowButtonRef,
    totalImages: BROCHURE_PAGES.length,
    paused: pendingContact !== null,
    disabled: isRejected,
  });

  const handleViewCharges = useCallback(() => {
    if (isRejected) {
      return;
    }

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
  }, [beginProgrammaticScroll, isRejected]);

  const handleOpenWhatsAppConfirm = useCallback(() => {
    if (isRejected) {
      return;
    }
    setPendingContact('whatsapp');
  }, [isRejected]);

  const handleOpenCallConfirm = useCallback(() => {
    if (isRejected) {
      return;
    }
    setPendingContact('call');
  }, [isRejected]);

  const handleCloseConfirm = useCallback(() => {
    setPendingContact(null);
  }, []);

  const handleRejectProperty = useCallback(() => {
    trackMagEventOnce('Unqualifed_mag');
    markPropertyRejected();
    setPendingContact(null);
    setIsRejected(true);
  }, []);

  if (isRejected) {
    return <RejectedExitScreen />;
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-white">
      <StickyNav
        ref={headerRef}
        showViewCharges={showViewCharges}
        showWhatsApp={showWhatsApp}
        onViewCharges={handleViewCharges}
        onOpenWhatsAppConfirm={handleOpenWhatsAppConfirm}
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

        {showCallNow && (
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
              <button
                ref={callNowButtonRef}
                type="button"
                onClick={handleOpenCallConfirm}
                className="mt-6 flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-lg bg-[#59168B] px-6 py-3.5 text-[16px] font-semibold text-white transition-colors duration-150 hover:bg-[#4A1175] active:bg-[#3C0D60] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#59168B] whitespace-nowrap"
              >
                <Phone className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Call Now</span>
              </button>
            </div>
          </section>
        )}
      </main>

      <WhatsAppConfirmModal
        contactMethod={pendingContact}
        onClose={handleCloseConfirm}
        onReject={handleRejectProperty}
      />
    </div>
  );
}
