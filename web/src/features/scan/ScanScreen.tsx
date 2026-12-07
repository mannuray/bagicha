import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { messageFor } from '../../lib/error-messages';
import { shortDate } from '../../lib/format';
import { usePreviewUrl } from '../../lib/use-preview-url';
import { Button, ErrorState, Icon, Screen, cx, formSubmit } from '../../ui';
import { plantName, type Plant } from '../plants';
import { useRecentDiagnoses } from './api';
import { useStartScan } from './useStartScan';

/** Stitch "Scan – 3 options", option 1 (viewfinder) with option 3's recent diagnoses. */
export function ScanScreen() {
  const { t } = useTranslation();
  const { plants, mode, setMode, plantId, setPlantId, note, setNote, photo, setPhoto, problem, needTree, setNeedTree, busy, submit } = useStartScan();

  return (
    <Screen nav>
      <header className="px-4 pb-3 pt-3">
        <p className="font-label text-xs font-bold uppercase tracking-widest text-secondary">{t('scan.kicker')}</p>
        <h1 className="font-headline text-xl text-primary">{t('scan.title')}</h1>
      </header>
      <form onSubmit={formSubmit(submit)} className="space-y-3 px-4" noValidate>
        <div className="grid grid-cols-2 gap-1 rounded-full bg-surface-container-low p-1">
          {(['diagnose', 'identify'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={cx(
                'min-h-10 rounded-full px-3 font-label text-sm font-semibold transition-colors',
                mode === m ? 'bg-primary text-on-primary' : 'text-primary/70',
              )}
            >
              {t(`scan.mode.${m}`)}
            </button>
          ))}
        </div>

        {mode === 'diagnose' && (
          <div className="space-y-1.5">
            <PlantChips
              plants={plants.data ?? []}
              value={plantId}
              onChange={(id) => {
                setPlantId(id);
                setNeedTree(false);
              }}
            />
            {needTree && <p className="font-body text-sm text-error">{t('scan.needTree')}</p>}
            {plants.isError && <ErrorState error={plants.error} onRetry={() => void plants.refetch()} />}
          </div>
        )}

        <Viewfinder photo={photo} onChange={setPhoto} />

        {mode === 'diagnose' && (
          <div>
            <label htmlFor="scan-note" className="sr-only">
              {t('scan.note')}
            </label>
            <input
              id="scan-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('scan.notePlaceholder')}
              className="ghost-border min-h-11 w-full rounded-full bg-surface-container px-4 font-body text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        )}

        {problem !== null && (
          <p role="alert" className="rounded-xl bg-error-container px-4 py-3 font-body text-sm text-on-error-container">
            {messageFor(problem, t)}
          </p>
        )}
        <Button type="submit" block busy={busy} disabled={!photo}>
          {t(`scan.submit.${mode}`)}
        </Button>
      </form>
      <RecentDiagnoses plants={plants.data ?? []} />
    </Screen>
  );
}

/** Which plant the diagnosis is for: one tap on a chip, scrolling sideways for a big garden. */
function PlantChips({ plants, value, onChange }: { plants: Plant[]; value: string; onChange: (id: string) => void }) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={t('scan.whichPlant')} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none]">
      {plants.map((p) => (
        <button
          key={p.id}
          type="button"
          role="radio"
          aria-checked={value === p.id}
          onClick={() => onChange(p.id)}
          className={cx(
            'min-h-10 shrink-0 rounded-full px-4 font-label text-sm font-medium transition-colors',
            value === p.id ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-primary/80',
          )}
        >
          {plantName(p)}
        </button>
      ))}
    </div>
  );
}

/** The photo card: an empty viewfinder that opens the camera, then the photo itself with Retake. */
function Viewfinder({ photo, onChange }: { photo: File | null; onChange: (file: File | null) => void }) {
  const { t } = useTranslation();
  const preview = usePreviewUrl(photo);
  return (
    <div className="relative h-52 w-full overflow-hidden rounded-2xl bg-surface-container-low">
      {photo ? (
        <>
          {preview ? (
            <img src={preview} alt={t('scan.yourPhoto')} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center gap-2 text-primary/70">
              <Icon name="check_circle" filled />
              <span className="font-label text-sm font-medium">{t('scan.photoAdded')}</span>
            </div>
          )}
          <label
            htmlFor="scan-photo"
            className="absolute right-3 top-3 flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-surface/90 px-3 font-label text-sm font-medium text-primary backdrop-blur"
          >
            <Icon name="refresh" className="text-[18px]" />
            {t('scan.retake')}
          </label>
        </>
      ) : (
        <label htmlFor="scan-photo" className="flex h-full cursor-pointer flex-col items-center justify-center gap-2 text-primary">
          <Corners />
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-on-primary shadow-lg">
            <Icon name="photo_camera" filled />
          </span>
          <span className="font-label text-sm font-bold">{t('scan.takePhoto')}</span>
          <span className="font-body text-xs text-on-surface-variant">{t('scan.tip')}</span>
        </label>
      )}
      <input
        id="scan-photo"
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onClick={(e) => (e.currentTarget.value = '')}
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
      />
    </div>
  );
}

/** The four viewfinder corner marks. */
function Corners() {
  const mark = 'absolute h-6 w-6 border-primary/30';
  return (
    <span aria-hidden>
      <span className={cx(mark, 'left-4 top-4 rounded-tl-lg border-l-2 border-t-2')} />
      <span className={cx(mark, 'right-4 top-4 rounded-tr-lg border-r-2 border-t-2')} />
      <span className={cx(mark, 'bottom-4 left-4 rounded-bl-lg border-b-2 border-l-2')} />
      <span className={cx(mark, 'bottom-4 right-4 rounded-br-lg border-b-2 border-r-2')} />
    </span>
  );
}

/** The last few diagnoses, each opening that plant's story. Hidden when there are none or the server can't list them. */
function RecentDiagnoses({ plants }: { plants: Plant[] }) {
  const { t, i18n } = useTranslation();
  const recent = useRecentDiagnoses();
  const items = (recent.data?.items ?? []).flatMap((o) => (o.plant_id ? [{ ...o, plant_id: o.plant_id }] : []));
  if (items.length === 0) return null;
  const nameOf = (id: string) => {
    const p = plants.find((x) => x.id === id);
    return p ? plantName(p) : null;
  };
  return (
    <section aria-labelledby="recent-diagnoses" className="mt-4 px-4 pb-2">
      <h2 id="recent-diagnoses" className="mb-2 font-headline text-sm font-bold text-primary">
        {t('scan.recent')}
      </h2>
      <ul aria-labelledby="recent-diagnoses" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {items.map((o) => (
          <li key={o.id} className="shrink-0">
            <Link
              to={`/plants/${o.plant_id}`}
              className="flex min-w-[9.5rem] flex-col rounded-xl bg-surface-container-low px-3 py-2"
            >
              <span className="font-body text-sm font-bold text-primary">{nameOf(o.plant_id) ?? t('scan.aPlant')}</span>
              <span className="font-label text-xs text-secondary">{t(`scan.issues.${o.primary_issue}`, { defaultValue: o.primary_issue })}</span>
              <span className="font-label text-[11px] text-on-surface-variant">{shortDate(o.event_at, i18n.language)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
