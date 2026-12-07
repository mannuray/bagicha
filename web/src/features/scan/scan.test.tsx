import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok, pagedResponse, pageOf, plantRecord, taskRecord } from '../../test/fixtures';
import { API, server } from '../../test/msw/server';
import { renderWithApp, testUser } from '../../test/render';
import { ImageCompressorProvider, type ImageCompressor } from '../journal';
import { DiagnoseResultScreen, IdentifyResultScreen, ScanScreen, ScanStateProvider } from '.';
import { useScanState } from './scan-state';

function Away() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => void navigate(-1)}>
      go back
    </button>
  );
}

function LeaveButton() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => void navigate('/away')}>
      leave
    </button>
  );
}

function ScanProbe() {
  const { scan } = useScanState();
  return <p data-testid="probe">{scan ? 'has-scan' : 'no-scan'}</p>;
}

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

function SeedProbe() {
  const l = useLocation();
  const seed = (l.state as { seed?: { text: string; photo?: File } } | null)?.seed;
  return (
    <>
      <p data-testid="where">{l.pathname}</p>
      <p data-testid="seed">{seed?.text}</p>
      <p data-testid="seed-photo">{seed?.photo instanceof File ? `${seed.photo.type} ${seed.photo.size}` : 'none'}</p>
    </>
  );
}
const compressor: ImageCompressor = {
  compress: vi.fn(() => Promise.resolve({ blob: new Blob(['j']), base64: 'QUJD', width: 10, height: 10 })),
};

const tree = (
  <ImageCompressorProvider value={compressor}>
    <ScanStateProvider>
      <Routes>
        <Route path="/scan" element={<ScanScreen />} />
        <Route path="/scan/identify" element={<IdentifyResultScreen />} />
        <Route path="/scan/diagnose" element={<DiagnoseResultScreen />} />
        <Route path="/plants/new" element={<Where />} />
        <Route path="/plants/:id/chat" element={<SeedProbe />} />
      </Routes>
    </ScanStateProvider>
  </ImageCompressorProvider>
);

const diagnosis = {
  primary_issue: 'PEST', severity: 'MEDIUM', confidence: 'high', reasoning_summary: 'Mealybugs on new flush.',
  recommended_actions: ['Spray neem oil in the evening'], symptoms: ['White clusters'], follow_up_days: 3,
  secondary_issues: [], needs_follow_up: true, related_event_type: 'PEST_DIAGNOSIS',
};

function plants() {
  server.use(http.get(`${API}/ledger/plants`, () => HttpResponse.json(pageOf([plantRecord()]))));
}

async function pickPhoto() {
  await userEvent.upload(screen.getByLabelText(/take or choose a photo/i), new File(['x'], 'leaf.jpg', { type: 'image/jpeg' }));
}

const outcome = (over: object = {}) => ({ id: 'o1', plant_id: 'p1', primary_issue: 'DISEASE', severity: 'HIGH', event_at: '2026-12-03T05:00:00.000Z', ...over });

function recent(items: object[] | 'missing') {
  server.use(
    http.get(`${API}/diagnosis/outcomes`, () =>
      items === 'missing' ? HttpResponse.json(fail('NOT_FOUND', 'Not found'), { status: 404 }) : HttpResponse.json(ok({ items })),
    ),
  );
}

