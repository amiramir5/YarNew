import React from 'react';
import { X } from 'lucide-react';
import { useModalA11y } from '../../hooks/useModalA11y';
import {
  MOOD_OPTIONS,
  MOOD_SLOTS,
  getMoodAsset,
  type MoodId,
  type MoodSlot,
} from '../../lib/mood';

interface MoodCheckInModalProps {
  isOpen: boolean;
  slot: MoodSlot | null;
  onSelect: (mood: MoodId) => void;
  onSkip: () => void;
  onClose: () => void;
}

export const MoodCheckInModal: React.FC<MoodCheckInModalProps> = ({
  isOpen,
  slot,
  onSelect,
  onSkip,
  onClose,
}) => {
  const panelRef = useModalA11y<HTMLDivElement>(isOpen, onClose);

  if (!isOpen || !slot) return null;
  const slotInfo = MOOD_SLOTS.find((item) => item.id === slot) || MOOD_SLOTS[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mood-checkin-title"
      className="mood-modal-overlay"
      dir="rtl"
    >
      <div ref={panelRef} tabIndex={-1} className="mood-modal-panel">
        <div className="mood-modal-head">
          <div className="mood-modal-copy">
            <span className="mood-modal-slot">{slotInfo.label}</span>
            <h3 id="mood-checkin-title" className="mood-modal-title">
              {slotInfo.greeting}
            </h3>
            <p className="mood-modal-sub">فقط یکی از این ایموجی‌ها را لمس کن.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="mood-modal-close"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mood-modal-grid" role="group" aria-label="انتخاب حال امروز">
          {MOOD_OPTIONS.map((option, index) => (
            <button
              key={option.id}
              type="button"
              className="mood-choice"
              style={{ '--mood-index': index } as React.CSSProperties}
              onClick={() => onSelect(option.id)}
              aria-label={option.label}
              title={option.label}
            >
              <span className="mood-choice-bubble" aria-hidden="true" />
              <img
                src={getMoodAsset(option.file)}
                alt=""
                width={96}
                height={96}
                draggable={false}
                decoding="async"
              />
            </button>
          ))}
        </div>

        <div className="mood-modal-foot">
          <p className="mood-modal-note">
            این ایموجی‌ها فقط برای این‌اند که هوش مصنوعی حالت را بهتر بفهمد و برنامه را با انرژی‌ات هماهنگ کند.
          </p>
          <button type="button" onClick={onSkip} className="mood-skip-btn">
            بی‌خیال، بعداً
          </button>
        </div>
      </div>
    </div>
  );
};
