/** 2026-12-18: birthday dates (day and month, São Paulo time). */
import { describe, expect, it } from 'vitest';
import { birthdayLabel, daysUntil, isValidBirthday, spToday } from '@/lib/birthdays';

describe('isValidBirthday', () => {
  it('takes real days of real months, 29 February included', () => {
    expect(isValidBirthday(2, 29)).toBe(true);
    expect(isValidBirthday(12, 31)).toBe(true);
    expect(isValidBirthday(2, 30)).toBe(false);
    expect(isValidBirthday(4, 31)).toBe(false);
    expect(isValidBirthday(13, 1)).toBe(false);
    expect(isValidBirthday(0, 1)).toBe(false);
    expect(isValidBirthday(5, 0)).toBe(false);
    expect(isValidBirthday(5, 1.5)).toBe(false);
  });
});

describe('daysUntil', () => {
  // 18 Dec 2026, 01:27 in São Paulo (04:27 UTC)
  const now = new Date('2026-12-18T04:27:00Z');
  it('counts from today in São Paulo', () => {
    expect(spToday(now)).toEqual({ year: 2026, month: 12, day: 18 });
    expect(daysUntil(12, 18, now)).toBe(0);
    expect(daysUntil(12, 19, now)).toBe(1);
    expect(daysUntil(12, 31, now)).toBe(13);
    expect(daysUntil(1, 1, now)).toBe(14);
    expect(daysUntil(12, 17, now)).toBe(364);
  });
  it('late at night in São Paulo is still that day, though UTC is the next', () => {
    const lateNight = new Date('2026-12-19T02:30:00Z'); // 18 Dec, 23:30 in São Paulo
    expect(daysUntil(12, 18, lateNight)).toBe(0);
  });
  it('29 February falls on the 28th in years without it', () => {
    expect(daysUntil(2, 29, now)).toBe(daysUntil(2, 28, now)); // 2027 has no 29 Feb
    expect(daysUntil(2, 29, new Date('2028-02-01T15:00:00Z'))).toBe(28); // 2028 does
  });
  it('labels in Portuguese', () => {
    expect(birthdayLabel(12, 18)).toBe('18 de dezembro');
    expect(birthdayLabel(3, 1)).toBe('1 de março');
  });
});
