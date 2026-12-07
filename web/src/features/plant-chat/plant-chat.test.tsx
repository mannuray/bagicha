import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { fail, ok, plantRecord } from '../../test/fixtures';
import { API, server } from '../../test/msw/server';
import { renderWithApp } from '../../test/render';
import { RequireAuth } from '../auth';
import { ImageCompressorProvider, type ImageCompressor } from '../journal';
import { PlantChatScreen } from '.';

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

const fakeCompressor: ImageCompressor = {
  compress: vi.fn(() => Promise.resolve({ blob: new Blob(['jpg'], { type: 'image/jpeg' }), base64: 'anBn', width: 10, height: 10 })),
};

const tree = (
  <ImageCompressorProvider value={fakeCompressor}>
    <Routes>
      <Route path="/plants/:id/chat" element={<RequireAuth><PlantChatScreen /></RequireAuth>} />
      <Route path="/plants/:id/chat/:chatId" element={<RequireAuth><><PlantChatScreen /><Where /></></RequireAuth>} />
    </Routes>
  </ImageCompressorProvider>
);

const NOW = new Date('2026-12-07T06:00:00Z');

const turn = (over: object) => ({ id: 't1', role: 'user', text: 'Gum is oozing from the trunk', photos: [], created_at: '2026-12-07T05:00:00Z', ...over });

const reminder = (over: object = {}) => ({
  id: 'pr1',
  turn_id: 't2',
  kind: 'REMINDER',
  status: 'PENDING',
  payload: { title: 'Check the wound for fresh gum', due_date: '2026-12-14', type: 'INSPECT', why: 'Fresh gum means the rot is still active.' },
  result_id: null,
  ...over,
});

const chat = (over: object = {}) => ({
  id: 'c1',
  plant_id: 'p1',
  read_only: false,
  turns: [
    turn({ photos: [{ key: 'chat/u1/a.jpg', url: 'https://img.test/a.jpg' }] }),
    turn({ id: 't2', role: 'assistant', text: '1. Scrape the gum and dead bark.' }),
  ],
  proposals: [reminder()],
  ...over,
});

function plantAndChat(view = chat()) {
  server.use(
    http.get(`${API}/ledger/plants/p1`, () => HttpResponse.json(ok({ ...plantRecord(), _count: { journal_entries: 0 } }))),
    http.get(`${API}/plant-chats/c1`, () => HttpResponse.json(ok(view))),
  );
}

const open = (route = '/plants/p1/chat/c1', state?: unknown) => renderWithApp(tree, { route: state ? { pathname: route, state } : route, now: NOW });

