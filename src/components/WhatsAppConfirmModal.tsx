import {useEffect, useRef} from 'react';
import {Check, X} from 'lucide-react';
import {WHATSAPP_URL} from '../data/brochure';
import {trackMagEventOnce} from '../utils/pixel';

interface WhatsAppConfirmModalProps {
  open: boolean;
  onClose: () => void;
}

export function WhatsAppConfirmModal({
  open,
  onClose,
}: WhatsAppConfirmModalProps) {
  const confirmRef = useRef<HTMLAnchorElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.requestAnimationFrame(() => {
      confirmRef.current?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const handleConfirmClick = () => {
    trackMagEventOnce('MAG_QualifiedIntent');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="whatsapp-confirm-title"
        aria-describedby="whatsapp-confirm-message whatsapp-confirm-note"
        className="relative w-full max-w-[420px] rounded-xl bg-white p-6 text-center shadow-2xl sm:p-7"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close confirmation dialog"
          className="absolute right-3.5 top-3.5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#073763]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <h2
          id="whatsapp-confirm-title"
          className="px-7 text-[21px] font-bold leading-snug tracking-tight text-[#073763] sm:text-[22px]"
        >
          Before You Continue
        </h2>

        <p
          id="whatsapp-confirm-message"
          className="mt-3 text-[15px] leading-relaxed text-slate-700"
        >
          Please confirm that you&apos;re familiar with the property photos,
          rental charges, area and location.
        </p>

        <p
          id="whatsapp-confirm-note"
          className="mt-2.5 text-[15px] font-semibold leading-relaxed text-slate-900"
        >
          This is currently our only available studio in Meydan.
        </p>

        <a
          ref={confirmRef}
          href={WHATSAPP_URL}
          onClick={handleConfirmClick}
          className="mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-[#15803D] px-4 py-3 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#166534] active:bg-[#14532D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] sm:px-5 sm:text-[15px]"
        >
          <Check className="h-5 w-5 shrink-0 stroke-[2.5]" aria-hidden="true" />
          <span>Yes, I&apos;m Interested in This Studio</span>
        </a>
      </div>
    </div>
  );
}
