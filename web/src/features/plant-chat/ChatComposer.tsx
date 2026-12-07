import { useTranslation } from 'react-i18next';
import { usePreviewUrl } from '../../lib/use-preview-url';
import { Icon } from '../../ui';

/** Photos one message may carry (the server's limit too). */
export const MAX_CHAT_PHOTOS = 3;

function Thumb({ file, onRemove }: { file: File; onRemove: () => void }) {
  const { t } = useTranslation();
  const url = usePreviewUrl(file);
  return (
    <div className="relative h-16 w-16 overflow-hidden rounded-xl bg-surface-container">
      {url && <img src={url} alt="" className="h-full w-full object-cover" />}
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('plantChat.removePhoto')}
        className="absolute right-0.5 top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-surface/90 text-primary"
      >
        <Icon name="close" className="text-[16px]" />
      </button>
    </div>
  );
}

/** The message box: words, up to three photos, Send. */
export function ChatComposer({
  text,
  onText,
  photos,
  onPhotos,
  onSend,
  busy,
}: {
  text: string;
  onText: (text: string) => void;
  photos: File[];
  onPhotos: (photos: File[]) => void;
  onSend: () => void;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const full = photos.length >= MAX_CHAT_PHOTOS;
  const canSend = !busy && (text.trim().length > 0 || photos.length > 0);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSend) onSend();
      }}
    >
      {photos.length > 0 && (
        <div className="flex items-center gap-2">
          {photos.map((file, i) => (
            <Thumb key={`${file.name}-${i}`} file={file} onRemove={() => onPhotos(photos.filter((_, j) => j !== i))} />
          ))}
          {full && <p className="font-label text-xs text-on-surface-variant">{t('plantChat.photoLimit', { count: MAX_CHAT_PHOTOS })}</p>}
        </div>
      )}
      <div className="flex items-end gap-2 rounded-3xl bg-surface-container-low py-1.5 pl-4 pr-1.5">
        <textarea
          aria-label={t('plantChat.placeholder')}
          placeholder={t('plantChat.placeholder')}
          value={text}
          rows={1}
          maxLength={2000}
          disabled={busy}
          onChange={(e) => onText(e.target.value)}
          className="max-h-32 min-h-10 flex-1 resize-none bg-transparent py-2 font-body text-sm text-on-surface outline-none placeholder:text-on-surface-variant/70"
        />
        {!full && (
          <label className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-primary/80 hover:bg-surface-container">
            <Icon name="photo_camera" className="text-[22px]" />
            <input
              type="file"
              accept="image/*"
              multiple
              aria-label={t('plantChat.addPhoto')}
              disabled={busy}
              className="sr-only"
              // Reset so choosing the same file again still counts as a change.
              onClick={(e) => (e.currentTarget.value = '')}
              onChange={(e) => onPhotos([...photos, ...Array.from(e.target.files ?? [])].slice(0, MAX_CHAT_PHOTOS))}
            />
          </label>
        )}
        <button
          type="submit"
          disabled={!canSend}
          aria-label={t('plantChat.send')}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary disabled:opacity-50"
        >
          <Icon name="send" className="text-[20px]" />
        </button>
      </div>
    </form>
  );
}
