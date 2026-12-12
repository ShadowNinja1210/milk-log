import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { useIsMutating, onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { C, R } from '@/lib/theme';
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

export function Stepper({ value, onChange, step = 0.5, disabled, unit }: {
  value: number; onChange: (v: number) => void; step?: number; disabled?: boolean; unit?: string;
}) {
  const dec = () => onChange(Math.max(0, Math.round((value - step) * 1000) / 1000));
  const inc = () => onChange(Math.round((value + step) * 1000) / 1000);
  return (
    <View style={s.stepper}>
      <Pressable accessibilityLabel="decrease" onPress={dec} disabled={disabled || value <= 0} style={[s.stepBtn, (disabled || value <= 0) && { opacity: 0.35 }]}>
        <Text style={s.stepTxt}>−</Text>
      </Pressable>
      <Text style={s.qty}>{fmtQty(value)}{unit ? ` ${unit}` : ''}</Text>
      <Pressable accessibilityLabel="increase" onPress={inc} disabled={disabled} style={[s.stepBtn, disabled && { opacity: 0.35 }]}>
        <Text style={s.stepTxt}>+</Text>
      </Pressable>
    </View>
  );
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
  const pending = useIsMutating({ predicate: (m) => m.state.isPaused });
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
  banner: { backgroundColor: C.warnBg, paddingVertical: 8, paddingHorizontal: 14 },
  bannerText: { color: C.warn, fontWeight: '600', fontSize: 13, textAlign: 'center' },
});
