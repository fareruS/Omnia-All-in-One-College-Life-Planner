import { describe, it, expect } from 'vitest';
import {
  sortArchivedClasses,
  mapScheduleArchiveRow,
} from '@/features/schedule/data/scheduleService';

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
});
