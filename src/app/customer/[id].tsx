import React, { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useMutation } from '@tanstack/react-query';
import { useCustomers, useProducts, useStandingOrders } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { MUT, type StandingVars } from '@/lib/query';
import { useI18n } from '@/lib/i18n';
import { Btn, Card, StatusBanner, Stepper } from '@/components/ui';
import { C } from '@/lib/theme';

export default function CustomerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const customers = useCustomers();
  const products = useProducts();
  const standing = useStandingOrders(id);
  const setStanding = useMutation<void, Error, StandingVars>({ mutationKey: MUT.standing as unknown as string[] });
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const c = customers.data?.find((x) => x.id === id);

  const makeInvite = async () => {
    setBusy(true); setCopied(false);
    const { data, error } = await supabase.rpc('create_invite', { p_customer: id });
    setBusy(false);
    if (error) { Alert.alert(t('genericError')); return; }
    setCode(data as string);
  };

  const copy = async () => {
    if (!code) return;
    await Clipboard.setStringAsync(code);
    setCopied(true);
  };

  if (!c) return <ActivityIndicator style={{ marginTop: 40 }} color={C.primary} />;

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 14, paddingBottom: 60 }}>
      <StatusBanner />
      <Text style={{ fontSize: 24, fontWeight: '800', color: C.ink }}>{c.name}</Text>
      <Text style={{ color: C.sub, marginBottom: 14, fontSize: 16 }}>{c.flat_no}{c.phone ? ` · ${c.phone}` : ''}</Text>

      <Card>
        <Text style={{ fontWeight: '700', fontSize: 16, color: C.ink, marginBottom: 6 }}>{t('dailyOrder')}</Text>
        {(products.data ?? []).filter((p) => p.active).map((p) => {
          const q = Number(standing.data?.find((s) => s.product_id === p.id)?.quantity ?? 0);
          return (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
              <Text style={{ fontSize: 15, color: C.ink }}>{p.name}</Text>
              <Stepper value={q} unit={p.unit} onChange={(v) => setStanding.mutate({ customer_id: c.id, product_id: p.id, quantity: v })} />
            </View>
          );
        })}
      </Card>

      <Card>
        <Text style={{ fontWeight: '700', fontSize: 16, color: C.ink, marginBottom: 10 }}>{t('inviteCode')}</Text>
        {code ? (
          <View>
            <Text selectable style={{ fontSize: 20, fontWeight: '800', letterSpacing: 1, color: C.primary, marginBottom: 6 }}>{code}</Text>
            <Text style={{ color: C.sub, marginBottom: 10 }}>{t('inviteShown')}</Text>
            <Btn label={copied ? t('copied') : t('copy')} onPress={copy} />
          </View>
        ) : <Btn label={t('makeInvite')} kind="ghost" onPress={makeInvite} busy={busy} />}
      </Card>
    </ScrollView>
  );
}
