import { ReactNode } from 'react';
import { SafeAreaView, View } from 'react-native';

import { styles } from '@/src/styles/appStyles';

export function Screen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.container}>{children}</View>
    </SafeAreaView>
  );
}
