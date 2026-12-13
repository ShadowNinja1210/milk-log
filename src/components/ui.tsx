import React, { useEffect, useState, useSyncExternalStore } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextInput,
  TextInputProps, View, ViewStyle,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialDesignIcons } from '@react-native-vector-icons/material-design-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsMutating, onlineManager } from '@tanstack/react-query';
import { C, R, shadow } from '@/lib/theme';
import { addDays, formatShort } from '@/lib/dates';
import { useI18n } from '@/lib/i18n';

export type IconName = React.ComponentProps<typeof MaterialDesignIcons>['name'];
export const Icon = ({ name, size = 24, color = C.ink }: { name: IconName; size?: number; color?: string }) => (
  <MaterialDesignIcons name={name} size={size} color={color} />
);

/** One picture per kind of item, chosen by how it is sold. */
export const productIcon = (unit: string | undefined): IconName =>
  unit === 'kg' ? 'scale' : unit === 'pack' ? 'package-variant-closed' : 'water';

export function useOnline() {
  return useSyncExternalStore(
    (cb) => onlineManager.subscribe(cb),
    () => onlineManager.isOnline(),
    () => true,
  );
}

export function fmtQty(q: number): string {
  return Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

/** Units are stored as 'L', 'kg', 'pack'; show them in the chosen language. */
export function useUnit(): (unit: string) => string {
  const { t } = useI18n();
  return (unit) => (unit === 'L' ? t('litres') : unit === 'kg' ? t('kilo') : unit === 'pack' ? t('packet') : unit);
}

type Tone = 'primary' | 'ok' | 'warn' | 'danger' | 'muted';
const TONE: Record<Tone, { bg: string; fg: string }> = {
  primary: { bg: C.primarySoft, fg: C.primary },
  ok: { bg: C.okBg, fg: C.ok },
  warn: { bg: C.warnBg, fg: C.warn },
  danger: { bg: C.dangerBg, fg: C.danger },
  muted: { bg: C.muted, fg: C.sub },
};

/** The green bar at the top of every screen. */
export function AppBar({ title, subtitle, onBack, right, children }: {
  title: string; subtitle?: string; onBack?: () => void; right?: React.ReactNode; children?: React.ReactNode;
}) {
  const { t } = useI18n();
  const { top } = useSafeAreaInsets();
  return (
    <View style={[s.bar, { paddingTop: top + 10 }]}>
      <View style={s.barRow}>
        {onBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('back')} onPress={onBack} style={s.back}>
            <Icon name="arrow-left" size={28} color={C.primaryInk} />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={s.barTitle} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={s.barSub} numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

export function Btn({ label, onPress, kind = 'primary', icon, disabled, busy, small, style }: {
  label: string; onPress: () => void; kind?: 'primary' | 'soft' | 'ghost' | 'danger' | 'whatsapp';
  icon?: IconName; disabled?: boolean; busy?: boolean; small?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const bg = { primary: C.primary, soft: C.primarySoft, ghost: C.card, danger: C.dangerBg, whatsapp: C.whatsapp }[kind];
  const fg = { primary: C.primaryInk, soft: C.primary, ghost: C.primary, danger: C.danger, whatsapp: C.primaryInk }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [s.btn, small && s.btnSmall, { backgroundColor: bg, borderColor: kind === 'ghost' ? C.line : bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }, style]}
    >
      {busy ? <ActivityIndicator color={fg} /> : (
        <>
          {icon ? <Icon name={icon} size={small ? 20 : 24} color={fg} /> : null}
          <Text style={[s.btnText, small && { fontSize: 16 }, { color: fg }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (!onPress) return <View style={[s.card, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.card, style, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

export function IconBox({ name, tone = 'primary', size = 46 }: { name: IconName; tone?: Tone; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: TONE[tone].bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={size * 0.56} color={TONE[tone].fg} />
    </View>
  );
}

export function Pill({ text, tone, icon }: { text: string; tone: Tone; icon?: IconName }) {
  return (
    <View style={[s.pill, { backgroundColor: TONE[tone].bg }]}>
      {icon ? <Icon name={icon} size={16} color={TONE[tone].fg} /> : null}
      <Text style={[s.pillText, { color: TONE[tone].fg }]}>{text}</Text>
    </View>
  );
}

/** One square of the summary grid at the top of a screen. */
export function Tile({ icon, label, value, note, solid, tone = 'primary', onPress, style }: {
  icon: IconName; label: string; value: React.ReactNode; note?: string; solid?: boolean; tone?: Tone;
  onPress?: () => void; style?: StyleProp<ViewStyle>;
}) {
  const fg = solid ? C.primaryInk : TONE[tone].fg;
  return (
    <Card onPress={onPress} style={[s.tile, solid && { backgroundColor: C.primary, borderColor: C.primary }, style]}>
      <View style={s.tileHead}>
        <Icon name={icon} size={20} color={fg} />
        <Text style={[s.tileLabel, solid && { color: C.primaryFaint }]}>{label}</Text>
        {onPress ? <Icon name="chevron-right" size={20} color={solid ? C.primaryFaint : C.sub} /> : null}
      </View>
      {typeof value === 'string' || typeof value === 'number'
        ? <Text style={[s.tileValue, { color: solid ? C.primaryInk : C.ink }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
        : value}
      {note ? <Text style={[s.tileNote, solid && { color: C.primaryFaint }]}>{note}</Text> : null}
    </Card>
  );
}

export const Grid = ({ children }: { children: React.ReactNode }) => <View style={s.grid}>{children}</View>;

/** A big button that says what it is and what it does. */
export function ActionTile({ icon, title, desc, onPress, tone = 'primary', wide, style }: {
  icon: IconName; title: string; desc: string; onPress: () => void; tone?: Tone; wide?: boolean; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Card onPress={onPress} style={[s.action, wide ? { flexDirection: 'row', alignItems: 'center', gap: 14 } : { flex: 1, gap: 10 }, style]}>
      <IconBox name={icon} tone={tone} size={wide ? 56 : 50} />
      <View style={wide ? { flex: 1 } : undefined}>
        <Text style={s.actionTitle}>{title}</Text>
        <Text style={s.actionDesc}>{desc}</Text>
      </View>
      {wide ? <Icon name="chevron-right" size={28} color={C.sub} /> : null}
    </Card>
  );
}

export function SectionTitle({ icon, title, desc }: { icon?: IconName; title: string; desc?: string }) {
  return (
    <View style={s.section}>
      {icon ? <IconBox name={icon} size={40} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={s.heading}>{title}</Text>
        {desc ? <Text style={s.actionDesc}>{desc}</Text> : null}
      </View>
    </View>
  );
}

/** A plain text action with a full-size touch area. */
export function LinkBtn({ label, onPress, disabled, tone = 'primary', icon }: {
  label: string; onPress: () => void; disabled?: boolean; tone?: 'primary' | 'danger'; icon?: IconName;
}) {
  const color = tone === 'danger' ? C.danger : C.primary;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={[s.link, disabled && { opacity: 0.4 }]}>
      {icon ? <Icon name={icon} size={20} color={color} /> : null}
      <Text style={[s.linkText, { color }]}>{label}</Text>
    </Pressable>
  );
}

/** Keeps rarely used things out of sight until asked for. */
export function Expander({ label, icon, children }: { label: string; icon?: IconName; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={[s.expander, open && { marginBottom: 12 }]}>
        {icon ? <Icon name={icon} size={24} color={C.primary} /> : null}
        <Text style={s.expanderText}>{label}</Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={26} color={C.sub} />
      </Pressable>
      {open ? children : null}
    </View>
  );
}

export function Stepper({ value, onChange, step = 0.5, min = 0, max = Infinity, disabled, unit, format = fmtQty }: {
  value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number;
  disabled?: boolean; unit?: string; format?: (v: number) => string;
}) {
  const unitName = useUnit();
  const dec = () => onChange(Math.max(min, Math.round((value - step) * 1000) / 1000));
  const inc = () => onChange(Math.min(max, Math.round((value + step) * 1000) / 1000));
  const noDec = disabled || value <= min;
  const noInc = disabled || value >= max;
  return (
    <View style={s.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel="decrease" onPress={dec} disabled={noDec} style={[s.stepBtn, noDec && { opacity: 0.35 }]}>
        <Icon name="minus" size={28} color={C.primary} />
      </Pressable>
      <View style={s.qtyBox}>
        <Text style={s.qty}>{format(value)}</Text>
        {unit ? <Text style={s.unit}>{unitName(unit)}</Text> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="increase" onPress={inc} disabled={noInc} style={[s.stepBtn, noInc && { opacity: 0.35 }]}>
        <Icon name="plus" size={28} color={C.primary} />
      </Pressable>
    </View>
  );
}

export function DateStepper({ label, value, onChange, min, max }: {
  label: string; value: string; onChange: (v: string) => void; min?: string; max?: string;
}) {
  const { lang } = useI18n();
  const arrow = (dir: -1 | 1, off: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={dir < 0 ? 'previous day' : 'next day'} disabled={off} onPress={() => onChange(addDays(value, dir))} style={[s.stepBtn, off && { opacity: 0.35 }]}>
      <Icon name={dir < 0 ? 'chevron-left' : 'chevron-right'} size={30} color={C.primary} />
    </Pressable>
  );
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={s.label}>{label}</Text>
      <View style={[s.stepper, { justifyContent: 'space-between' }]}>
        {arrow(-1, !!min && value <= min)}
        <Text style={s.qty}>{formatShort(value, lang)}</Text>
        {arrow(1, !!max && value >= max)}
      </View>
    </View>
  );
}

export function Chips<T extends string | number>({ options, value, onChange, thirds }: {
  options: { key: T; label: string; icon?: IconName }[]; value: T | null; onChange: (v: T) => void;
  /** Lay the choices out as an even three-column grid. */
  thirds?: boolean;
}) {
  return (
    <View style={s.chips}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(o.key)} style={[s.chip, thirds && s.chipThird, on && s.chipOn]}>
            {o.icon ? <Icon name={o.icon} size={20} color={on ? C.primaryInk : C.primary} /> : null}
            <Text style={[s.chipText, on && { color: C.primaryInk }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field(props: TextInputProps & { label?: string; icon?: IconName }) {
  const { label, icon, style, ...rest } = props;
  return (
    <View style={{ marginBottom: 14 }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <View style={s.inputBox}>
        {icon ? <Icon name={icon} size={22} color={C.sub} /> : null}
        <TextInput placeholderTextColor="#8A968F" {...rest} style={[s.input, style]} />
      </View>
    </View>
  );
}

/** A panel that slides up for one small job, with an obvious way out. */
export function Sheet({ onClose, title, subtitle, children, footer }: {
  onClose: () => void; title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode;
}) {
  const { t } = useI18n();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {/* Android already shrinks a modal's window for the keyboard; padding again would leave a gap. */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[s.backdrop, { paddingTop: top + 24 }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel={t('close')} />
        <View style={[s.sheet, { paddingBottom: bottom + 12 }]}>
          <View style={s.sheetHead}>
            <View style={{ flex: 1 }}>
              <Text style={s.sheetTitle}>{title}</Text>
              {subtitle ? <Text style={s.actionDesc}>{subtitle}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('close')} onPress={onClose} style={s.close}>
              <Icon name="close" size={26} color={C.ink} />
            </Pressable>
          </View>
          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 6 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={{ paddingHorizontal: 18, paddingTop: 10 }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A short explanation shown until the person taps "Got it". */
export function Hint({ id, text }: { id: string; text: string }) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  const key = `milklog.hint.${id}`;
  useEffect(() => { AsyncStorage.getItem(key).then((v) => setShow(v !== '1')).catch(() => {}); }, [key]);
  if (!show) return null;
  return (
    <View style={s.hint}>
      <Icon name="lightbulb-on-outline" size={26} color={C.primary} />
      <View style={{ flex: 1 }}>
        <Text style={s.hintText}>{text}</Text>
        <Pressable accessibilityRole="button" onPress={() => { setShow(false); AsyncStorage.setItem(key, '1').catch(() => {}); }} style={s.gotIt}>
          <Text style={s.linkText}>{t('gotIt')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function Empty({ icon, text, children }: { icon: IconName; text: string; children?: React.ReactNode }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, gap: 14 }}>
      <IconBox name={icon} size={84} />
      <Text style={{ textAlign: 'center', color: C.sub, fontSize: 17, lineHeight: 25, paddingHorizontal: 12 }}>{text}</Text>
      {children ? <View style={{ alignSelf: 'stretch', gap: 10 }}>{children}</View> : null}
    </View>
  );
}

export const Loading = () => <ActivityIndicator size="large" style={{ marginTop: 48 }} color={C.primary} />;

export function StatusBanner() {
  const { t } = useI18n();
  const online = useOnline();
  const pending = useIsMutating({ predicate: (m) => m.state.isPaused || m.state.failureCount > 0 });
  if (online && pending === 0) return null;
  return (
    <View style={s.banner}>
      <Icon name={online ? 'cloud-sync-outline' : 'wifi-off'} size={20} color={C.warn} />
      <Text style={s.bannerText}>
        {!online ? t('offline') : t('pending')}{pending > 0 ? ` (${pending})` : ''}
      </Text>
    </View>
  );
}

export const s = StyleSheet.create({
  bar: { backgroundColor: C.primary, paddingHorizontal: 16, paddingBottom: 14, gap: 12 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  barTitle: { color: C.primaryInk, fontSize: 24, fontWeight: '800' },
  barSub: { color: C.primaryFaint, fontSize: 15, fontWeight: '600', marginTop: 1 },
  back: { width: 48, height: 48, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  btn: { minHeight: 56, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 10, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  btnSmall: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12 },
  btnText: { fontSize: 18, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  card: { backgroundColor: C.card, borderRadius: R, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: C.line, ...shadow },
  grid: { flexDirection: 'row', gap: 12, marginBottom: 12, alignItems: 'stretch' },
  tile: { flex: 1, marginBottom: 0, padding: 14, gap: 6 },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tileLabel: { flex: 1, fontSize: 14, fontWeight: '700', color: C.sub },
  tileValue: { fontSize: 30, fontWeight: '800' },
  tileNote: { fontSize: 13, color: C.sub, fontWeight: '600' },
  action: { marginBottom: 0 },
  actionTitle: { fontSize: 18, fontWeight: '800', color: C.ink },
  actionDesc: { fontSize: 14, lineHeight: 20, color: C.sub, marginTop: 2 },
  section: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  heading: { fontWeight: '800', fontSize: 19, color: C.ink },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, alignSelf: 'flex-start' },
  pillText: { fontSize: 14, fontWeight: '700' },
  link: { minHeight: 48, flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8 },
  linkText: { color: C.primary, fontWeight: '700', fontSize: 16 },
  expander: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: R, borderWidth: 1, borderColor: C.line, paddingHorizontal: 16, ...shadow },
  expanderText: { flex: 1, fontSize: 17, fontWeight: '800', color: C.ink },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepBtn: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' },
  qtyBox: { minWidth: 78, alignItems: 'center', paddingHorizontal: 4 },
  qty: { textAlign: 'center', fontSize: 24, fontWeight: '800', color: C.ink },
  unit: { fontSize: 13, color: C.sub, fontWeight: '600', marginTop: -2 },
  label: { fontSize: 16, color: C.ink, marginBottom: 8, fontWeight: '700' },
  inputBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14, backgroundColor: C.card },
  input: { flex: 1, minHeight: 56, fontSize: 19, color: C.ink, padding: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  chip: { minHeight: 52, minWidth: 56, flexDirection: 'row', gap: 6, paddingHorizontal: 18, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card },
  chipThird: { width: '31%', flexGrow: 1, maxWidth: '32%', minHeight: 58 },
  chipOn: { backgroundColor: C.primary, borderColor: C.primary },
  chipText: { fontWeight: '800', color: C.ink, fontSize: 17 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000080' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, flexShrink: 1 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 14 },
  sheetTitle: { fontSize: 22, fontWeight: '800', color: C.ink },
  close: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.muted, alignItems: 'center', justifyContent: 'center' },
  hint: { flexDirection: 'row', gap: 12, backgroundColor: C.primarySoft, borderRadius: R, padding: 14, marginBottom: 12 },
  hintText: { color: C.ink, fontSize: 16, lineHeight: 24 },
  gotIt: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  banner: { flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center', backgroundColor: C.warnBg, paddingVertical: 10, paddingHorizontal: 14 },
  bannerText: { color: C.warn, fontWeight: '700', fontSize: 15, textAlign: 'center', flexShrink: 1 },
});
