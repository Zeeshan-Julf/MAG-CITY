import {useEffect, useRef} from 'react';
import {X} from 'lucide-react';
import {PHONE_LINK, WHATSAPP_URL} from '../data/brochure';
import {trackMagEventOnce} from '../utils/pixel';
import {isPropertyRejected} from '../utils/rejection';

export type ContactMethod = 'whatsapp' | 'call';

interface WhatsAppConfirmModalProps {
  contactMethod: ContactMethod | null;
  onClose: () => void;
  onReject: () => void;
}

export function WhatsAppConfirmModal({
  contactMethod,
  onClose,
  onReject,
}: WhatsAppConfirmModalProps) {
  const open = contactMethod !== null;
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
      if (!isPropertyRejected()) {
        document.body.style.overflow = prevOverflow;
        previousFocusRef.current?.focus();
      }
    };
  }, [open, onClose]);

  if (!contactMethod) {
    return null;
  }

  const targetHref = contactMethod === 'call' ? PHONE_LINK : WHATSAPP_URL;

  const handleConfirmClick = () => {
    if (contactMethod === 'call') {
      trackMagEventOnce('MAG_CallNow');
    } else {
      trackMagEventOnce('MAG_WhatsAppConfirm');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="contact-confirm-title"
        aria-describedby="contact-confirm-message"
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
          id="contact-confirm-title"
          className="px-7 text-[21px] font-bold leading-snug tracking-tight text-[#073763] sm:text-[22px]"
        >
          Before You Contact Us
        </h2>

        <p
          id="contact-confirm-message"
          className="mt-3.5 text-[15px] leading-relaxed text-slate-700"
        >
          We have only <strong className="font-bold">this studio</strong>{' '}
          available in <strong className="font-bold">Meydan</strong>.
          <br />
          Kindly enquire about{' '}
          <strong className="font-bold">this studio</strong> only.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <a
            ref={confirmRef}
            href={targetHref}
            onClick={handleConfirmClick}
            className="flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#15803D] px-4 py-3 text-[15px] font-semibold text-white transition-colors duration-150 hover:bg-[#166534] active:bg-[#14532D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
          >
            Yes, I&apos;m Interested in This Studio
          </a>

          <button
            type="button"
            onClick={onReject}
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-lg bg-[#B91C1C] px-4 py-3 text-[15px] font-semibold text-white transition-colors duration-150 hover:bg-[#991B1B] active:bg-[#7F1D1D] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
          >
            No, I&apos;m Looking for Something Else
          </button>
        </div>
      </div>
    </div>
  );
}
