import React from 'react';
import { Text, View } from 'react-native';
import { useI18n } from '@/lib/i18n';
import { Chips, Stepper, s } from './ui';
import { C } from '@/lib/theme';

const toMinutes = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
const toTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}:00`;

function clock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export function CutoffFields({ time, daysBefore, onChange }: {
  time: string; daysBefore: number; onChange: (next: { time: string; daysBefore: number }) => void;
}) {
  const { t } = useI18n();
  return (
    <View>
      <Text style={s.label}>{t('cutoffDay')}</Text>
      <Chips
        options={[0, 1, 2, 3].map((n) => ({ key: n, label: n === 0 ? t('sameDay') : t('daysBefore', { n }) }))}
        value={daysBefore}
        onChange={(n) => onChange({ time, daysBefore: n })}
      />
      <Text style={s.label}>{t('cutoffTime')}</Text>
      <View style={{ marginBottom: 14, alignItems: 'center' }}>
        <Stepper value={toMinutes(time)} step={30} max={23 * 60 + 30} format={clock} onChange={(m) => onChange({ time: toTime(m), daysBefore })} />
      </View>
      <Text style={{ fontSize: 16, lineHeight: 24, color: C.ink, backgroundColor: C.primarySoft, borderRadius: 12, padding: 12, marginBottom: 14 }}>
        {t('cutoffExample', { day: t((['day0', 'day1', 'day2', 'day3'] as const)[daysBefore] ?? 'day1'), time: clock(toMinutes(time)) })}
      </Text>
    </View>
  );
}

export function BillingDayField({ day, onChange }: { day: number; onChange: (d: number) => void }) {
  return <Stepper value={day} step={1} min={1} max={28} onChange={onChange} />;
}
