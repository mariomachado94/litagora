import { Pressable, Text, View } from 'react-native';

import { BookCover } from '@/src/components/BookCover';
import { plainTextFromMarkdown } from '@/src/lib/bookArticles';
import { styles } from '@/src/styles/appStyles';
import { BookArticle } from '@/src/types/domain';

type BookArticlesCardProps = {
  actionLabel?: string;
  articles: BookArticle[];
  emptyText: string;
  onActionPress?: () => void;
  onArticlePress: (article: BookArticle) => void;
  title: string;
};

export function BookArticlesCard({
  actionLabel,
  articles,
  emptyText,
  onActionPress,
  onArticlePress,
  title,
}: BookArticlesCardProps) {
  const shouldShowAction = Boolean(onActionPress && actionLabel);

  return (
    <View style={styles.bookArticlesCard}>
      <View style={styles.topBooksHeader}>
        <View style={styles.topBooksHeaderText}>
          <Text style={styles.cardLabel}>{title}</Text>
        </View>
        {shouldShowAction ? (
          <Pressable onPress={onActionPress} style={styles.activeBookChangeButton}>
            <Text style={styles.activeBookChangeButtonText}>{actionLabel}</Text>
          </Pressable>
        ) : null}
      </View>

      {articles.length > 0 ? (
        <View style={styles.articleRows}>
          {articles.map((article, index) => (
            <Pressable
              key={article.id}
              onPress={() => onArticlePress(article)}
              style={[
                styles.articleRow,
                index < articles.length - 1 && styles.articleRowBorder,
              ]}>
              <BookCover
                coverUrl={article.books?.cover_url}
                title={article.books?.title}
                variant="topList"
              />
              <View style={styles.articleRowText}>
                <Text numberOfLines={1} style={styles.bookTitle}>
                  {article.books?.title ?? 'Book article'}
                </Text>
                <Text numberOfLines={3} style={styles.articleExcerpt}>
                  {plainTextFromMarkdown(article.body_markdown) || 'Untitled article'}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyStateText}>{emptyText}</Text>
      )}
    </View>
  );
}
