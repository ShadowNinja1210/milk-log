import React from 'react';
import { Text, View } from 'react-native';
import { C } from '@/lib/theme';
import { Card, Icon } from './ui';

/** One customer in a list: initial, name, house, and anything to show on the right. */
export function PersonRow({ name, flat, onPress, children }: { name: string; flat: string; onPress: () => void; children?: React.ReactNode }) {
  return (
    <Card onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 }}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 21, fontWeight: '800', color: C.primary }}>{[...name.trim()][0]?.toUpperCase() ?? '?'}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 19, fontWeight: '800', color: C.ink }} numberOfLines={1}>{name}</Text>
        <Text style={{ fontSize: 15, color: C.sub, fontWeight: '600' }} numberOfLines={1}>{flat}</Text>
      </View>
      {children}
      <Icon name="chevron-right" size={28} color={C.sub} />
    </Card>
  );
}
