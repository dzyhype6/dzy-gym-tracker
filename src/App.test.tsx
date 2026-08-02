import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IDBFactory } from 'fake-indexeddb';
import { App } from './App.tsx';
import { AppStoreProvider } from './store/AppStore.tsx';
import { ToastProvider } from './components/Toast.tsx';
import { resetDbConnection } from './db/idb.ts';

function renderApp() {
  return render(
    <AppStoreProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </AppStoreProvider>,
  );
}

/** Waits past the initial IndexedDB load. */
async function waitForReady() {
  await waitFor(() => expect(screen.queryByText('Loading…')).not.toBeInTheDocument());
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  resetDbConnection();
  window.location.hash = '#/';
});

describe('first run', () => {
  it('lands on Today with an empty-state prompt', async () => {
    renderApp();
    await waitForReady();

    expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    expect(
      screen.getByText('Log your first session to start tracking.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start empty workout/i })).toBeInTheDocument();
  });

  it('seeds the exercise library', async () => {
    renderApp();
    await waitForReady();

    window.location.hash = '#/exercises';
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Exercises' })).toBeInTheDocument());
    expect(await screen.findByText('Bench Press')).toBeInTheDocument();
    expect(screen.getByText('Back Squat')).toBeInTheDocument();
  });
});

describe('logging a workout', () => {
  it('runs the full flow from start to saved history', async () => {
    const user = userEvent.setup();
    renderApp();
    await waitForReady();

    // Start a session.
    await user.click(screen.getByRole('button', { name: /start empty workout/i }));
    expect(await screen.findByText('Empty session')).toBeInTheDocument();

    // Add an exercise through the picker.
    await user.click(screen.getByRole('button', { name: /add exercise/i }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByText('Bench Press'));
    await user.click(within(dialog).getByRole('button', { name: /done/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'Bench Press' })).toBeInTheDocument();

    // Log one set.
    await user.type(screen.getByLabelText(/set 1 weight/i), '100');
    await user.type(screen.getByLabelText(/set 1 reps/i), '5');
    await user.click(screen.getByLabelText(/mark set 1 complete/i));

    // Volume is computed once the set is completed — shown in both the session
    // header and the exercise row.
    await waitFor(() => expect(screen.getAllByText(/500 kg/).length).toBeGreaterThan(0));

    // Finish and confirm.
    await user.click(screen.getByRole('button', { name: /finish workout/i }));
    const confirm = await screen.findByRole('dialog');
    await user.click(within(confirm).getByRole('button', { name: 'Finish' }));

    // Lands on the saved workout, which reports the session's numbers.
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/workout\//));
    expect(await screen.findByText('Records set')).toBeInTheDocument();
  });

  it('keeps the session across a remount', async () => {
    const user = userEvent.setup();
    const { unmount } = renderApp();
    await waitForReady();

    await user.click(screen.getByRole('button', { name: /start empty workout/i }));
    await screen.findByText('Empty session');

    unmount();
    renderApp();
    await waitForReady();

    // The unfinished workout is picked back up rather than lost.
    expect(await screen.findByText('Empty session')).toBeInTheDocument();
  });

  it('discards a session where nothing was logged', async () => {
    const user = userEvent.setup();
    renderApp();
    await waitForReady();

    await user.click(screen.getByRole('button', { name: /start empty workout/i }));
    await screen.findByText('Empty session');

    await user.click(screen.getByRole('button', { name: /^discard$/i }));
    const confirm = await screen.findByRole('dialog');
    await user.click(within(confirm).getByRole('button', { name: 'Discard' }));

    expect(await screen.findByRole('button', { name: /start empty workout/i })).toBeInTheDocument();
  });
});

describe('settings', () => {
  it('switches the display unit to pounds', async () => {
    const user = userEvent.setup();
    renderApp();
    await waitForReady();

    window.location.hash = '#/settings';
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument());

    const unitGroup = screen.getByRole('group', { name: 'Weight unit' });
    await user.click(within(unitGroup).getByRole('button', { name: 'lb' }));

    await waitFor(() =>
      expect(within(unitGroup).getByRole('button', { name: 'lb' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
  });

  it('persists the unit choice across a remount', async () => {
    const user = userEvent.setup();
    const { unmount } = renderApp();
    await waitForReady();

    window.location.hash = '#/settings';
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument());
    await user.click(
      within(screen.getByRole('group', { name: 'Weight unit' })).getByRole('button', { name: 'lb' }),
    );

    await waitFor(() =>
      expect(
        within(screen.getByRole('group', { name: 'Weight unit' })).getByRole('button', {
          name: 'lb',
        }),
      ).toHaveAttribute('aria-pressed', 'true'),
    );

    unmount();
    renderApp();
    await waitForReady();

    await waitFor(() =>
      expect(
        within(screen.getByRole('group', { name: 'Weight unit' })).getByRole('button', {
          name: 'lb',
        }),
      ).toHaveAttribute('aria-pressed', 'true'),
    );
  });
});

describe('routines', () => {
  it('creates a routine and starts a session prefilled from it', async () => {
    const user = userEvent.setup();
    renderApp();
    await waitForReady();

    window.location.hash = '#/routines';
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Routines' })).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: /create a routine/i }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Routine name'), 'Push day');
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));

    // Editor opens for the new routine.
    await waitFor(() => expect(window.location.hash).toMatch(/^#\/routine\//));
    expect(await screen.findByText('No exercises yet')).toBeInTheDocument();

    // Add an exercise to it.
    await user.click(screen.getByRole('button', { name: /add exercise/i }));
    const picker = await screen.findByRole('dialog');
    await user.click(within(picker).getByText('Bench Press'));
    await user.click(within(picker).getByRole('button', { name: /done/i }));

    // Starting it produces a session named after the routine, with sets prefilled.
    await user.click(await screen.findByRole('button', { name: /start this routine/i }));
    await waitFor(() => expect(window.location.hash).toBe('#/'));
    expect(await screen.findByRole('heading', { name: 'Push day' })).toBeInTheDocument();
    expect(screen.getByLabelText(/set 3 reps/i)).toBeInTheDocument();
  });
});