describe('plant chat', () => {
  it('shows the turns and the disclaimer', async () => {
    plantAndChat();
    open();
    expect(await screen.findByText('Gum is oozing from the trunk')).toBeInTheDocument();
    expect(screen.getByText('1. Scrape the gum and dead bark.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /your photo/i })).toHaveAttribute('src', 'https://img.test/a.jpg');
    expect(screen.getByText(/ai advice, can be wrong\. check labels before using any chemical\./i)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /aam/i })).toBeInTheDocument();
  });

  it('sends text and up to 3 photos, showing a thinking state', async () => {
    plantAndChat({ ...chat(), turns: [], proposals: [] } as ReturnType<typeof chat>);
    let uploads = 0;
    let body: Record<string, unknown> | undefined;
    server.use(
      http.post(`${API}/media/images`, () => {
        uploads += 1;
        return HttpResponse.json(ok({ key: `chat/u1/${uploads}.jpg`, url: 'u', width: 10, height: 10, is_public: false }), { status: 201 });
      }),
      http.post(`${API}/plants/p1/chats/messages`, async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        await new Promise((r) => setTimeout(r, 50));
        return HttpResponse.json(ok(chat({ turns: [turn({ text: 'Is this gummosis?' }), turn({ id: 't2', role: 'assistant', text: 'Yes, it looks like gummosis.' })], proposals: [] })), { status: 201 });
      }),
    );
    open();
    const photos = [1, 2].map((i) => new File([`x${i}`], `p${i}.jpg`, { type: 'image/jpeg' }));
    await userEvent.upload(await screen.findByLabelText(/add a photo/i), photos);
    await userEvent.type(screen.getByRole('textbox', { name: /ask about this plant/i }), 'Is this gummosis?');
    await userEvent.click(screen.getByRole('button', { name: /^send$/i }));
    expect(await screen.findByText(/thinking/i)).toBeInTheDocument();
    expect(await screen.findByText('Yes, it looks like gummosis.')).toBeInTheDocument();
    expect(body).toEqual({ chat_id: 'c1', text: 'Is this gummosis?', photo_keys: ['chat/u1/1.jpg', 'chat/u1/2.jpg'] });
    expect(uploads).toBe(2);
    expect(screen.queryByText(/thinking/i)).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /ask about this plant/i })).toHaveValue('');
  });

  it('starts a new chat without an id, then moves to the new chat’s address', async () => {
    server.use(
      http.get(`${API}/ledger/plants/p1`, () => HttpResponse.json(ok({ ...plantRecord(), _count: { journal_entries: 0 } }))),
      http.post(`${API}/plants/p1/chats/messages`, async ({ request }) => {
        expect(await request.json()).toEqual({ text: 'Hello', photo_keys: [] });
        return HttpResponse.json(ok(chat({ id: 'c9', turns: [turn({ text: 'Hello' })], proposals: [] })), { status: 201 });
      }),
    );
    open('/plants/p1/chat');
    await userEvent.type(await screen.findByRole('textbox', { name: /ask about this plant/i }), 'Hello');
    await userEvent.click(screen.getByRole('button', { name: /^send$/i }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/plants/p1/chat/c9'));
  });

  it('pre-fills the composer from a seed', async () => {
    server.use(http.get(`${API}/ledger/plants/p1`, () => HttpResponse.json(ok({ ...plantRecord(), _count: { journal_entries: 0 } }))));
    open('/plants/p1/chat', { seed: { text: 'Scan said: Disease, high severity.' } });
    expect(await screen.findByRole('textbox', { name: /ask about this plant/i })).toHaveValue('Scan said: Disease, high severity.');
  });

  it('keeps the draft when sending fails', async () => {
    plantAndChat();
    server.use(http.post(`${API}/plants/p1/chats/messages`, () => HttpResponse.json(fail('AI_PROVIDER_ERROR'), { status: 502 })));
    open();
    const box = await screen.findByRole('textbox', { name: /ask about this plant/i });
    await userEvent.type(box, 'And now?');
    await userEvent.click(screen.getByRole('button', { name: /^send$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/busy/i);
    expect(box).toHaveValue('And now?');
  });

  it('a reminder card: Add reminder accepts it and shows Added', async () => {
    plantAndChat();
    let body: unknown;
    server.use(
      http.post(`${API}/plant-chats/c1/proposals/pr1/accept`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(ok(reminder({ status: 'ACCEPTED', result_id: 'task1' })));
      }),
    );
    open();
    const card = await screen.findByRole('article', { name: /check the wound for fresh gum/i });
    expect(within(card).getByText(/14 dec/i)).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: /add reminder/i }));
    expect(await within(card).findByText(/added/i)).toBeInTheDocument();
    expect(within(card).queryByRole('button')).not.toBeInTheDocument();
    expect(body).toEqual({});
  });

  it('Change edits title and date before adding', async () => {
    plantAndChat();
    let body: unknown;
    server.use(
      http.post(`${API}/plant-chats/c1/proposals/pr1/accept`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(ok(reminder({ status: 'ACCEPTED', result_id: 'task1', payload: { ...reminder().payload, title: 'Look for gum', due_date: '2026-12-20' } })));
      }),
    );
    open();
    const card = await screen.findByRole('article', { name: /check the wound/i });
    await userEvent.click(within(card).getByRole('button', { name: /change/i }));
    const title = within(card).getByLabelText(/title/i);
    await userEvent.clear(title);
    await userEvent.type(title, 'Look for gum');
    const date = within(card).getByLabelText(/date/i);
    expect(date).toHaveAttribute('min', '2026-12-07');
    expect(date).toHaveAttribute('max', '2027-12-07');
    await userEvent.clear(date);
    await userEvent.type(date, '2026-12-20');
    await userEvent.click(within(card).getByRole('button', { name: /add reminder/i }));
    expect(await within(card).findByText(/added/i)).toBeInTheDocument();
    expect(body).toEqual({ title: 'Look for gum', due_date: '2026-12-20' });
  });

  it('No dismisses it', async () => {
    plantAndChat();
    server.use(http.post(`${API}/plant-chats/c1/proposals/pr1/dismiss`, () => HttpResponse.json(ok(reminder({ status: 'DISMISSED' })))));
    open();
    const card = await screen.findByRole('article', { name: /check the wound/i });
    await userEvent.click(within(card).getByRole('button', { name: /^no$/i }));
    expect(await within(card).findByText(/dismissed/i)).toBeInTheDocument();
    expect(within(card).queryByRole('button')).not.toBeInTheDocument();
  });

  it('daily limit shows the reset message', async () => {
    plantAndChat();
    server.use(http.post(`${API}/plants/p1/chats/messages`, () => HttpResponse.json(fail('PLANT_CHAT_DAILY_LIMIT'), { status: 429 })));
    open();
    await userEvent.type(await screen.findByRole('textbox', { name: /ask about this plant/i }), 'One more');
    await userEvent.click(screen.getByRole('button', { name: /^send$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent("You've used today's 40 messages. Chat opens again at midnight.");
  });

  it('read-only chat has no composer and no card buttons', async () => {
    plantAndChat(chat({ read_only: true }));
    open();
    const card = await screen.findByRole('article', { name: /check the wound/i });
    expect(within(card).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /ask about this plant/i })).not.toBeInTheDocument();
    expect(screen.getByText(/can be read but not continued/i)).toBeInTheDocument();
  });

  it('a 4th photo cannot be added', async () => {
    plantAndChat();
    open();
    const input = await screen.findByLabelText(/add a photo/i);
    const four = [1, 2, 3, 4].map((i) => new File([`x${i}`], `p${i}.jpg`, { type: 'image/jpeg' }));
    await userEvent.upload(input, four);
    expect(screen.getAllByRole('button', { name: /remove photo/i })).toHaveLength(3);
    expect(screen.getByText(/up to 3 photos/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/add a photo/i)).not.toBeInTheDocument();
  });

  it('a reminder card without a why still shows, and the chat still opens', async () => {
    plantAndChat(chat({ proposals: [reminder({ payload: { ...reminder().payload, why: null } })] }));
    open();
    const card = await screen.findByRole('article', { name: /check the wound/i });
    expect(within(card).getByRole('button', { name: /add reminder/i })).toBeInTheDocument();
  });

  it('a story card shows the photo it would save', async () => {
    plantAndChat(
      chat({
        proposals: [{ id: 'pr2', turn_id: 't2', kind: 'STORY_ENTRY', status: 'PENDING', payload: { type: 'TREATMENT', text: 'Painted the paste', photo_key: 'chat/u1/a.jpg' }, result_id: null }],
      }),
    );
    open();
    const card = await screen.findByRole('article', { name: /painted the paste/i });
    expect(within(card).getByRole('img', { name: /photo to save/i })).toHaveAttribute('src', 'https://img.test/a.jpg');
  });

  it('story and diagnosis cards show what will be saved', async () => {
    plantAndChat(
      chat({
        proposals: [
          { id: 'pr2', turn_id: 't2', kind: 'STORY_ENTRY', status: 'PENDING', payload: { type: 'TREATMENT', text: 'Scraped the bark, painted Bordeaux paste' }, result_id: null },
          { id: 'pr3', turn_id: 't2', kind: 'DIAGNOSIS', status: 'ACCEPTED', payload: { primary_issue: 'DISEASE', severity: 'MEDIUM', summary: 'Gummosis with borer' }, result_id: 'o1' },
        ],
      }),
    );
    open();
    const story = await screen.findByRole('article', { name: /scraped the bark/i });
    expect(within(story).getByRole('button', { name: /add to story/i })).toBeInTheDocument();
    const diagnosis = screen.getByRole('article', { name: /gummosis with borer/i });
    expect(within(diagnosis).getByText(/disease · medium/i)).toBeInTheDocument();
    expect(within(diagnosis).getByText(/saved/i)).toBeInTheDocument();
  });
});