describe('scan', () => {
  beforeEach(() => recent([]));

  it('diagnoses a chosen tree, saves it there and shows the follow-up task', async () => {
    plants();
    let body: Record<string, unknown> | undefined;
    server.use(
      http.post(`${API}/vision/diagnose`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(ok({ diagnosis, persisted: true, session_id: 's', outcome_id: 'o', log_ids: ['l'], task_id: 't9' }), { status: 201 });
      }),
      http.get(`${API}/ledger/plants/p1/tasks`, () =>
        HttpResponse.json(pageOf([taskRecord({ id: 't9', title: 'Spray neem oil in the evening', source: 'AI_DIAGNOSIS' })])),
      ),
    );
    renderWithApp(tree, { route: '/scan' });
    await userEvent.click(screen.getByRole('button', { name: /what's wrong/i }));
    await userEvent.click(await screen.findByRole('radio', { name: 'Aam' }));
    await userEvent.type(screen.getByLabelText(/anything to add/i), 'leaves curling');
    await pickPhoto();
    await userEvent.click(screen.getByRole('button', { name: /diagnose/i }));
    expect(await screen.findByRole('heading', { name: /pest/i })).toBeInTheDocument();
    expect(screen.getByText(/saved to aam/i)).toBeInTheDocument();
    expect(await screen.findByRole('article', { name: /spray neem oil/i })).toBeInTheDocument();
    expect(body).toEqual({ image_base64: 'QUJD', plant_id: 'p1', note: 'leaves curling' });
  });

  describe('discuss this', () => {
    async function diagnoseAam(user = testUser({ features: { plant_chat: true } })) {
      plants();
      server.use(
        http.post(`${API}/vision/diagnose`, () =>
          HttpResponse.json(ok({ diagnosis, persisted: true, session_id: 's', outcome_id: 'o', log_ids: ['l'], task_id: null }), { status: 201 }),
        ),
      );
      renderWithApp(tree, { route: '/scan', user });
      await userEvent.click(screen.getByRole('button', { name: /what's wrong/i }));
      await userEvent.click(await screen.findByRole('radio', { name: 'Aam' }));
      await pickPhoto();
      await userEvent.click(screen.getByRole('button', { name: /diagnose/i }));
      await screen.findByRole('heading', { name: /pest/i });
    }

    it('opens the plant’s chat with the diagnosis and the scan photo ready to send', async () => {
      await diagnoseAam();
      await userEvent.click(screen.getByRole('button', { name: /discuss this/i }));
      expect(screen.getByTestId('where')).toHaveTextContent('/plants/p1/chat');
      expect(screen.getByTestId('seed')).toHaveTextContent('Scan said: Pest, Medium severity. Mealybugs on new flush. Spray neem oil in the evening');
      // The scan's compressed photo ("ABC") goes with the first message.
      expect(screen.getByTestId('seed-photo')).toHaveTextContent('image/jpeg 3');
    });

    it('is not offered without plant chat', async () => {
      await diagnoseAam(testUser());
      expect(screen.queryByRole('button', { name: /discuss this/i })).not.toBeInTheDocument();
    });
  });

  it('identify offers "Add as a plant" with the name prefilled', async () => {
    plants();
    server.use(
      http.post(`${API}/vision/identify`, () =>
        HttpResponse.json(ok({ common_name: 'Mango', scientific_name: 'Mangifera indica', description: 'A fruit tree.' }), { status: 201 }),
      ),
    );
    renderWithApp(tree, { route: '/scan' });
    await userEvent.click(screen.getByRole('button', { name: /what is this/i }));
    await pickPhoto();
    await userEvent.click(screen.getByRole('button', { name: /identify/i }));
    expect(await screen.findByRole('heading', { name: 'Mango' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: /add as a plant/i }));
    expect(screen.getByTestId('where')).toHaveTextContent('/plants/new?prefill=Mango');
  });

  it.each([
    ['AI_NOT_CONFIGURED', /isn't available/i],
    ['AI_PROVIDER_ERROR', /busy/i],
    ['AI_RESPONSE_INVALID', /couldn't read that photo/i],
    ['RATE_LIMITED', /too many attempts/i],
  ])('%s shows a specific message and retries with the same photo (Review Focus #3)', async (code, message) => {
    plants();
    const bodies: unknown[] = [];
    let first = true;
    server.use(
      http.post(`${API}/vision/diagnose`, async ({ request }) => {
        bodies.push(await request.json());
        if (first) {
          first = false;
          return HttpResponse.json(fail(code), { status: code === 'RATE_LIMITED' ? 429 : 502 });
        }
        return HttpResponse.json(ok({ diagnosis, persisted: true, task_id: null }), { status: 201 });
      }),
      http.get(`${API}/ledger/plants/p1/tasks`, () => HttpResponse.json(pageOf([]))),
    );
    renderWithApp(tree, { route: '/scan' });
    await userEvent.click(screen.getByRole('button', { name: /what's wrong/i }));
    await userEvent.click(await screen.findByRole('radio', { name: 'Aam' }));
    await pickPhoto();
    await userEvent.click(screen.getByRole('button', { name: /diagnose/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('heading', { name: /pest/i })).toBeInTheDocument();
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toEqual(bodies[0]);
    expect(compressor.compress).toHaveBeenCalledTimes(1);
  });

  it('a double tap on Diagnose sends one request (Review Focus #5)', async () => {
    plants();
    let calls = 0;
    server.use(
      http.post(`${API}/vision/diagnose`, async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 30));
        return HttpResponse.json(ok({ diagnosis, persisted: true, task_id: null }), { status: 201 });
      }),
      http.get(`${API}/ledger/plants/p1/tasks`, () => HttpResponse.json(pageOf([]))),
    );
    renderWithApp(tree, { route: '/scan' });
    await userEvent.click(screen.getByRole('button', { name: /what's wrong/i }));
    await userEvent.click(await screen.findByRole('radio', { name: 'Aam' }));
    await pickPhoto();
    await userEvent.dblClick(screen.getByRole('button', { name: /diagnose/i }));
    await screen.findByRole('heading', { name: /pest/i });
    await waitFor(() => expect(calls).toBe(1));
  });

  it('needs a tree before diagnosing', async () => {
    plants();
    renderWithApp(tree, { route: '/scan' });
    await userEvent.click(screen.getByRole('button', { name: /what's wrong/i }));
    await pickPhoto();
    await userEvent.click(screen.getByRole('button', { name: /diagnose/i }));
    expect(screen.getByText(/choose which tree/i)).toBeInTheDocument();
  });

  it('lists every tree in the picker, beyond the first page', async () => {
    const all = Array.from({ length: 45 }, (_, i) => plantRecord({ id: `p${i}`, name: `Tree ${i}` }));
    server.use(http.get(`${API}/ledger/plants`, ({ request }) => HttpResponse.json(pagedResponse(request, all))));
    renderWithApp(tree, { route: '/scan' });
    expect(await screen.findByRole('radio', { name: 'Tree 44' })).toBeInTheDocument();
  });

  it('says so when the tree list cannot load, with a retry', async () => {
    server.use(http.get(`${API}/ledger/plants`, () => HttpResponse.json(fail('X'), { status: 500 })));
    renderWithApp(tree, { route: '/scan' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });

  it('coming back to a result shows it again without re-sending the scan', async () => {
    plants();
    let calls = 0;
    server.use(
      http.post(`${API}/vision/diagnose`, () => {
        calls += 1;
        return HttpResponse.json(ok({ diagnosis, persisted: true, task_id: null }), { status: 201 });
      }),
      http.get(`${API}/ledger/plants/p1/tasks`, () => HttpResponse.json(pageOf([]))),
    );
    renderWithApp(
      <ImageCompressorProvider value={compressor}>
        <ScanStateProvider>
          <LeaveButton />
          <Routes>
            <Route path="/scan" element={<ScanScreen />} />
            <Route path="/scan/diagnose" element={<DiagnoseResultScreen />} />
            <Route path="/away" element={<Away />} />
          </Routes>
        </ScanStateProvider>
      </ImageCompressorProvider>,
      { route: '/scan' },
    );
    await screen.findByRole('radio', { name: 'Aam' });
    await userEvent.click(screen.getByRole('radio', { name: 'Aam' }));
    await pickPhoto();
    await userEvent.click(screen.getByRole('button', { name: /diagnose/i }));
    await screen.findByRole('heading', { name: /pest/i });
    await userEvent.click(screen.getByRole('button', { name: 'leave' }));
    await userEvent.click(await screen.findByRole('button', { name: 'go back' }));
    expect(await screen.findByRole('heading', { name: /pest/i })).toBeInTheDocument();
    expect(calls).toBe(1);
  });

  it('a diagnosis retried after leaving and coming back keeps its Idempotency-Key', async () => {
    plants();
    const keys: (string | null)[] = [];
    server.use(
      http.post(`${API}/vision/diagnose`, ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'));
        return keys.length === 1
          ? HttpResponse.json(fail('AI_UNAVAILABLE'), { status: 502 })
          : HttpResponse.json(ok({ diagnosis, persisted: true, task_id: null }), { status: 201 });
      }),
      http.get(`${API}/ledger/plants/p1/tasks`, () => HttpResponse.json(pageOf([]))),
    );
    renderWithApp(
      <ImageCompressorProvider value={compressor}>
        <ScanStateProvider>
          <LeaveButton />
          <Routes>
            <Route path="/scan" element={<ScanScreen />} />
            <Route path="/scan/diagnose" element={<DiagnoseResultScreen />} />
            <Route path="/away" element={<Away />} />
          </Routes>
        </ScanStateProvider>
      </ImageCompressorProvider>,
      { route: '/scan' },
    );
    await screen.findByRole('radio', { name: 'Aam' });
    await userEvent.click(screen.getByRole('radio', { name: 'Aam' }));
    await pickPhoto();
    await userEvent.click(screen.getByRole('button', { name: /diagnose/i }));
    await screen.findByRole('alert');
    await userEvent.click(screen.getByRole('button', { name: 'leave' }));
    await userEvent.click(await screen.findByRole('button', { name: 'go back' }));
    await userEvent.click(await screen.findByRole('button', { name: /try again/i }));
    await screen.findByRole('heading', { name: /pest/i });
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });

  it('forgets the pending scan photo on sign-out', async () => {
    plants();
    const view = renderWithApp(
      <ImageCompressorProvider value={compressor}>
        <ScanStateProvider>
          <ScanProbe />
          <Routes>
            <Route path="/scan" element={<ScanScreen />} />
            <Route path="/scan/identify" element={<p>result</p>} />
          </Routes>
        </ScanStateProvider>
      </ImageCompressorProvider>,
      { route: '/scan' },
    );
    await userEvent.click(screen.getByRole('button', { name: /what is this/i }));
    await pickPhoto();
    await userEvent.click(screen.getByRole('button', { name: /identify/i }));
    await waitFor(() => expect(screen.getByTestId('probe')).toHaveTextContent('has-scan'));
    act(() => view.session.signOut());
    expect(screen.getByTestId('probe')).toHaveTextContent('no-scan');
  });

  it('a double tap on Retry sends one request', async () => {
    plants();
    let calls = 0;
    server.use(
      http.post(`${API}/vision/diagnose`, async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 30));
        return calls === 1
          ? HttpResponse.json(fail('AI_UNAVAILABLE'), { status: 502 })
          : HttpResponse.json(ok({ diagnosis, persisted: true, task_id: null }), { status: 201 });
      }),
      http.get(`${API}/ledger/plants/p1/tasks`, () => HttpResponse.json(pageOf([]))),
    );
    renderWithApp(tree, { route: '/scan' });
    await screen.findByRole('radio', { name: 'Aam' });
    await userEvent.click(screen.getByRole('radio', { name: 'Aam' }));
    await pickPhoto();
    await userEvent.click(screen.getByRole('button', { name: /diagnose/i }));
    await userEvent.dblClick(await screen.findByRole('button', { name: /try again/i }));
    await screen.findByRole('heading', { name: /pest/i });
    await new Promise((r) => setTimeout(r, 60));
    expect(calls).toBe(2);
  });

  describe('the photo', () => {
    beforeEach(() => {
      vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:scan-1'), revokeObjectURL: vi.fn() }));
    });
    afterEach(() => vi.unstubAllGlobals());

    it('shows the chosen photo with Retake, not its file name', async () => {
      plants();
      renderWithApp(tree, { route: '/scan' });
      await userEvent.upload(screen.getByLabelText(/take or choose a photo/i), new File(['x'], '1764761733421.jpg', { type: 'image/jpeg' }));
      expect(screen.getByRole('img', { name: /your photo/i })).toHaveAttribute('src', 'blob:scan-1');
      expect(screen.getByLabelText(/retake/i)).toBeInTheDocument();
      expect(screen.queryByText(/1764761733421/)).not.toBeInTheDocument();
    });
  });

  describe('recent diagnoses', () => {
    it('lists them with the plant, the issue and a link to the plant', async () => {
      plants();
      recent([outcome()]);
      renderWithApp(tree, { route: '/scan' });
      const list = await screen.findByRole('list', { name: /recent diagnoses/i });
      const link = await within(list).findByRole('link', { name: /aam.*disease/i });
      expect(link).toHaveAttribute('href', '/plants/p1');
    });

    it('stays hidden when there are none', async () => {
      plants();
      renderWithApp(tree, { route: '/scan' });
      await screen.findByRole('radio', { name: 'Aam' });
      expect(screen.queryByRole('list', { name: /recent diagnoses/i })).not.toBeInTheDocument();
    });

    it('stays hidden, without an error, on a server that cannot list them yet', async () => {
      plants();
      recent('missing');
      renderWithApp(tree, { route: '/scan' });
      await screen.findByRole('radio', { name: 'Aam' });
      await waitFor(() => expect(screen.queryByRole('list', { name: /recent diagnoses/i })).not.toBeInTheDocument());
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });
});
