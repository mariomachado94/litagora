import { Text, View } from 'react-native';

import { getActiveBookStatusMeta } from '@/src/lib/activeBookStatus';
import { styles } from '@/src/styles/appStyles';
import { ActiveBookStatus } from '@/src/types/domain';

type ActiveBookStatusPillProps = {
  status?: ActiveBookStatus | null;
};

export function ActiveBookStatusPill({ status }: ActiveBookStatusPillProps) {
  const statusMeta = getActiveBookStatusMeta(status);

  return (
    <View style={styles.activeBookStatusPill}>
      <View style={styles.activeBookStatusTrack}>
        <View style={[styles.activeBookStatusFill, { width: `${statusMeta.progress * 100}%` }]} />
      </View>
      <Text style={styles.activeBookStatusText}>{statusMeta.label}</Text>
    </View>
  );
}
