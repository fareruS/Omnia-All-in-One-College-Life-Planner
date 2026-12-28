import { useState, useEffect, useCallback } from 'react';
import { Archive, RotateCcw, Trash2, ChevronDown, ChevronUp, BookOpen, Clock, Users } from 'lucide-react';
import { Modal } from '@/components/Modal';
import { useToast } from '@/components/Toast';
import { useLanguage } from '@/lib/useLanguage';
import * as ds from '@/lib/dataService';
import type { ScheduleArchive } from '@/types';

interface ScheduleArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeClassCount: number;
  defaultSemesterName?: string;
}

const DAY_LABELS: Record<string, { id: string; en: string }> = {
  senin: { id: 'Senin', en: 'Mon' },
  selasa: { id: 'Selasa', en: 'Tue' },
  rabu: { id: 'Rabu', en: 'Wed' },
  kamis: { id: 'Kamis', en: 'Thu' },
  jumat: { id: 'Jumat', en: 'Fri' },
  sabtu: { id: 'Sabtu', en: 'Sat' },
  minggu: { id: 'Minggu', en: 'Sun' },
};

function suggestedSemesterName(isId: boolean, fallback?: string): string {
  if (fallback?.trim()) return fallback.trim();
  const now = new Date();
  const year = now.getFullYear();
  const isOddTerm = now.getMonth() >= 6;
  if (isId) return `Semester ${isOddTerm ? 'Ganjil' : 'Genap'} ${year}`;
  return `${isOddTerm ? 'Fall' : 'Spring'} ${year}`;
}

