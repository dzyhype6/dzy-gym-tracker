import { useRef, useState } from 'react';
import { useStore } from '../store/AppStore.tsx';
import { useToast } from '../components/Toast.tsx';
import { ConfirmDialog, Modal } from '../components/Modal.tsx';
import { Field, PageHeader, Segmented } from '../components/common.tsx';
import { AlertIcon, DownloadIcon, UploadIcon } from '../components/Icons.tsx';
import { exportAll, ImportError, type ImportMode } from '../db/repo.ts';
import { toDateInputValue } from '../lib/date.ts';
import type { ThemePreference, Unit } from '../db/schema.ts';

export function SettingsPage() {
  const { settings, updateSettings, importData, clearAllData, workouts, exercises, metrics } =
    useStore();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [pendingImport, setPendingImport] = useState<unknown>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleExport = async () => {
    try {
      const backup = await exportAll();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `dzy-gym-tracker-${toDateInputValue(Date.now())}.json`;
      link.click();
      URL.revokeObjectURL(url);
      toast.show('Backup downloaded', 'success');
    } catch {
      toast.show('Could not create the backup file', 'error');
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      setPendingImport(JSON.parse(text));
    } catch {
      toast.show('That file is not valid JSON', 'error');
    } finally {
      // Allow re-selecting the same file after a failed attempt.
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const runImport = async (mode: ImportMode) => {
    setBusy(true);
    try {
      const summary = await importData(pendingImport, mode);
      toast.show(
        `Imported ${summary.workouts} workouts and ${summary.exercises} exercises`,
        'success',
      );
      setPendingImport(null);
    } catch (err) {
      toast.show(
        err instanceof ImportError ? err.message : 'Import failed — the file may be damaged',
        'error',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    setConfirmClear(false);
    await clearAllData();
    toast.show('All data cleared');
  };

  return (
    <div className="stack stack--loose">
      <PageHeader title="Settings" />

      <section className="card stack">
        <h2 className="card__title">Units &amp; display</h2>

        <div className="row row--between">
          <div>
            <div className="field__label">Weight unit</div>
            <p className="field__hint">
              Existing workouts are converted — nothing is rewritten.
            </p>
          </div>
          <Segmented
            value={settings.units}
            options={[
              { value: 'kg' as Unit, label: 'kg' },
              { value: 'lb' as Unit, label: 'lb' },
            ]}
            onChange={(units) => void updateSettings({ units })}
            label="Weight unit"
          />
        </div>

        <hr className="divider" />

        <div className="row row--between">
          <div className="field__label">Theme</div>
          <Segmented
            value={settings.theme}
            options={[
              { value: 'system' as ThemePreference, label: 'Auto' },
              { value: 'light' as ThemePreference, label: 'Light' },
              { value: 'dark' as ThemePreference, label: 'Dark' },
            ]}
            onChange={(theme) => void updateSettings({ theme })}
            label="Theme"
          />
        </div>
      </section>

      <section className="card stack">
        <h2 className="card__title">Rest timer</h2>

        <Field label="Default rest (seconds)" hint="Used when a routine doesn't set its own.">
          <input
            className="input"
            type="number"
            min="0"
            max="600"
            step="15"
            value={settings.defaultRestSec}
            onChange={(e) =>
              void updateSettings({
                defaultRestSec: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
              })
            }
          />
        </Field>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={settings.autoStartRestTimer}
            onChange={(e) => void updateSettings({ autoStartRestTimer: e.target.checked })}
          />
          <span>
            Start the timer automatically when a set is completed
            <span className="field__hint" style={{ display: 'block' }}>
              Vibrates when the rest period ends, if your device supports it.
            </span>
          </span>
        </label>
      </section>

      <section className="card stack">
        <h2 className="card__title">Your data</h2>
        <p className="text-sm text-muted">
          Everything lives on this device — {workouts.length} workouts, {exercises.length}{' '}
          exercises and {metrics.length} body entries. Nothing is uploaded anywhere, so back up
          before clearing your browser data or switching devices.
        </p>

        <button type="button" className="btn btn--block" onClick={() => void handleExport()}>
          <DownloadIcon width={16} height={16} />
          Export backup (JSON)
        </button>

        <button
          type="button"
          className="btn btn--block"
          onClick={() => fileInputRef.current?.click()}
        >
          <UploadIcon width={16} height={16} />
          Import backup
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />

        <hr className="divider" />

        <button
          type="button"
          className="btn btn--danger btn--block"
          onClick={() => setConfirmClear(true)}
        >
          <AlertIcon width={16} height={16} />
          Clear all data
        </button>
      </section>

      <section className="card stack stack--tight">
        <h2 className="card__title">About</h2>
        <p className="text-sm text-muted">
          dzy gym tracker is an offline-first training log. It stores your workouts in this
          browser using IndexedDB — no account, no server, no tracking.
        </p>
      </section>

      {pendingImport !== null ? (
        <Modal
          title="Import backup"
          onClose={() => setPendingImport(null)}
          footer={
            <>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => void runImport('merge')}
              >
                Merge
              </button>
              <button
                type="button"
                className="btn btn--danger"
                disabled={busy}
                onClick={() => void runImport('replace')}
              >
                Replace
              </button>
            </>
          }
        >
          <div className="stack">
            <p className="text-muted text-sm">
              <strong>Merge</strong> keeps what's already on this device and adds the backup's
              entries on top. Anything with a matching id is overwritten by the backup.
            </p>
            <p className="text-muted text-sm">
              <strong>Replace</strong> deletes everything currently stored here first. Use this
              when restoring onto a fresh device.
            </p>
          </div>
        </Modal>
      ) : null}

      {confirmClear ? (
        <ConfirmDialog
          title="Clear all data"
          message="Every workout, routine and body entry on this device will be deleted, and the exercise library reset to defaults. This cannot be undone — export a backup first if you might want it back."
          confirmLabel="Delete everything"
          destructive
          onConfirm={() => void handleClear()}
          onCancel={() => setConfirmClear(false)}
        />
      ) : null}
    </div>
  );
}
