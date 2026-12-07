import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { shortDate } from '../../lib/format';
import { Icon } from '../../ui';
import { usePlantChats } from './api';

/**
 * The plant page's way into plant chat: Ask about this plant (continuing the
 * latest chat) and the past chats, newest first. An ended plant keeps its chats
 * readable but offers no new ones. Shown only to gardeners with plant chat.
 */
export function PlantChatsSection({ plantId, ended }: { plantId: string; ended: boolean }) {
  const { t, i18n } = useTranslation();
  const chats = usePlantChats(plantId);
  const items = chats.data?.items ?? [];
  const latest = items[0];
  // Wait for the list, so a quick tap continues the latest chat instead of starting another.
  if (chats.isPending || (ended && items.length === 0)) return null;

  return (
    <section aria-label={t('plantChat.section')} className="flex flex-col gap-2">
      {!ended && (
        <Link
          to={latest ? `/plants/${plantId}/chat/${latest.id}` : `/plants/${plantId}/chat`}
          className="flex min-h-12 items-center gap-3 rounded-2xl bg-surface-container-low px-4 py-3 text-primary"
        >
          <Icon name="forum" className="text-[22px]" />
          <span className="flex-1 font-label text-sm font-bold">{t('plantChat.ask')}</span>
          <Icon name="chevron_right" className="text-[20px] text-outline" />
        </Link>
      )}
      {items.length > 0 && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <h2 className="font-label text-[11px] font-bold uppercase tracking-widest text-on-surface-variant">{t('plantChat.past')}</h2>
            {!ended && (
              <Link to={`/plants/${plantId}/chat`} className="inline-flex min-h-8 items-center font-label text-xs font-bold text-secondary">
                {t('plantChat.newChat')}
              </Link>
            )}
          </div>
          <ul className="flex flex-col">
            {items.map((c) => (
              <li key={c.id}>
                <Link to={`/plants/${plantId}/chat/${c.id}`} className="flex min-h-11 items-center gap-3 py-1.5">
                  <span className="w-14 shrink-0 font-label text-xs text-on-surface-variant">{shortDate(c.updated_at, i18n.language)}</span>
                  <span className="min-w-0 flex-1 truncate font-body text-sm text-on-surface">{c.first_text || t('plantChat.photoOnly')}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
