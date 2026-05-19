import { Text, View } from 'react-native';

import { styles } from '@/src/styles/appStyles';

type MarkdownContentProps = {
  markdown: string;
};

function renderInlineText(text: string) {
  const segments = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean);

  return segments.map((segment, index) => {
    if (segment.startsWith('**') && segment.endsWith('**')) {
      return (
        <Text key={`${segment}-${index}`} style={styles.markdownBold}>
          {segment.slice(2, -2)}
        </Text>
      );
    }

    if (segment.startsWith('*') && segment.endsWith('*')) {
      return (
        <Text key={`${segment}-${index}`} style={styles.markdownItalic}>
          {segment.slice(1, -1)}
        </Text>
      );
    }

    return segment;
  });
}

export function MarkdownContent({ markdown }: MarkdownContentProps) {
  const lines = markdown.trim().split(/\r?\n/);

  return (
    <View style={styles.markdownContent}>
      {lines.map((rawLine, index) => {
        const line = rawLine.trim();

        if (!line) {
          return <View key={`space-${index}`} style={styles.markdownSpacer} />;
        }

        if (line.startsWith('## ')) {
          return (
            <Text key={`${line}-${index}`} style={styles.markdownHeadingSecondary}>
              {renderInlineText(line.slice(3))}
            </Text>
          );
        }

        if (line.startsWith('# ')) {
          return (
            <Text key={`${line}-${index}`} style={styles.markdownHeading}>
              {renderInlineText(line.slice(2))}
            </Text>
          );
        }

        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <View key={`${line}-${index}`} style={styles.markdownBulletRow}>
              <Text style={styles.markdownBullet}>•</Text>
              <Text style={styles.markdownParagraph}>{renderInlineText(line.slice(2))}</Text>
            </View>
          );
        }

        if (line.startsWith('> ')) {
          return (
            <View key={`${line}-${index}`} style={styles.markdownQuote}>
              <Text style={styles.markdownParagraph}>{renderInlineText(line.slice(2))}</Text>
            </View>
          );
        }

        return (
          <Text key={`${line}-${index}`} style={styles.markdownParagraph}>
            {renderInlineText(line)}
          </Text>
        );
      })}
    </View>
  );
}
