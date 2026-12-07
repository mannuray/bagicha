import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useNow } from '../../lib/clock';
import { messageFor } from '../../lib/error-messages';
import { ErrorState, LoadingState, Screen, TopBar, cx } from '../../ui';
import { plantName, usePlant } from '../plants';
import { usePhotoUpload } from '../journal';
import { useAcceptProposal, useDismissProposal, usePlantChat, useSendChatMessage } from './api';
import { ChatComposer } from './ChatComposer';
import { ProposalCard } from './ProposalCard';
import type { ChatTurn, PlantChat, Proposal } from './schemas';

/** What another screen may hand the chat to start from (Scan's "Discuss this"). */
export interface ChatSeed {
  text: string;
  photo?: File;
}

function seedFrom(state: unknown): ChatSeed | null {
  const seed = (state as { seed?: unknown } | null)?.seed as Partial<ChatSeed> | undefined;
  if (!seed || typeof seed.text !== 'string') return null;
  return { text: seed.text, photo: seed.photo instanceof File ? seed.photo : undefined };
}

function Bubble({ role, children }: { role: ChatTurn['role']; children: React.ReactNode }) {
  return (
    <div
      className={cx(
        'flex max-w-[85%] flex-col gap-2 rounded-3xl p-3',
        role === 'user' ? 'self-end rounded-br-md bg-primary text-on-primary' : 'self-start rounded-bl-md bg-surface-container-lowest text-on-surface shadow-sm',
      )}
    >
      {children}
    </div>
  );
}

function Turn({ turn, cards }: { turn: ChatTurn; cards: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <Bubble role={turn.role}>
      {turn.photos.length > 0 && (
        <div className={cx('grid gap-1.5', turn.photos.length > 1 && 'grid-cols-2')}>
          {turn.photos.map((p) => (
            <img key={p.key} src={p.url} alt={t('plantChat.yourPhoto')} className="max-h-56 w-full rounded-2xl object-cover" />
          ))}
        </div>
      )}
      {turn.text && <p className="whitespace-pre-wrap font-body text-sm leading-relaxed">{turn.text}</p>}
      {cards}
    </Bubble>
  );
}

/**
 * The chat thread: turns, the cards under the reply that suggested them, and
 * the composer. Without a chat id it starts a new chat and then moves to its address.
 */
export function PlantChatScreen() {
  const { id: plantId = '', chatId } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const now = useNow();
  const plant = usePlant(plantId);
  const chat = usePlantChat(chatId);
  const send = useSendChatMessage(plantId);
  const accept = useAcceptProposal(chatId ?? '');
  const dismiss = useDismissProposal(chatId ?? '');
  const photoUpload = usePhotoUpload('chat');

  const [seed] = useState(() => seedFrom(location.state));
  const [text, setText] = useState(seed?.text ?? '');
  const [photos, setPhotos] = useState<File[]>(seed?.photo ? [seed.photo] : []);
  const [sending, setSending] = useState<{ text: string } | null>(null);
  const [problem, setProblem] = useState<unknown>(null);
  // Photos already uploaded for this draft: sending again after a failure reuses them.
  const uploaded = useRef(new Map<File, string>());
  const end = useRef<HTMLDivElement>(null);

  const view: PlantChat | undefined = chat.data;
  const turnCount = view?.turns.length ?? 0;
  useEffect(() => end.current?.scrollIntoView?.({ block: 'end' }), [turnCount, sending]);

  const submit = async () => {
    if (sending) return;
    setProblem(null);
    setSending({ text: text.trim() });
    try {
      const photoKeys: string[] = [];
      for (const file of photos) {
        if (!uploaded.current.has(file)) uploaded.current.set(file, await photoUpload.upload(file));
        photoKeys.push(uploaded.current.get(file) as string);
      }
      const result = await send.mutateAsync({ chatId, text: text.trim(), photoKeys });
      setText('');
      setPhotos([]);
      uploaded.current.clear();
      if (!chatId) navigate(`/plants/${plantId}/chat/${result.id}`, { replace: true });
    } catch (err) {
      setProblem(err);
    } finally {
      setSending(null);
    }
  };

  const decide = (action: Promise<unknown>) => {
    setProblem(null);
    action.catch(setProblem);
  };

  const cardsFor = (turnId: string) => {
    const cards = view?.proposals.filter((p) => p.turn_id === turnId) ?? [];
    if (cards.length === 0) return null;
    const photoUrls = new Map(view?.turns.flatMap((t) => t.photos.map((p) => [p.key, p.url] as const)) ?? []);
    const busyId = accept.isPending ? accept.variables?.proposalId : dismiss.isPending ? dismiss.variables : null;
    return (
      <div className="flex flex-col gap-2">
        {cards.map((card: Proposal) => (
          <ProposalCard
            key={card.id}
            card={card}
            readOnly={view?.read_only ?? false}
            now={now}
            busy={busyId === card.id}
            photoUrl={card.kind === 'STORY_ENTRY' && card.payload.photo_key ? photoUrls.get(card.payload.photo_key) : undefined}
            onAccept={(edits) => decide(accept.mutateAsync({ proposalId: card.id, edits }))}
            onDismiss={() => decide(dismiss.mutateAsync(card.id))}
          />
        ))}
      </div>
    );
  };

  const readOnly = view?.read_only ?? false;

  return (
    <Screen>
      <div className="flex h-dvh flex-col">
        <TopBar title={plant.data ? plantName(plant.data) : undefined} />
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
          {chatId && chat.isPending && <LoadingState />}
          {chat.isError && <ErrorState error={chat.error} onRetry={() => void chat.refetch()} />}
          {view?.turns.map((turn) => (
            <Turn key={turn.id} turn={turn} cards={turn.role === 'assistant' ? cardsFor(turn.id) : null} />
          ))}
          {!chatId && !sending && <p className="py-6 text-center font-body text-sm text-on-surface-variant">{t('plantChat.empty')}</p>}
          {sending && (
            <>
              {sending.text && (
                <Bubble role="user">
                  <p className="whitespace-pre-wrap font-body text-sm leading-relaxed">{sending.text}</p>
                </Bubble>
              )}
              <p className="self-start rounded-full bg-surface-container-lowest px-3 py-1.5 font-body text-xs italic text-on-surface-variant">{t('plantChat.thinking')}</p>
            </>
          )}
          <div ref={end} />
        </div>
        <div className="flex flex-col gap-1.5 border-t border-outline-variant/15 bg-surface px-4 pb-3 pt-2">
          {problem !== null && (
            <p role="alert" className="rounded-xl bg-error-container px-3 py-2 font-body text-xs text-on-error-container">
              {messageFor(problem, t)}
            </p>
          )}
          {readOnly ? (
            <p className="py-2 text-center font-body text-sm text-on-surface-variant">{t('plantChat.readOnly')}</p>
          ) : (
            <ChatComposer text={text} onText={setText} photos={photos} onPhotos={setPhotos} onSend={() => void submit()} busy={sending !== null} />
          )}
          <p className="text-center font-label text-[11px] text-on-surface-variant">{t('plantChat.disclaimer')}</p>
        </div>
      </div>
    </Screen>
  );
}
