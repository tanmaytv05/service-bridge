import { useState } from 'react';
import { useLang } from '../i18n/LanguageContext.jsx';

export default function PhotoViewerModal({ src, alt = 'Issue photo', style = {} }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  if (!src) return null;

  return (
    <>
      <div style={{ display: 'grid', gap: 4, justifyItems: 'start' }}>
        <img
          src={src}
          alt={alt}
          onClick={() => setOpen(true)}
          title={t('tapToZoom')}
          style={{
            cursor: 'zoom-in',
            borderRadius: 10,
            border: '1px solid var(--bd)',
            background: '#f3f6f4',
            objectFit: 'contain',
            ...style,
          }}
        />
        <small style={{ color: 'var(--g)', fontWeight: 600, cursor: 'pointer' }} onClick={() => setOpen(true)}>
          {t('tapToZoom')}
        </small>
      </div>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 140,
            background: 'rgba(10, 24, 20, 0.85)',
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              maxWidth: '94vw',
              maxHeight: '90vh',
              background: '#fff',
              borderRadius: 16,
              padding: 12,
              display: 'grid',
              gap: 10,
              boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
            }}
          >
            <img
              src={src}
              alt={alt}
              style={{
                maxWidth: '90vw',
                maxHeight: '78vh',
                width: 'auto',
                height: 'auto',
                objectFit: 'contain',
                borderRadius: 10,
                background: '#f3f6f4',
              }}
            />
            <button type="button" className="btn" style={{ justifySelf: 'end' }} onClick={() => setOpen(false)}>
              {t('close')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
