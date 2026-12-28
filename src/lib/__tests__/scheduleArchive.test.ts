import { describe, it, expect } from 'vitest';
import {
  sortArchivedClasses,
  mapScheduleArchiveRow,
  summarizeScheduleArchive,
} from '@/features/schedule/data/scheduleService';
import { extractProposalFromResponse } from '@/features/ask-omni/aiIntentParser';
import { validateProposal } from '@/features/ask-omni/proposalValidator';

describe('scheduleArchive helpers', () => {
  it('sorts archived classes by Indonesian weekday (Senin..Minggu) then start time', () => {
    const sorted = sortArchivedClasses([
      { nama_kelas: 'Etika', kode: 'ET101', hari: 'rabu', jam_mulai: '13:00' },
      { nama_kelas: 'PBO', kode: 'IF201', hari: 'senin', jam_mulai: '10:00' },
      { nama_kelas: 'Kalkulus', kode: 'MA101', hari: 'senin', jam_mulai: '08:00' },
      { nama_kelas: 'Olahraga', kode: 'OR100', hari: 'minggu', jam_mulai: '07:00' },
    ]);

    expect(sorted.map((c) => c.kode)).toEqual(['MA101', 'IF201', 'ET101', 'OR100']);
  });

  it('maps database row into a sorted ScheduleArchive with accurate count', () => {
    const archive = mapScheduleArchiveRow({
      id: 'arc-1',
      semester_name: 'Semester Ganjil 2026',
      class_count: 2,
      archived_at: '2026-12-28T00:00:00Z',
      classes_snapshot: [
        { nama_kelas: 'Basdat', kode: 'IF202', hari: 'jumat', jam_mulai: '09:00' },
        { nama_kelas: 'Algoritma', kode: 'IF101', hari: 'selasa', jam_mulai: '08:00' },
      ],
    });

    expect(archive).toMatchObject({
      id: 'arc-1',
      semesterName: 'Semester Ganjil 2026',
      classCount: 2,
      archivedAt: '2026-12-28T00:00:00Z',
    });
    expect(archive.classes.map((c) => c.kode)).toEqual(['IF101', 'IF202']);
  });

  it('summarizes archived schedule courses, weekly hours, days, and instructors', () => {
    const summary = summarizeScheduleArchive({
      id: 'arc-2',
      semesterName: 'Semester Genap 2026',
      classCount: 3,
      archivedAt: '2026-12-28T00:00:00Z',
      classes: [
        {
          nama_kelas: 'PBO',
          kode: 'IF201',
          hari: 'senin',
          jam_mulai: '08:00',
          jam_selesai: '10:00',
          instructor: 'Dr. Budi',
        },
        {
          nama_kelas: 'PBO',
          kode: 'IF201',
          hari: 'rabu',
          jam_mulai: '08:00',
          jam_selesai: '09:30',
          instructor: 'Dr. Budi',
        },
        {
          nama_kelas: 'Basis Data',
          kode: 'IF202',
          hari: 'kamis',
          jam_mulai: '13:00',
          jam_selesai: '15:00',
          instructor: 'Prof. Siti',
        },
      ],
    });

    expect(summary.uniqueCourseCount).toBe(2);
    expect(summary.sessionCount).toBe(3);
    expect(summary.totalWeeklyHours).toBe(5.5);
    expect(summary.activeDays).toEqual(['senin', 'rabu', 'kamis']);
    expect(summary.instructors).toEqual(['Dr. Budi', 'Prof. Siti']);
  });

  it('extracts and validates archive_schedule proposals from Ask Omni', () => {
    const proposal = extractProposalFromResponse({
      reply: 'Saya siapkan arsip jadwal semester ini.',
      proposedAction: {
        type: 'archive_schedule',
        title: 'Semester Ganjil 2026',
        semesterName: 'Semester Ganjil 2026',
      },
    });

    expect(proposal).toMatchObject({
      type: 'archive_schedule',
      title: 'Semester Ganjil 2026',
      semesterName: 'Semester Ganjil 2026',
    });
    expect(validateProposal(proposal!, 'id').valid).toBe(true);
    expect(validateProposal({ type: 'archive_schedule', title: '   ', semesterName: '   ' }, 'id').valid).toBe(false);
    expect(extractProposalFromResponse({
      reply: 'unknown',
      proposedAction: { type: 'unknown_future_type' as never, title: 'Test' },
    })).toBeNull();
  });
});
