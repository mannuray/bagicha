import { useTranslation } from 'react-i18next';
import { usePreviewUrl } from '../../lib/use-preview-url';
import { Icon } from '../../ui';

/** Take or pick one photo; once chosen, the photo itself shows, with Retake and Remove. */
export function PhotoPicker({ photo, onChange }: { photo: File | null; onChange: (file: File | null) => void }) {
  const { t } = useTranslation();
  const preview = usePreviewUrl(photo);
  const input = (
    <input
      id="moment-photo"
      type="file"
      accept="image/*"
      capture="environment"
      className="sr-only"
      // Reset so choosing the same file again still counts as a change.
      onClick={(e) => (e.currentTarget.value = '')}
      onChange={(e) => onChange(e.target.files?.[0] ?? null)}
    />
  );

  if (!photo)
    return (
      <div>
        <label
          htmlFor="moment-photo"
          className="flex h-24 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl border border-outline-variant/15 bg-surface-container-low text-primary/70 transition-colors hover:bg-surface-container"
        >
          <Icon name="add_a_photo" className="text-3xl" />
          <span className="font-label text-sm font-medium">{t('journal.addPhoto')}</span>
        </label>
        {input}
      </div>
    );

  return (
    <div className="relative h-40 w-full overflow-hidden rounded-3xl bg-surface-container-low">
      {preview ? (
        <img src={preview} alt={t('journal.yourPhoto')} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 text-primary/70">
          <Icon name="check_circle" filled className="text-3xl" />
          <span className="font-label text-sm font-medium">{t('journal.photoAdded')}</span>
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 flex justify-end gap-2 bg-gradient-to-t from-black/50 to-transparent p-3">
        <label
          htmlFor="moment-photo"
          className="flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-surface/90 px-4 font-label text-sm font-medium text-primary backdrop-blur"
        >
          <Icon name="photo_camera" className="text-[18px]" />
          {t('journal.retake')}
        </label>
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label={t('journal.removePhoto')}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-surface/90 text-primary backdrop-blur"
        >
          <Icon name="delete" className="text-[20px]" />
        </button>
      </div>
      {input}
    </div>
  );
}
