import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { BookCover } from '@/src/components/BookCover';
import { MarkdownContent } from '@/src/components/MarkdownContent';
import {
  deleteBookArticle,
  loadBookArticles,
  saveBookArticle,
} from '@/src/lib/bookArticles';
import { loadLibraryBooks } from '@/src/lib/libraryBooks';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { Book, BookArticle, BookArticleSection, LibraryBook } from '@/src/types/domain';

type ArticlePickerScreenProps = {
  section: Exclude<BookArticleSection, 'archive'>;
  userId: string;
  onOpenArticle: ({ article, book }: { article: BookArticle | null; book: Book }) => void;
};

const sectionCopy = {
  library: {
    empty: 'Add more books to your library before writing library articles.',
    title: 'Choose a library book',
  },
  top: {
    empty: 'Set your top books before writing top book articles.',
    title: 'Choose a top book',
  },
};

export function ArticlePickerScreen({ section, userId, onOpenArticle }: ArticlePickerScreenProps) {
  const scrollViewRef = useRef<ScrollView | null>(null);
  const [articles, setArticles] = useState<BookArticle[]>([]);
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>([]);
  const [selectedBook, setSelectedBook] = useState<LibraryBook | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const visibleBooks = useMemo(
    () =>
      libraryBooks.filter((libraryBook) =>
        section === 'top'
          ? libraryBook.top_shelf_position !== null
          : libraryBook.top_shelf_position === null,
      ),
    [libraryBooks, section],
  );
  const articlesByBookId = useMemo(
    () => new Map(articles.map((article) => [article.book_id, article])),
    [articles],
  );

  useEffect(() => {
    if (!selectedBook) {
      return;
    }

    const scrollTimeout = setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 50);

    return () => clearTimeout(scrollTimeout);
  }, [selectedBook]);

  useEffect(() => {
    let isMounted = true;

    async function loadPickerData() {
      setIsLoading(true);
      setErrorMessage(null);

      const [{ libraryBooks: nextLibraryBooks, errorMessage: libraryError }, articleResult] =
        await Promise.all([loadLibraryBooks(userId), loadBookArticles(userId)]);

      if (!isMounted) {
        return;
      }

      if (libraryError || articleResult.errorMessage) {
        setErrorMessage(libraryError ?? articleResult.errorMessage);
      } else {
        setLibraryBooks(nextLibraryBooks);
        setArticles(articleResult.articles);
      }

      setIsLoading(false);
    }

    loadPickerData();

    return () => {
      isMounted = false;
    };
  }, [userId]);

  function openSelectedBook() {
    if (!selectedBook?.books) {
      return;
    }

    onOpenArticle({
      article: articlesByBookId.get(selectedBook.book_id) ?? null,
      book: selectedBook.books,
    });
  }

  return (
    <ScrollView
      contentContainerStyle={styles.insetScrollContentWithTopSpacing}
      keyboardShouldPersistTaps="handled"
      ref={scrollViewRef}
      style={styles.shellBody}>
      <Text style={styles.kicker}>{sectionCopy[section].title}</Text>

      {isLoading ? (
        <View style={styles.centeredPanel}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Loading books</Text>
        </View>
      ) : null}

      {!isLoading && visibleBooks.length === 0 ? (
        <View style={styles.emptyPanel}>
          <Text style={styles.emptyStateText}>{sectionCopy[section].empty}</Text>
        </View>
      ) : null}

      {!isLoading && visibleBooks.length > 0 ? (
        <View style={styles.selectedTopBooksList}>
          {visibleBooks.map((libraryBook) => {
            const article = articlesByBookId.get(libraryBook.book_id);
            const isSelected = selectedBook?.book_id === libraryBook.book_id;

            return (
              <Pressable
                key={libraryBook.book_id}
                onPress={() => {
                  setSelectedBook(libraryBook);
                  setErrorMessage(null);
                }}
                style={[
                  styles.selectedTopBookRow,
                  isSelected && styles.activeBookStatusOptionSelected,
                ]}>
                <BookCover
                  coverUrl={libraryBook.books?.cover_url}
                  fallback={libraryBook.top_shelf_position ?? null}
                  title={libraryBook.books?.title}
                  variant="topList"
                />
                <View style={styles.bookOptionText}>
                  <Text style={styles.bookTitle}>{libraryBook.books?.title}</Text>
                  <Text style={styles.bookAuthor}>
                    {article ? 'Edit existing article' : 'Create a new article'}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {selectedBook ? (
        <View style={styles.articleEditorMeta}>
          <Text style={styles.cardLabel}>Confirm article book</Text>
          <Text style={styles.cardTitle}>{selectedBook.books?.title}</Text>
          <Text style={styles.cardMeta}>
            {articlesByBookId.has(selectedBook.book_id)
              ? 'This book already has an article.'
              : 'Create an article for this book.'}
          </Text>
          <Pressable onPress={openSelectedBook} style={styles.button}>
            <Text style={styles.buttonText}>
              {articlesByBookId.has(selectedBook.book_id) ? 'Edit article' : 'Create article'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
    </ScrollView>
  );
}

type ArticleEditorScreenProps = {
  article: BookArticle | null;
  book: Book;
  isReadOnly?: boolean;
  userId: string;
  onDone: () => void;
};

const articleFormattingExamples = [
  '# Heading',
  '## Subheading',
  '**bold**',
  '*italic*',
  '- bullet',
  '> quote',
];

export function ArticleEditorScreen({
  article,
  book,
  isReadOnly = false,
  onDone,
  userId,
}: ArticleEditorScreenProps) {
  const navigation = useNavigation();
  const { height: windowHeight } = useWindowDimensions();
  const editorMaxHeight = Math.min(320, Math.round(windowHeight * 0.42));
  const editorScrollViewRef = useRef<ScrollView | null>(null);
  const inputLayoutYRef = useRef(0);
  const inputScrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialBodyMarkdown = article?.body_markdown ?? '';
  const latestBodyMarkdownRef = useRef(initialBodyMarkdown);
  const [previewMarkdown, setPreviewMarkdown] = useState(initialBodyMarkdown);
  const [hasEditedArticle, setHasEditedArticle] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const shouldConfirmExit = !isReadOnly && hasEditedArticle && !isSaving && !isDeleting;

  useEffect(
    () => () => {
      if (inputScrollTimeoutRef.current) {
        clearTimeout(inputScrollTimeoutRef.current);
      }
    },
    [],
  );

  usePreventRemove(shouldConfirmExit, ({ data }) => {
    Alert.alert('Discard changes?', 'You have unsaved article changes.', [
      { style: 'cancel', text: 'Keep editing' },
      {
        style: 'destructive',
        text: 'Discard changes',
        onPress: () => navigation.dispatch(data.action),
      },
    ]);
  });

  function updateBodyMarkdown(value: string) {
    latestBodyMarkdownRef.current = value;
    setPreviewMarkdown(value);
    setHasEditedArticle(true);
    setErrorMessage(null);
  }

  function scrollInputIntoView() {
    if (inputScrollTimeoutRef.current) {
      clearTimeout(inputScrollTimeoutRef.current);
    }

    inputScrollTimeoutRef.current = setTimeout(() => {
      editorScrollViewRef.current?.scrollTo({
        animated: true,
        y: Math.max(0, inputLayoutYRef.current - 14),
      });
      inputScrollTimeoutRef.current = null;
    }, 250);
  }

  function scrollEditorOnFocus() {
    scrollInputIntoView();
  }

  async function saveArticle() {
    setIsSaving(true);
    setErrorMessage(null);

    const { errorMessage: saveError } = await saveBookArticle({
      articleId: article?.id,
      authorId: userId,
      bookId: book.id,
      bodyMarkdown: latestBodyMarkdownRef.current,
    });

    setIsSaving(false);

    if (saveError) {
      setErrorMessage(saveError);
      return;
    }

    onDone();
  }

  async function confirmDeleteArticle() {
    if (!article) {
      return;
    }

    Alert.alert('Delete article?', 'This permanently deletes the article for this book.', [
      { style: 'cancel', text: 'Cancel' },
      {
        style: 'destructive',
        text: 'Delete',
        onPress: async () => {
          setIsDeleting(true);
          setErrorMessage(null);

          const { errorMessage: deleteError } = await deleteBookArticle({
            articleId: article.id,
            authorId: userId,
          });

          setIsDeleting(false);

          if (deleteError) {
            setErrorMessage(deleteError);
            return;
          }

          onDone();
        },
      },
    ]);
  }

  if (isReadOnly) {
    return (
      <ScrollView contentContainerStyle={styles.insetScrollContentWithTopSpacing} style={styles.shellBody}>
        <View style={styles.selectedBookPreview}>
          <BookCover coverUrl={book.cover_url} title={book.title} variant="active" />
          <View style={styles.bookOptionText}>
            <Text style={styles.cardLabel}>Book article</Text>
            <Text style={styles.cardTitle}>{book.title}</Text>
            <Text style={styles.cardMeta}>{book.author ?? 'Unknown author'}</Text>
          </View>
        </View>
        <MarkdownContent markdown={previewMarkdown} />
      </ScrollView>
    );
  }

  const editorContent = (
    <ScrollView
      automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
      contentContainerStyle={[
        styles.insetScrollContentWithTopSpacing,
        styles.articleEditorScrollContent,
      ]}
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      ref={editorScrollViewRef}
      style={styles.shellBody}>
      <View style={styles.selectedBookPreview}>
        <BookCover coverUrl={book.cover_url} title={book.title} variant="active" />
        <View style={styles.bookOptionText}>
          <Text style={styles.cardLabel}>Writing about</Text>
          <Text style={styles.cardTitle}>{book.title}</Text>
          <Text style={styles.cardMeta}>{book.author ?? 'Unknown author'}</Text>
        </View>
      </View>

      <View style={styles.articleFormattingPanel}>
        <Text style={styles.cardLabel}>Formatting</Text>
        <View style={styles.articleFormattingExamples}>
          {articleFormattingExamples.map((example) => (
            <View key={example} style={styles.articleFormattingExample}>
              <Text style={styles.articleFormattingExampleText}>{example}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.articleEditorActionRow}>
        <Pressable
          accessibilityLabel="Save article"
          disabled={isSaving || isDeleting}
          onPress={saveArticle}
          style={[styles.articleEditorSaveButton, (isSaving || isDeleting) && styles.disabled]}>
          <View style={styles.buttonContent}>
            {isSaving ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Ionicons color="#ffffff" name="save-outline" size={18} />
            )}
            <Text style={styles.buttonText}>Save</Text>
          </View>
        </Pressable>
      </View>

      <View
        onLayout={(event) => {
          inputLayoutYRef.current = event.nativeEvent.layout.y;
        }}>
        <TextInput
          defaultValue={initialBodyMarkdown}
          multiline
          onChangeText={updateBodyMarkdown}
          onFocus={scrollEditorOnFocus}
          placeholder="Write your article..."
          placeholderTextColor={palette.mutedInk}
          scrollEnabled
          style={[styles.input, styles.articleEditorInput, { maxHeight: editorMaxHeight }]}
          textAlignVertical="top"
        />
      </View>

      <MarkdownContent markdown={previewMarkdown || 'Preview will appear here.'} />

      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

      {article ? (
        <View style={styles.actions}>
          <Pressable
            disabled={isSaving || isDeleting}
            onPress={confirmDeleteArticle}
            style={[styles.secondaryButton, (isSaving || isDeleting) && styles.disabled]}>
            <View style={styles.buttonContent}>
              {isDeleting ? <ActivityIndicator color={palette.accent} size="small" /> : null}
              <Text style={styles.destructiveButtonText}>Delete article</Text>
            </View>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );

  // On iOS, let the ScrollView own keyboard insets; wrapping it in KeyboardAvoidingView
  // can double-apply the keyboard adjustment after native alerts blur and refocus the input.
  if (Platform.OS === 'ios') {
    return editorContent;
  }

  return (
    <KeyboardAvoidingView behavior="height" style={styles.shellBody}>
      {editorContent}
    </KeyboardAvoidingView>
  );
}
