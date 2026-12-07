import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { fail, ok, pagedResponse, pageOf, taskRecord } from '../../test/fixtures';
import { API, server } from '../../test/msw/server';
import { renderWithApp } from '../../test/render';
import { TasksScreen } from '.';

const routes = (
  <Routes>
    <Route path="/tasks" element={<TasksScreen />} />
    <Route path="/plants/:id/tasks" element={<TasksScreen />} />
  </Routes>
);

describe('tasks screen', () => {
  it('completes a task once, even on a double tap (Review Focus #5)', async () => {
    let puts = 0;
    let completed = false;
    server.use(
      http.get(`${API}/ledger/tasks`, () =>
        HttpResponse.json(pageOf(completed ? [] : [taskRecord()])),
      ),
      http.patch(`${API}/ledger/plants/p1/tasks/t1`, async ({ request }) => {
        puts += 1;
        expect(await request.json()).toEqual({ status: 'COMPLETED' });
        await new Promise((r) => setTimeout(r, 30));
        completed = true;
        return HttpResponse.json(ok({ ...taskRecord(), status: 'COMPLETED', completed_at: new Date().toISOString() }));
      }),
    );
    renderWithApp(routes, { route: '/tasks' });
    const card = await screen.findByRole('article', { name: /plan pest response/i });
    await userEvent.dblClick(within(card).getByRole('button', { name: /mark done/i }));
    await waitFor(() => expect(screen.queryByRole('article', { name: /plan pest response/i })).not.toBeInTheDocument());
    expect(puts).toBe(1);
  });

  it('a reminder from plant chat links back to its chat', async () => {
    server.use(
      http.get(`${API}/ledger/tasks`, () =>
        HttpResponse.json(pageOf([taskRecord({ source: 'AI_CHAT', chat_id: 'c1' }), taskRecord({ id: 't2', title: 'Water the bed' })])),
      ),
    );
    renderWithApp(routes, { route: '/tasks' });
    const fromChat = await screen.findByRole('article', { name: /plan pest response/i });
    expect(within(fromChat).getByRole('link', { name: /back to chat/i })).toHaveAttribute('href', '/plants/p1/chat/c1');
    const plain = screen.getByRole('article', { name: /water the bed/i });
    expect(within(plain).queryByRole('link', { name: /back to chat/i })).not.toBeInTheDocument();
  });

  it('uses compact action buttons, not a full-width bar', async () => {
    server.use(http.get(`${API}/ledger/tasks`, () => HttpResponse.json(pageOf([taskRecord()]))));
    renderWithApp(routes, { route: '/tasks' });
    const card = await screen.findByRole('article', { name: /plan pest response/i });
    for (const name of [/mark done/i, /skip/i]) {
      const button = within(card).getByRole('button', { name });
      expect(button.className).toMatch(/\bmin-h-10\b/);
      expect(button.className).not.toMatch(/\bflex-1\b/);
    }
  });

  it('refetches with a message when the task is gone', async () => {
    let gets = 0;
    server.use(
      http.get(`${API}/ledger/tasks`, () => {
        gets += 1;
        return HttpResponse.json(pageOf([taskRecord()]));
      }),
      http.patch(`${API}/ledger/plants/p1/tasks/t1`, () =>
        HttpResponse.json(fail('TASK_NOT_FOUND'), { status: 404 }),
      ),
    );
    renderWithApp(routes, { route: '/tasks' });
    const card = await screen.findByRole('article', { name: /plan pest response/i });
    await userEvent.click(within(card).getByRole('button', { name: /skip/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/no longer exists/i);
    await waitFor(() => expect(gets).toBeGreaterThan(1));
  });

  it('per plant: shows that plant’s tasks and can refresh the season', async () => {
    let materialized = 0;
    server.use(
      http.get(`${API}/ledger/plants/p1/tasks`, () => HttpResponse.json(pageOf([taskRecord()]))),
      http.post(`${API}/seasonal/plants/p1/materialize-tasks`, () => {
        materialized += 1;
        return HttpResponse.json(ok({ results: [], created_count: 0 }), { status: 201 });
      }),
    );
    renderWithApp(routes, { route: '/plants/p1/tasks' });
    expect(await screen.findByRole('article', { name: /plan pest response/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /refresh this season/i }));
    await waitFor(() => expect(materialized).toBe(1));
  });

  it('is the Stitch Daily Path: overdue actions, current plan and closed history', async () => {
    server.use(
      http.get(`${API}/ledger/tasks`, () =>
        HttpResponse.json(
          pageOf([
            taskRecord({ id: 'late', title: 'Deep soil hydration', priority: 'LOW', due_date: new Date(Date.now() - 2 * 864e5).toISOString() }),
            taskRecord({ id: 'soon', title: 'Nitrogen feeding', priority: 'HIGH' }),
            taskRecord({ id: 'done', title: 'Prune lower canopy', status: 'COMPLETED', completed_at: new Date(Date.now() - 864e5).toISOString() }),
          ]),
        ),
      ),
    );
    renderWithApp(routes, { route: '/tasks' });
    const overdue = await screen.findByRole('region', { name: /overdue actions/i });
    const late = within(overdue).getByRole('article', { name: /deep soil hydration/i });
    expect(within(late).getByText(/urgent/i)).toBeInTheDocument();
    expect(within(late).getByText(/due 2 days ago/i)).toBeInTheDocument();
    const plan = screen.getByRole('region', { name: /current plan/i });
    const soon = within(plan).getByRole('article', { name: /nitrogen feeding/i });
    expect(within(soon).getByText(/^high$/i)).toBeInTheDocument();
    expect(within(soon).getByText(/due tomorrow/i)).toBeInTheDocument();
    const closed = screen.getByRole('region', { name: /closed history/i });
    const done = within(closed).getByRole('article', { name: /prune lower canopy/i });
    expect(within(done).getByText(/completed yesterday/i)).toBeInTheDocument();
    expect(within(done).queryByRole('button')).not.toBeInTheDocument();
  });

  it('per plant: says whose maintenance it is', async () => {
    server.use(http.get(`${API}/ledger/plants/p1/tasks`, () => HttpResponse.json(pageOf([taskRecord()]))));
    renderWithApp(routes, { route: '/plants/p1/tasks' });
    expect(await screen.findByText(/maintenance for aam/i)).toBeInTheDocument();
  });

  it('still shows closed history when nothing is due', async () => {
    server.use(
      http.get(`${API}/ledger/tasks`, () =>
        HttpResponse.json(pageOf([taskRecord({ id: 'done', title: 'Prune lower canopy', status: 'SKIPPED', completed_at: null })])),
      ),
    );
    renderWithApp(routes, { route: '/tasks' });
    expect(await screen.findByText(/nothing due/i)).toBeInTheDocument();
    const closed = screen.getByRole('region', { name: /closed history/i });
    expect(within(closed).getByText(/aam · skipped/i)).toBeInTheDocument();
  });

  it('labels cancelled tasks in closed history', async () => {
    server.use(http.get(`${API}/ledger/tasks`, () => HttpResponse.json(pageOf([taskRecord({ id: 'x', title: 'Prune lower canopy', status: 'CANCELLED' })]))));
    renderWithApp(routes, { route: '/tasks' });
    const closed = await screen.findByRole('region', { name: /closed history/i });
    expect(within(closed).getByText(/cancelled · tree ended/i)).toBeInTheDocument();
  });

  it('says when nothing is due', async () => {
    server.use(http.get(`${API}/ledger/tasks`, () => HttpResponse.json(pageOf([]))));
    renderWithApp(routes, { route: '/tasks' });
    expect(await screen.findByText(/nothing due/i)).toBeInTheDocument();
  });

  it('shows a failed Complete on the card itself when the screen gives no error handler', async () => {
    const { TaskCard } = await import('.');
    server.use(http.patch(`${API}/ledger/plants/p1/tasks/t1`, () => HttpResponse.json(fail('X'), { status: 500 })));
    const { taskSchema } = await import('.');
    renderWithApp(<TaskCard task={taskSchema.parse(taskRecord())} now={new Date()} />);
    await userEvent.click(screen.getByRole('button', { name: /mark done/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/something went wrong/i);
  });

  it('shows tasks beyond the first page', async () => {
    const all = Array.from({ length: 120 }, (_, i) => taskRecord({ id: `t${i}`, title: `Task ${i}` }));
    server.use(http.get(`${API}/ledger/tasks`, ({ request }) => HttpResponse.json(pagedResponse(request, all))));
    renderWithApp(routes, { route: '/tasks' });
    expect(await screen.findByRole('article', { name: 'Task 119' })).toBeInTheDocument();
  });

  it('asks for every open task but only the latest closed ones', async () => {
    const asked: string[] = [];
    server.use(
      http.get(`${API}/ledger/tasks`, ({ request }) => {
        const url = new URL(request.url);
        asked.push(`${url.searchParams.get('status')}:${url.searchParams.get('page_size')}`);
        return HttpResponse.json(
          pageOf(
            url.searchParams.get('status') === 'closed'
              ? [taskRecord({ id: 'c1', title: 'Old chore', status: 'COMPLETED', completed_at: new Date().toISOString() })]
              : [taskRecord()],
          ),
        );
      }),
    );
    renderWithApp(routes, { route: '/tasks' });
    expect(await screen.findByRole('article', { name: /plan pest response/i })).toBeInTheDocument();
    expect(await screen.findByText('Old chore')).toBeInTheDocument();
    expect(asked.sort()).toEqual(['closed:10', 'open:100']);
  });

  it('a care task shows the organic way first, then the alternative, and why', async () => {
    const { TaskCard, taskSchema } = await import('.');
    const task = taskSchema.parse(
      taskRecord({
        source: 'TREE_CARE',
        title: 'Main feed after harvest',
        care_how: {
          organic: 'Compost and neem cake in a ring under the canopy',
          chemical: 'Urea + SSP + MOP; wear gloves; not within 15 days of picking',
          why: 'Builds next season’s shoots',
          amount: '25 kg compost + 1 kg neem cake',
          window_end: '2026-08-31T18:30:00.000Z',
        },
      }),
    );
    renderWithApp(<TaskCard task={task} now={new Date()} />);
    const card = screen.getByRole('article', { name: /main feed after harvest/i });
    await userEvent.click(within(card).getByRole('button', { name: /main feed after harvest/i }));
    const text = card.textContent ?? '';
    expect(text).toMatch(/organic way/i);
    expect(text.indexOf('Compost and neem cake')).toBeLessThan(text.indexOf('Urea + SSP'));
    expect(within(card).getByText(/^or$/i)).toBeInTheDocument();
    expect(text).toContain('25 kg compost + 1 kg neem cake');
    expect(text).toContain('Builds next season’s shoots');
  });

  it('a task without care_how renders as before', async () => {
    const { TaskCard, taskSchema } = await import('.');
    renderWithApp(<TaskCard task={taskSchema.parse(taskRecord())} now={new Date()} />);
    const card = screen.getByRole('article', { name: /plan pest response/i });
    expect(card.textContent).not.toMatch(/organic way/i);
  });

  it('a fertiliser-only care task shows no organic line, only the fertiliser and why', async () => {
    const { TaskCard, taskSchema } = await import('.');
    const task = taskSchema.parse(
      taskRecord({
        source: 'TREE_CARE',
        title: 'Feed urea after fruit set',
        care_how: { organic: '', chemical: 'The other half of the urea. Water in; wear gloves', why: 'Feeds the growing fruit', amount: 'For a 6-year-old tree: 270 g urea', window_end: null },
      }),
    );
    renderWithApp(<TaskCard task={task} now={new Date()} />);
    const card = screen.getByRole('article', { name: /feed urea after fruit set/i });
    await userEvent.click(within(card).getByRole('button', { name: /feed urea after fruit set/i }));
    expect(card.textContent).not.toMatch(/organic way/i);
    expect(card.textContent).toContain('The other half of the urea');
  });

  it('a task is one compact row: the care text stays folded until the title is tapped', async () => {
    const { TaskCard, taskSchema } = await import('.');
    const task = taskSchema.parse(
      taskRecord({
        source: 'TREE_CARE',
        title: 'Hold back water before flowering',
        care_how: { organic: 'Don’t water bearing trees now', chemical: null, why: 'A dry spell makes the tree flower', amount: null, window_end: null },
      }),
    );
    renderWithApp(<TaskCard task={task} now={new Date()} />);
    const card = screen.getByRole('article', { name: /hold back water/i });
    const toggle = within(card).getByRole('button', { name: /hold back water/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(card.textContent).not.toContain('Don’t water bearing trees now');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(card.textContent).toContain('Don’t water bearing trees now');
    await userEvent.click(toggle);
    expect(card.textContent).not.toContain('Don’t water bearing trees now');
  });

  it('marks done from the check circle at the start of the row, with Skip beside the title', async () => {
    const { TaskCard, taskSchema } = await import('.');
    renderWithApp(<TaskCard task={taskSchema.parse(taskRecord())} now={new Date()} />);
    const card = screen.getByRole('article', { name: /plan pest response/i });
    const buttons = within(card).getAllByRole('button');
    expect(buttons[0]).toHaveAccessibleName(/mark done/i);
    expect(buttons[0]).toHaveTextContent(/done$/i);
    expect(buttons[buttons.length - 1]).toHaveAccessibleName(/skip/i);
  });
});