export function ScheduleArchiveModal({
  isOpen,
  onClose,
  activeClassCount,
  defaultSemesterName,
}: ScheduleArchiveModalProps) {
  const lang = useLanguage();
  const isId = lang === 'id';
  const { showToast } = useToast();

  const [semesterName, setSemesterName] = useState('');
  const [archives, setArchives] = useState<ScheduleArchive[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [busyArchiveId, setBusyArchiveId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [restorePromptId, setRestorePromptId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loadArchives = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const list = await ds.listScheduleArchives();
      setArchives(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat arsip jadwal.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setSemesterName(suggestedSemesterName(isId, defaultSemesterName));
      setRestorePromptId(null);
      setDeleteConfirmId(null);
      setExpandedId(null);
      void loadArchives();
    }
  }, [isOpen, isId, defaultSemesterName, loadArchives]);

  const handleArchiveCurrent = async () => {
    const trimmed = semesterName.trim();
    if (!trimmed || activeClassCount === 0 || isArchiving) return;
    setIsArchiving(true);
    setError('');
    try {
      const created = await ds.archiveCurrentSchedule(trimmed);
      setArchives((prev) => [created, ...prev]);
      showToast({
        message: isId
          ? `Jadwal "${created.semesterName}" (${created.classCount} kelas) diarsipkan`
          : `Archived "${created.semesterName}" (${created.classCount} classes)`,
        type: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengarsipkan jadwal.');
    } finally {
      setIsArchiving(false);
    }
  };

  const handleRestore = async (archive: ScheduleArchive, replaceCurrent: boolean) => {
    setBusyArchiveId(archive.id);
    setError('');
    try {
      const restoredCount = await ds.restoreScheduleArchive(archive.id, replaceCurrent);
      setRestorePromptId(null);
      showToast({
        message: isId
          ? `Jadwal "${archive.semesterName}" dipulihkan (${restoredCount} kelas)`
          : `Restored "${archive.semesterName}" (${restoredCount} classes)`,
        type: 'success',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memulihkan jadwal.');
    } finally {
      setBusyArchiveId(null);
    }
  };

  const handleDelete = async (archive: ScheduleArchive) => {
    setBusyArchiveId(archive.id);
    setError('');
    try {
      await ds.deleteScheduleArchive(archive.id);
      setArchives((prev) => prev.filter((item) => item.id !== archive.id));
      setDeleteConfirmId(null);
      showToast({
        message: isId
          ? `Arsip "${archive.semesterName}" dihapus`
          : `Archive "${archive.semesterName}" deleted`,
        type: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus arsip.');
    } finally {
      setBusyArchiveId(null);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isId ? 'Arsip Jadwal Semester' : 'Semester Schedule Archive'}
      maxWidth="600px"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* Archive Current Schedule Box */}
        <div
          style={{
            padding: '1rem',
            borderRadius: 12,
            background: 'var(--surface-container)',
            border: '1px solid var(--outline-variant)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Archive size={16} color="var(--primary)" aria-hidden="true" />
              <span style={{ fontWeight: 700, fontSize: '0.9375rem' }}>
                {isId ? 'Arsipkan Jadwal Aktif' : 'Archive Current Schedule'}
              </span>
            </div>
            <span
              className="badge tabular-nums"
              style={{
                background: 'var(--surface-container-highest)',
                color: 'var(--on-surface-variant)',
                fontSize: '0.75rem',
                fontWeight: 600,
              }}
            >
              {activeClassCount} {isId ? 'kelas aktif' : 'active classes'}
            </span>
          </div>

          <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--on-surface-variant)', lineHeight: 1.45 }}>
            {isId
              ? 'Simpan semua kelas aktif saat ini ke arsip semester, lalu kosongkan jadwal aktif untuk semester baru. Tugas & catatan tetap aman.'
              : 'Save all active classes as a semester snapshot and clear your active timetable for a new term. Tasks and notes stay intact.'}
          </p>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <label htmlFor="archive-semester-name" className="sr-only">
              {isId ? 'Nama semester' : 'Semester name'}
            </label>
            <input
              id="archive-semester-name"
              type="text"
              value={semesterName}
              onChange={(e) => setSemesterName(e.target.value)}
              placeholder={isId ? 'cth. Semester Ganjil 2026' : 'e.g. Fall 2026'}
              maxLength={120}
              style={{ flex: 1, minWidth: 200 }}
            />
            <button
              type="button"
              className="btn-primary min-touch-target"
              disabled={activeClassCount === 0 || !semesterName.trim() || isArchiving}
              onClick={() => void handleArchiveCurrent()}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.375rem' }}
            >
              <Archive size={14} aria-hidden="true" />
              {isArchiving
                ? isId
                  ? 'Mengarsipkan...'
                  : 'Archiving...'
                : isId
                  ? 'Arsipkan Jadwal'
                  : 'Archive Schedule'}
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            style={{
              padding: '0.625rem 0.875rem',
              borderRadius: 8,
              background: 'var(--error-container, #fee2e2)',
              color: 'var(--error)',
              fontSize: '0.8125rem',
              fontWeight: 500,
            }}
          >
            {error}
          </div>
        )}

        {/* Saved Archives List */}
        <div>
          <div
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: 'var(--on-surface-variant)',
              marginBottom: '0.625rem',
            }}
          >
            {isId ? 'Riwayat Arsip Semester' : 'Archived Semesters'}
          </div>

          {isLoading ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--on-surface-variant)', fontSize: '0.875rem' }}>
              {isId ? 'Memuat arsip...' : 'Loading archives...'}
            </div>
          ) : archives.length === 0 ? (
            <div
              style={{
                padding: '1.5rem',
                textAlign: 'center',
                borderRadius: 10,
                border: '1px dashed var(--outline-variant)',
                color: 'var(--on-surface-variant)',
                fontSize: '0.8125rem',
              }}
            >
              {isId
                ? 'Belum ada jadwal semester yang diarsipkan.'
                : 'No archived semester schedules yet.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
              {archives.map((archive) => {
                const isExpanded = expandedId === archive.id;
                const isBusy = busyArchiveId === archive.id;
                const dateLabel = new Date(archive.archivedAt).toLocaleDateString(
                  isId ? 'id-ID' : 'en-US',
                  { day: 'numeric', month: 'short', year: 'numeric' }
                );

                return (
                  <div
                    key={archive.id}
                    style={{
                      border: '1px solid var(--outline-variant)',
                      borderRadius: 10,
                      padding: '0.875rem',
                      background: 'var(--surface-container-lowest)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.625rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.9375rem', color: 'var(--on-surface)' }}>
                          {archive.semesterName}
                        </div>
                        <div className="tabular-nums" style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)', marginTop: '0.125rem' }}>
                          {archive.classCount} {isId ? 'kelas' : 'classes'} · {isId ? 'Diarsipkan' : 'Archived'} {dateLabel}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => setExpandedId(isExpanded ? null : archive.id)}
                          style={{ fontSize: '0.75rem', padding: '0.3rem 0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                        >
                          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          {isId ? (isExpanded ? 'Tutup' : 'Lihat') : isExpanded ? 'Hide' : 'View'}
                        </button>

                        <button
                          type="button"
                          className="btn-outline"
                          disabled={isBusy}
                          onClick={() => {
                            if (activeClassCount === 0) {
                              void handleRestore(archive, false);
                            } else {
                              setRestorePromptId(restorePromptId === archive.id ? null : archive.id);
                              setDeleteConfirmId(null);
                            }
                          }}
                          style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                        >
                          <RotateCcw size={13} aria-hidden="true" />
                          {isId ? 'Pulihkan' : 'Restore'}
                        </button>

                        {deleteConfirmId === archive.id ? (
                          <div style={{ display: 'inline-flex', gap: '0.25rem' }}>
                            <button
                              type="button"
                              className="btn-outline"
                              disabled={isBusy}
                              onClick={() => void handleDelete(archive)}
                              style={{ fontSize: '0.75rem', padding: '0.3rem 0.55rem', color: 'var(--error)', borderColor: 'var(--error)' }}
                            >
                              {isId ? 'Ya, Hapus' : 'Delete'}
                            </button>
                            <button
                              type="button"
                              className="btn-ghost"
                              onClick={() => setDeleteConfirmId(null)}
                              style={{ fontSize: '0.75rem', padding: '0.3rem 0.45rem' }}
                            >
                              {isId ? 'Batal' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="btn-ghost"
                            disabled={isBusy}
                            onClick={() => {
                              setDeleteConfirmId(archive.id);
                              setRestorePromptId(null);
                            }}
                            aria-label={isId ? `Hapus arsip ${archive.semesterName}` : `Delete ${archive.semesterName}`}
                            style={{ padding: '0.3rem 0.45rem', color: 'var(--error)' }}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    {restorePromptId === archive.id && (
                      <div
                        style={{
                          padding: '0.625rem 0.75rem',
                          borderRadius: 8,
                          background: 'var(--surface-container)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.5rem',
                          fontSize: '0.8125rem',
                        }}
                      >
                        <span>
                          {isId
                            ? `Jadwal aktif masih berisi ${activeClassCount} kelas. Pilih cara memulihkan:`
                            : `You have ${activeClassCount} active classes. How would you like to restore?`}
                        </span>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn-outline"
                            disabled={isBusy}
                            onClick={() => void handleRestore(archive, false)}
                            style={{ fontSize: '0.75rem', padding: '0.3rem 0.65rem' }}
                          >
                            {isId ? 'Gabungkan ke jadwal aktif' : 'Merge with active'}
                          </button>
                          <button
                            type="button"
                            className="btn-primary"
                            disabled={isBusy}
                            onClick={() => void handleRestore(archive, true)}
                            style={{ fontSize: '0.75rem', padding: '0.3rem 0.65rem' }}
                          >
                            {isId ? 'Ganti jadwal aktif' : 'Replace active'}
                          </button>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => setRestorePromptId(null)}
                            style={{ fontSize: '0.75rem', padding: '0.3rem 0.55rem' }}
                          >
                            {isId ? 'Batal' : 'Cancel'}
                          </button>
                        </div>
                      </div>
                    )}

                    {isExpanded && (() => {
                      const summary = ds.summarizeScheduleArchive(archive);
                      return (
                        <div
                          style={{
                            borderTop: '1px solid var(--outline-variant)',
                            paddingTop: '0.75rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.75rem',
                          }}
                        >
                          {/* Semester Summary Strip */}
                          <div
                            style={{
                              padding: '0.75rem',
                              borderRadius: 8,
                              background: 'var(--surface-container)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '0.5rem',
                            }}
                          >
                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                                gap: '0.5rem',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.8125rem', fontWeight: 700 }}>
                                <BookOpen size={14} color="var(--primary)" aria-hidden="true" />
                                <span className="tabular-nums">
                                  {summary.uniqueCourseCount} {isId ? 'matkul' : 'courses'}
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.8125rem', fontWeight: 700 }}>
                                <Clock size={14} color="var(--primary)" aria-hidden="true" />
                                <span className="tabular-nums">
                                  {summary.totalWeeklyHours} {isId ? 'jam/mg' : 'hrs/wk'}
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.8125rem', fontWeight: 700 }}>
                                <Users size={14} color="var(--primary)" aria-hidden="true" />
                                <span className="tabular-nums">
                                  {summary.sessionCount} {isId ? 'sesi' : 'sessions'}
                                </span>
                              </div>
                            </div>

                            {summary.activeDays.length > 0 && (
                              <div style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>
                                <strong>{isId ? 'Hari aktif:' : 'Active days:'}</strong>{' '}
                                {summary.activeDays
                                  .map((d) => DAY_LABELS[d]?.[isId ? 'id' : 'en'] || d)
                                  .join(', ')}
                              </div>
                            )}

                            {summary.instructors.length > 0 && (
                              <div style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)' }}>
                                <strong>{isId ? 'Dosen:' : 'Instructors:'}</strong>{' '}
                                {summary.instructors.join(', ')}
                              </div>
                            )}
                          </div>

                          {/* Detailed Class Timetable List */}
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
                            {archive.classes.map((cls, idx) => {
                              const dayLabel =
                                DAY_LABELS[cls.hari.toLowerCase()]?.[isId ? 'id' : 'en'] || cls.hari;
                              return (
                                <div
                                  key={`${cls.kode}-${cls.hari}-${cls.jam_mulai}-${idx}`}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '0.5rem',
                                    fontSize: '0.8125rem',
                                    padding: '0.45rem 0.6rem',
                                    borderRadius: 8,
                                    background: 'var(--surface-container-low)',
                                    flexWrap: 'wrap',
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                                    <span
                                      style={{
                                        width: 8,
                                        height: 8,
                                        borderRadius: 2,
                                        background: cls.warna || 'var(--primary)',
                                        flexShrink: 0,
                                      }}
                                    />
                                    <div style={{ minWidth: 0 }}>
                                      <div style={{ fontWeight: 600, color: 'var(--on-surface)' }}>
                                        {cls.kode ? `${cls.kode} · ` : ''}{cls.nama_kelas}
                                      </div>
                                      {(cls.instructor || cls.tipe) && (
                                        <div style={{ fontSize: '0.72rem', color: 'var(--on-surface-variant)' }}>
                                          {[cls.tipe, cls.instructor].filter(Boolean).join(' · ')}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  <div className="tabular-nums" style={{ fontSize: '0.75rem', color: 'var(--on-surface-variant)', flexShrink: 0 }}>
                                    {dayLabel}, {cls.jam_mulai}{cls.jam_selesai ? `–${cls.jam_selesai}` : ''}
                                    {cls.ruangan ? ` · ${cls.ruangan}` : ''}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
