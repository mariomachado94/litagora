import { Image } from 'expo-image';
import { ReactNode, useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { styles } from '@/src/styles/appStyles';

type BookCoverProps = {
  coverUrl?: string | null;
  fallback?: ReactNode;
  title?: string | null;
  variant:
    | 'active'
    | 'activeCompact'
    | 'detail'
    | 'discoveryShelf'
    | 'searchResult'
    | 'topList'
    | 'topShelf';
};

export function BookCover({
  coverUrl,
  fallback,
  title,
  variant,
}: BookCoverProps) {
  const [didFail, setDidFail] = useState(false);
  const frameStyle =
    variant === 'active'
      ? styles.bookCoverFrame
      : variant === 'activeCompact'
      ? styles.bookCoverCompactFrame
      : variant === 'detail'
      ? styles.bookCoverDetailFrame
      : variant === 'discoveryShelf'
      ? styles.discoveryTopBookCoverFrame
      : variant === 'searchResult'
      ? styles.searchResultCoverFrame
      : variant === 'topList'
      ? styles.topBookListCoverFrame
      : styles.topBookShelfCoverFrame;

  useEffect(() => {
    setDidFail(false);
  }, [coverUrl]);

  if (coverUrl && !didFail) {
    return (
      <Image
        accessibilityLabel={title ? `${title} cover` : 'Book cover'}
        contentFit={variant === 'detail' ? 'contain' : 'cover'}
        onError={() => setDidFail(true)}
        source={{ uri: coverUrl }}
        style={[frameStyle, styles.bookCoverImage]}
      />
    );
  }

  return (
    <View style={frameStyle}>
      {typeof fallback === 'string' || typeof fallback === 'number' ? (
        <Text style={styles.topBookCoverNumber}>{fallback}</Text>
      ) : (
        fallback
      )}
    </View>
  );
}
