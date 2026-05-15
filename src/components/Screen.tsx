import { ReactNode } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { styles } from '@/src/styles/appStyles';

export function Screen({
  children,
  fullBleed = false,
  style,
}: {
  children: ReactNode;
  fullBleed?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={[fullBleed ? styles.fullBleedContainer : styles.container, style]}>{children}</View>
    </SafeAreaView>
  );
}
