import { ReactNode } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { Edge, SafeAreaView } from 'react-native-safe-area-context';

import { styles } from '@/src/styles/appStyles';

export function Screen({
  children,
  edges,
  fullBleed = false,
  style,
}: {
  children: ReactNode;
  edges?: Edge[];
  fullBleed?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <SafeAreaView edges={edges} style={styles.screen}>
      <View style={[fullBleed ? styles.fullBleedContainer : styles.container, style]}>{children}</View>
    </SafeAreaView>
  );
}
