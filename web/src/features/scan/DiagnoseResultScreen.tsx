import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate } from 'react-router';
import { Button, Icon, Surface } from '../../ui';
import { useSession } from '../auth';
import type { ChatSeed } from '../plant-chat';
import type { DiagnoseResponse } from './schemas';
import { TaskCard, usePlantTasks } from '../tasks';
import { ResultFrame } from './ResultFrame';
import { useDiagnoseResult } from './useScanResult';
import { useNow } from '../../lib/clock';

export function DiagnoseResultScreen() {
  const now = useNow();
  const { t } = useTranslation();
  const { scan, ...diagnose } = useDiagnoseResult();
  const chatOn = useSession().user?.features.plant_chat ?? false;
  if (!scan) return <Navigate to="/scan" replace />;

  const result = diagnose.data;
  return (
    <ResultFrame title={t('scan.diagnoseTitle')} previewUrl={scan.previewUrl} pending={diagnose.pending} error={diagnose.error} onRetry={diagnose.retry}>
      {result && (
        <div className="space-y-4">
          <div className="text-center">
            <p className="font-label text-xs font-bold uppercase tracking-widest text-secondary">
              {t('scan.severity', { level: t(`scan.levels.${result.diagnosis.severity}`, { defaultValue: result.diagnosis.severity }) })}
            </p>
            <h2 className="font-headline text-xl text-primary">
              {t(`scan.issues.${result.diagnosis.primary_issue}`, { defaultValue: result.diagnosis.primary_issue })}
            </h2>
          </div>
          <Surface className="p-4 font-body text-base text-on-surface">{result.diagnosis.reasoning_summary}</Surface>
          {result.diagnosis.recommended_actions.length > 0 && (
            <Surface className="p-4">
              <p className="mb-2 font-label text-xs font-bold uppercase tracking-widest text-secondary">{t('scan.whatToDo')}</p>
              <ul className="space-y-1 font-body text-sm">
                {result.diagnosis.recommended_actions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </Surface>
          )}
          {result.persisted && scan.plantId && (
            <>
              <p className="flex items-center justify-center gap-2 font-body text-sm text-primary">
                <Icon name="check_circle" filled />
                {t('scan.savedTo', { name: scan.plantName ?? '' })}
              </p>
              {result.task_id && <FollowUp plantId={scan.plantId} taskId={result.task_id} now={now} />}
            </>
          )}
          {chatOn && scan.plantId && <DiscussThis plantId={scan.plantId} diagnosis={result.diagnosis} photoBase64={scan.base64} />}
        </div>
      )}
    </ResultFrame>
  );
}

function FollowUp({ plantId, taskId, now }: { plantId: string; taskId: string; now: Date }) {
  const tasks = usePlantTasks(plantId);
  const task = tasks.data?.items.find((x) => x.id === taskId);
  return task ? <TaskCard task={task} now={now} showPlant={false} /> : null;
}

/** The scan's compressed JPEG as a file, so the chat can send it with the first message. */
function scanPhoto(base64: string): File | undefined {
  try {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    return new File([bytes], 'scan.jpg', { type: 'image/jpeg' });
  } catch {
    return undefined;
  }
}

/** Carries the diagnosis (and its photo) into the plant's chat, ready to send. */
function DiscussThis({ plantId, diagnosis, photoBase64 }: { plantId: string; diagnosis: DiagnoseResponse['diagnosis']; photoBase64: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const discuss = () => {
    const said = t('plantChat.scanSeed', {
      issue: t(`scan.issues.${diagnosis.primary_issue}`, { defaultValue: diagnosis.primary_issue }),
      severity: t('scan.severity', { level: t(`scan.levels.${diagnosis.severity}`, { defaultValue: diagnosis.severity }) }),
    });
    const seed: ChatSeed = {
      text: [said, diagnosis.reasoning_summary, ...diagnosis.recommended_actions].filter(Boolean).join(' '),
      photo: scanPhoto(photoBase64),
    };
    navigate(`/plants/${plantId}/chat`, { state: { seed } });
  };
  return (
    <Button block variant="secondary" onClick={discuss}>
      <Icon name="forum" className="text-[18px]" />
      {t('plantChat.discuss')}
    </Button>
  );
}
