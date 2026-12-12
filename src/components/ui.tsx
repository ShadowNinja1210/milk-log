import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { useIsMutating, onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { C, R } from '@/lib/theme';
import { addDays, formatShort } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';

export function useOnline() {
  return useSyncExternalStore(
    (cb) => onlineManager.subscribe(cb),
    () => onlineManager.isOnline(),
    () => true,
  );
}

export function Btn({ label, onPress, kind = 'primary', disabled, busy, style }: {
  label: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean; busy?: boolean; style?: ViewStyle;
}) {
  const bg = kind === 'primary' ? C.primary : kind === 'danger' ? C.danger : 'transparent';
  const color = kind === 'ghost' ? C.primary : C.primaryInk;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1, borderColor: kind === 'ghost' ? C.primary : bg }, style]}
    >
      {busy ? <ActivityIndicator color={color} /> : <Text style={[s.btnText, { color }]}>{label}</Text>}
    </Pressable>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Badge({ text, tone }: { text: string; tone: 'ok' | 'warn' | 'muted' }) {
  const bg = tone === 'ok' ? C.okBg : tone === 'warn' ? C.warnBg : '#ECEAE3';
  const fg = tone === 'ok' ? C.ok : tone === 'warn' ? C.warn : C.sub;
  return (
    <View style={[s.badge, { backgroundColor: bg }]}>
      <Text style={[s.badgeText, { color: fg }]}>{text}</Text>
    </View>
  );
}

export function fmtQty(q: number): string {
  return Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export function Stepper({ value, onChange, step = 0.5, min = 0, max = Infinity, disabled, unit, format = fmtQty }: {
  value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number;
  disabled?: boolean; unit?: string; format?: (v: number) => string;
}) {
  const dec = () => onChange(Math.max(min, Math.round((value - step) * 1000) / 1000));
  const inc = () => onChange(Math.min(max, Math.round((value + step) * 1000) / 1000));
  const noDec = disabled || value <= min;
  const noInc = disabled || value >= max;
  return (
    <View style={s.stepper}>
      <Pressable accessibilityLabel="decrease" onPress={dec} disabled={noDec} style={[s.stepBtn, noDec && { opacity: 0.35 }]}>
        <Text style={s.stepTxt}>−</Text>
      </Pressable>
      <Text style={s.qty}>{format(value)}{unit ? ` ${unit}` : ''}</Text>
      <Pressable accessibilityLabel="increase" onPress={inc} disabled={noInc} style={[s.stepBtn, noInc && { opacity: 0.35 }]}>
        <Text style={s.stepTxt}>+</Text>
      </Pressable>
    </View>
  );
}

export function DateStepper({ label, value, onChange, min, max }: {
  label: string; value: string; onChange: (v: string) => void; min?: string; max?: string;
}) {
  const { lang } = useI18n();
  const arrow = (dir: -1 | 1, off: boolean) => (
    <Pressable accessibilityLabel={dir < 0 ? 'previous day' : 'next day'} disabled={off} onPress={() => onChange(addDays(value, dir))} style={[s.stepBtn, off && { opacity: 0.35 }]}>
      <Text style={s.stepTxt}>{dir < 0 ? '‹' : '›'}</Text>
    </Pressable>
  );
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.label}>{label}</Text>
      <View style={[s.stepper, { justifyContent: 'space-between' }]}>
        {arrow(-1, !!min && value <= min)}
        <Text style={s.qty}>{formatShort(value, lang)}</Text>
        {arrow(1, !!max && value >= max)}
      </View>
    </View>
  );
}

export function Chips<T extends string | number>({ options, value, onChange }: {
  options: { key: T; label: string }[]; value: T | null; onChange: (v: T) => void;
}) {
  return (
    <View style={s.chips}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(o.key)} style={[s.chip, on && s.chipOn]}>
            <Text style={[s.chipText, on && { color: C.primaryInk }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Heading({ children }: { children: React.ReactNode }) {
  return <Text style={s.heading}>{children}</Text>;
}

export function Field(props: TextInputProps & { label?: string }) {
  const { label, style, ...rest } = props;
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <TextInput placeholderTextColor="#9AA3AA" {...rest} style={[s.input, style]} />
    </View>
  );
}

export function StatusBanner() {
  const { t } = useI18n();
  const online = useOnline();
  const pending = useIsMutating({ predicate: (m) => m.state.isPaused || m.state.failureCount > 0 });
  if (online && pending === 0) return null;
  return (
    <View style={s.banner}>
      <Text style={s.bannerText}>
        {!online ? t('offline') : t('pending')}{pending > 0 ? ` (${pending})` : ''}
      </Text>
    </View>
  );
}

export function Centered({ children }: { children: React.ReactNode }) {
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: C.bg }}>{children}</View>;
}

export const s = StyleSheet.create({
  btn: { minHeight: 48, borderRadius: R, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  btnText: { fontSize: 16, fontWeight: '600' },
  card: { backgroundColor: C.card, borderRadius: R, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: C.line },
  badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '600' },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#EAF2F5', alignItems: 'center', justifyContent: 'center' },
  stepTxt: { fontSize: 24, color: C.primary, fontWeight: '700', marginTop: -2 },
  qty: { minWidth: 70, textAlign: 'center', fontSize: 17, fontWeight: '700', color: C.ink },
  label: { fontSize: 13, color: C.sub, marginBottom: 4, fontWeight: '600' },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: C.line, borderRadius: 12, paddingHorizontal: 14, fontSize: 16, color: C.ink, backgroundColor: '#fff' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: C.primary, borderColor: C.primary },
  chipText: { fontWeight: '600', color: C.ink },
  heading: { fontWeight: '700', fontSize: 16, color: C.ink, marginBottom: 8 },
  banner: { backgroundColor: C.warnBg, paddingVertical: 8, paddingHorizontal: 14 },
  bannerText: { color: C.warn, fontWeight: '600', fontSize: 13, textAlign: 'center' },
});
