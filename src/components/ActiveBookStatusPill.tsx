import { Text, View } from 'react-native';

import { getActiveBookStatusMeta } from '@/src/lib/activeBookStatus';
import { styles } from '@/src/styles/appStyles';
import { ActiveBookStatus } from '@/src/types/domain';

type ActiveBookStatusPillProps = {
  status?: ActiveBookStatus | null;
  variant?: 'default' | 'compact';
};

export function ActiveBookStatusPill({ status, variant = 'default' }: ActiveBookStatusPillProps) {
  const statusMeta = getActiveBookStatusMeta(status);
  const isCompact = variant === 'compact';

  return (
    <View style={[styles.activeBookStatusPill, isCompact && styles.activeBookStatusPillCompact]}>
      <View style={[styles.activeBookStatusTrack, isCompact && styles.activeBookStatusTrackCompact]}>
        <View style={[styles.activeBookStatusFill, { width: `${statusMeta.progress * 100}%` }]} />
      </View>
      <Text style={[styles.activeBookStatusText, isCompact && styles.activeBookStatusTextCompact]}>
        {statusMeta.label}
      </Text>
    </View>
  );
}
