import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  LogOut,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStudy } from '../context/StudyContext';
import { BOARD_OPTIONS, GRADE_OPTIONS } from '../data/seedData';
import {
  FIRESTORE_SCHEMA_BLUEPRINT,
  getFirebaseIntegrationStatus,
} from '../lib/storage/firebaseAdapter';
import type { EducationBoard } from '../types/study';
import { ConfirmDialog, PageHeading, SectionHeader, Surface } from '../components/ui/Primitives';
import { MAX_BACKUP_BYTES, parseStudyXBackup } from '../lib/storage/backup';

export function SettingsPage() {
  const { user, logout } = useAuth();
  const {
    data,
    updateProfile,
    setTheme,
    loadStarterCurriculum,
    exportBackup,
    importBackup,
    resetAllData,
  } = useStudy();

  const [name, setName] = useState(data.profile.name);
  const [board, setBoard] = useState<EducationBoard>(data.profile.board);
  const [grade, setGrade] = useState(data.profile.grade);
  const [targetExam, setTargetExam] = useState(data.profile.targetExam);
  const [dailyGoalHours, setDailyGoalHours] = useState(data.profile.dailyGoalHours);
  const [weeklyGoalHours, setWeeklyGoalHours] = useState(data.profile.weeklyGoalHours);
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');

  const [backupMessage, setBackupMessage] = useState('');
  const [backupError, setBackupError] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmImportOpen, setConfirmImportOpen] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<string | null>(null);
  const [pendingBackupWarnings, setPendingBackupWarnings] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync form when switching authenticated student accounts
  useEffect(() => {
    setName(data.profile.name);
    setBoard(data.profile.board);
    setGrade(data.profile.grade);
    setTargetExam(data.profile.targetExam);
    setDailyGoalHours(data.profile.dailyGoalHours);
    setWeeklyGoalHours(data.profile.weeklyGoalHours);
  }, [
    data.profile.name,
    data.profile.board,
    data.profile.grade,
    data.profile.targetExam,
    data.profile.dailyGoalHours,
    data.profile.weeklyGoalHours,
  ]);

  const firebaseStatus = getFirebaseIntegrationStatus();

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || name.trim().length < 2) {
      setProfileError('Enter a valid student name.');
      setProfileMessage('');
      return;
    }
    if (dailyGoalHours < 0.5 || dailyGoalHours > 16) {
      setProfileError('Daily goal hours must be between 0.5 and 16.');
      setProfileMessage('');
      return;
    }
    setProfileError('');
    updateProfile({
      name: name.trim(),
      board,
      grade,
      targetExam: targetExam.trim() || 'Board Finals',
      dailyGoalHours,
      weeklyGoalHours: Math.max(dailyGoalHours, weeklyGoalHours),
    });
    setProfileMessage('Profile saved to Cloud Firestore.');
  };

  const handleExport = async () => {
    setBusyAction(true);
    setBackupError('');
    setBackupMessage('');
    try {
      const json = await exportBackup();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `study-x-${user?.uid.slice(0, 8) ?? 'student'}-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setBackupMessage('Complete version 3 backup exported, including full tutor and dated activity history.');
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Failed to export backup.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      setBackupError(`Backup exceeds the ${MAX_BACKUP_BYTES / (1024 * 1024)} MB size limit.`);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result ?? '');
      try {
        const parsed = parseStudyXBackup(raw);
        setPendingBackup(raw);
        setPendingBackupWarnings(parsed.warnings);
        setBackupError('');
        setBackupMessage('');
        setConfirmImportOpen(true);
      } catch (err) {
        setBackupError(err instanceof Error ? err.message : 'Invalid backup file. No account data was changed.');
      }
    };
    reader.onerror = () => setBackupError('Could not read the selected backup file. No account data was changed.');
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmImport = async () => {
    if (!pendingBackup || busyAction) return;
    setBusyAction(true);
    setConfirmImportOpen(false);
    setBackupError('');
    setBackupMessage('');
    try {
      const warnings = await importBackup(pendingBackup);
      const allWarnings = [...pendingBackupWarnings, ...warnings];
      setBackupMessage(allWarnings.length
        ? `Backup import completed. ${allWarnings.join(' ')}`
        : 'Backup import completed. Existing data was preserved.');
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Backup import failed. Existing data was not cleared.');
    } finally {
      setBusyAction(false);
      setPendingBackup(null);
      setPendingBackupWarnings([]);
    }
  };

  const handleLoadStarter = async () => {
    if (busyAction) return;
    setBusyAction(true);
    setBackupError('');
    setBackupMessage('');
    try {
      await loadStarterCurriculum();
      setBackupMessage('Starter curriculum loaded into your isolated Firestore workspace.');
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Could not load starter curriculum.');
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Settings"
        subtitle="Manage your verified student account, Cloud Firestore workspace, appearance, and backups."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Student Profile Form */}
        <Surface className="p-6 lg:col-span-7">
          <SectionHeader
            title="Student Profile"
            description="Persisted privately in Cloud Firestore under your authenticated user ID."
          />
          <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-name" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Full Name
                </label>
                <input
                  id="prof-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="prof-email" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Authenticated Email (Read-Only)
                </label>
                <input
                  id="prof-email"
                  type="email"
                  readOnly
                  value={user?.email || data.profile.email}
                  className="h-10 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 text-sm text-slate-500 dark:border-slate-800 dark:bg-[#0B1224]/60 dark:text-slate-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-board" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Board / Track
                </label>
                <select
                  id="prof-board"
                  value={board}
                  onChange={(e) => setBoard(e.target.value as EducationBoard)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                >
                  {BOARD_OPTIONS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="prof-grade" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Class / Level
                </label>
                <select
                  id="prof-grade"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
                >
                  {GRADE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="prof-target" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Primary Examination Goal
              </label>
              <input
                id="prof-target"
                value={targetExam}
                onChange={(e) => setTargetExam(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="prof-daily" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Daily Target (hours)
                </label>
                <input
                  id="prof-daily"
                  type="number"
                  step={0.5}
                  min={0.5}
                  max={16}
                  value={dailyGoalHours}
                  onChange={(e) => setDailyGoalHours(Number(e.target.value))}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono-num text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="prof-weekly" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Weekly Target (hours)
                </label>
                <input
                  id="prof-weekly"
                  type="number"
                  step={1}
                  min={1}
                  max={112}
                  value={weeklyGoalHours}
                  onChange={(e) => setWeeklyGoalHours(Number(e.target.value))}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono-num text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-white"
                />
              </div>
            </div>

            {profileError && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">{profileError}</p>
            )}
            {profileMessage && (
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{profileMessage}</p>
            )}

            <button
              type="submit"
              className="h-10 rounded-lg bg-[#3B82F6] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB]"
            >
              Save Profile
            </button>
          </form>
        </Surface>

        {/* Right column: Account, Theme, Data */}
        <div className="space-y-6 lg:col-span-5">
          <Surface className="p-6">
            <SectionHeader
              title="Account Session"
              description="Switch between student accounts cleanly with zero shared state."
            />
            <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-[#0B1224]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Email Verified</span>
                <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {user?.emailVerified ? 'Verified' : 'Pending'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Student UID</span>
                <span className="truncate font-mono text-[11px] text-slate-800 dark:text-slate-200">
                  {user?.uid}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-red-500/40 text-sm font-medium text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"
            >
              <LogOut className="h-4 w-4" />
              Sign Out &amp; Switch Student
            </button>
          </Surface>

          <Surface className="p-6">
            <SectionHeader
              title="Appearance"
              description="Saved per student account in Cloud Firestore."
            />
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-medium transition-colors ${
                  data.theme === 'dark'
                    ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#60A5FA]'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                <Moon className="h-4 w-4" />
                Dark Navy
              </button>
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-medium transition-colors ${
                  data.theme === 'light'
                    ? 'border-[#3B82F6] bg-[#3B82F6]/12 text-[#2563EB]'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Sun className="h-4 w-4" />
                Light Slate
              </button>
            </div>
          </Surface>

          <Surface className="p-6">
            <SectionHeader
              title="Cloud Data & Backups"
              description="Export, import, or reset only this signed-in student's Firestore records."
            />
            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleLoadStarter()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Load Starter Curriculum
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleExport}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Upload className="h-3.5 w-3.5" />
                Import JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setConfirmResetOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-500/40 px-3.5 text-xs font-medium text-red-600 hover:bg-red-500/10 disabled:opacity-60 dark:text-red-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear Account Data
              </button>
            </div>
            {busyAction && (
              <p role="status" aria-live="polite" className="mt-3 text-xs font-medium text-blue-600 dark:text-blue-400">
                Processing this student's Firestore data. Keep this page open until the operation finishes.
              </p>
            )}
            {backupMessage && (
              <p className="mt-3 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                {backupMessage}
              </p>
            )}
            {backupError && (
              <p className="mt-3 text-xs font-medium text-red-600 dark:text-red-400">
                {backupError}
              </p>
            )}
          </Surface>
        </div>
      </div>

      {/* Live Cloud Firestore Isolation Panel */}
      <Surface className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {firebaseStatus.label}
              </h2>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                {firebaseStatus.description}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
            Active · Owner-only rules deployed
          </span>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
                <th className="py-2 pr-4 font-medium">Firestore Path</th>
                <th className="py-2 font-medium">Isolated Student Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {FIRESTORE_SCHEMA_BLUEPRINT.map((row) => (
                <tr key={row.collection}>
                  <td className="py-2.5 pr-4 font-mono text-slate-800 dark:text-blue-300">
                    {row.collection}
                  </td>
                  <td className="py-2.5 text-slate-600 dark:text-slate-400">{row.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Surface>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Clear this student's academic records?"
        description="This permanently deletes this account's subjects, chapters, exam attempts, tasks, schedule blocks, countdowns, resources, tutor history, and activity history. Your sign-in identity and profile document remain. Other student accounts are unaffected."
        confirmLabel={busyAction ? 'Clearing…' : 'Clear My Data'}
        destructive
        confirmDisabled={busyAction}
        cancelDisabled={busyAction}
        onConfirm={() => {
          if (busyAction) return;
          setConfirmResetOpen(false);
          setBusyAction(true);
          setBackupError('');
          setBackupMessage('');
          void resetAllData()
            .then(() => setBackupMessage('Your account records were cleared.'))
            .catch((err: unknown) =>
              setBackupError(err instanceof Error ? err.message : 'Failed to clear records.'),
            )
            .finally(() => setBusyAction(false));
        }}
        onCancel={() => {
          if (!busyAction) setConfirmResetOpen(false);
        }}
      />

      <ConfirmDialog
        open={confirmImportOpen}
        title="Import this backup additively?"
        description={`The validated backup will add records whose IDs are not already present; existing records with matching IDs will be preserved and skipped. Profile preferences may be updated, but this account's identity, email, and current streak will not be imported.${pendingBackupWarnings.length ? ` ${pendingBackupWarnings.join(' ')}` : ''}`}
        confirmLabel={busyAction ? 'Importing…' : 'Import Backup'}
        confirmDisabled={busyAction || !pendingBackup}
        cancelDisabled={busyAction}
        onConfirm={() => void handleConfirmImport()}
        onCancel={() => {
          if (busyAction) return;
          setConfirmImportOpen(false);
          setPendingBackup(null);
          setPendingBackupWarnings([]);
        }}
      />
    </div>
  );
}
