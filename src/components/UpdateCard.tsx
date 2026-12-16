import React from 'react';
import { Linking, Text, View } from 'react-native';
import { useI18n } from '@/lib/i18n';
import { DOWNLOAD_URL, useAppUpdate, useQuietUpdate } from '@/lib/updates';
import { Btn, Card, Expander, IconBox, LinkBtn } from '@/components/ui';
import { C } from '@/lib/theme';

/** Sits under the top bar. Shows nothing unless an update is waiting. */
export function UpdateCard() {
  const { t, lang } = useI18n();
  const { release, dismiss } = useAppUpdate();
  const quiet = useQuietUpdate();

  if (release) {
    const summary = lang === 'hi' ? release.summary_hi : release.summary_en;
    const major = lang === 'hi' ? release.major_hi : release.major_en;
    const minor = lang === 'hi' ? release.minor_hi : release.minor_en;
    const items = [...major, ...minor];
    return (
      <Card style={{ margin: 14, marginBottom: 0, borderWidth: 1.5, borderColor: release.required ? C.warnLine : C.primaryFaint }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <IconBox name="cellphone-arrow-down" tone={release.required ? 'warn' : 'primary'} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: C.ink }}>{t('updateTitle')}</Text>
            <Text style={{ fontSize: 14, color: C.sub, marginTop: 2 }}>
              {summary || t('updateVersion', { v: release.version })}
            </Text>
          </View>
        </View>
        {items.length > 0 ? (
          <Expander label={t('updateWhatsNew')}>
            <View style={{ gap: 6 }}>
              {items.map((x, i) => <Text key={i} style={{ fontSize: 15, color: C.ink }}>• {x}</Text>)}
            </View>
          </Expander>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10, alignItems: 'center' }}>
          <Btn style={{ flex: 1 }} icon="download" label={t('updateNow')} onPress={() => { Linking.openURL(DOWNLOAD_URL).catch(() => {}); }} />
          {release.required ? null : <LinkBtn label={t('updateLater')} onPress={dismiss} />}
        </View>
        <Text style={{ fontSize: 13, color: C.sub, marginTop: 8 }}>{t('updateHelp')}</Text>
      </Card>
    );
  }

  if (quiet.ready) {
    return (
      <Card style={{ margin: 14, marginBottom: 0, borderWidth: 1.5, borderColor: C.primaryFaint }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <IconBox name="auto-fix" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: C.ink }}>{t('quietTitle')}</Text>
            <Text style={{ fontSize: 14, color: C.sub, marginTop: 2 }}>{t('quietDesc')}</Text>
          </View>
        </View>
        <Btn style={{ marginTop: 10 }} icon="restart" label={t('quietNow')} onPress={quiet.restart} />
      </Card>
    );
  }

  return null;
}
