import Ionicons from '@expo/vector-icons/Ionicons';
import { useHeaderHeight } from '@react-navigation/elements';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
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

type ArticleEditorSelection = {
  end: number;
  start: number;
};

type ArticleEditorHistoryEntry = {
  bodyMarkdown: string;
  selection: ArticleEditorSelection;
};

const articleEditorHistoryLimit = 100;

export function ArticleEditorScreen({
  article,
  book,
  isReadOnly = false,
  onDone,
  userId,
}: ArticleEditorScreenProps) {
  const headerHeight = useHeaderHeight();
  const { height: windowHeight } = useWindowDimensions();
  const editorMaxHeight = Math.min(320, Math.round(windowHeight * 0.42));
  const editorScrollViewRef = useRef<ScrollView | null>(null);
  const inputLayoutYRef = useRef(0);
  const inputScrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [bodyMarkdown, setBodyMarkdown] = useState(article?.body_markdown ?? '');
  const [selection, setSelection] = useState<ArticleEditorSelection>({ start: 0, end: 0 });
  const [undoStack, setUndoStack] = useState<ArticleEditorHistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<ArticleEditorHistoryEntry[]>([]);
  const [isEditorSessionActive, setIsEditorSessionActive] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const canUndo = undoStack.length > 0;
  const canRedo = redoStack.length > 0;

  useEffect(
    () => () => {
      if (inputScrollTimeoutRef.current) {
        clearTimeout(inputScrollTimeoutRef.current);
      }
    },
    [],
  );

  function isSameHistoryEntry(first: ArticleEditorHistoryEntry, second: ArticleEditorHistoryEntry) {
    return (
      first.bodyMarkdown === second.bodyMarkdown &&
      first.selection.start === second.selection.start &&
      first.selection.end === second.selection.end
    );
  }

  function rememberEditorState() {
    const currentEntry = { bodyMarkdown, selection };

    setUndoStack((currentUndoStack) => {
      const lastEntry = currentUndoStack[currentUndoStack.length - 1];

      if (lastEntry && isSameHistoryEntry(lastEntry, currentEntry)) {
        return currentUndoStack;
      }

      const nextUndoStack = [...currentUndoStack, currentEntry];

      return nextUndoStack.length > articleEditorHistoryLimit
        ? nextUndoStack.slice(nextUndoStack.length - articleEditorHistoryLimit)
        : nextUndoStack;
    });
    setRedoStack([]);
  }

  function restoreEditorState(entry: ArticleEditorHistoryEntry) {
    setBodyMarkdown(entry.bodyMarkdown);
    setSelection(entry.selection);
    setErrorMessage(null);
  }

  function undoEditorChange() {
    const previousEntry = undoStack[undoStack.length - 1];

    if (!previousEntry) {
      return;
    }

    setUndoStack(undoStack.slice(0, -1));
    setRedoStack([
      { bodyMarkdown, selection },
      ...redoStack.slice(0, articleEditorHistoryLimit - 1),
    ]);
    restoreEditorState(previousEntry);
  }

  function redoEditorChange() {
    const nextEntry = redoStack[0];

    if (!nextEntry) {
      return;
    }

    const nextUndoStack = [...undoStack, { bodyMarkdown, selection }];

    setUndoStack(
      nextUndoStack.length > articleEditorHistoryLimit
        ? nextUndoStack.slice(nextUndoStack.length - articleEditorHistoryLimit)
        : nextUndoStack,
    );
    setRedoStack(redoStack.slice(1));
    restoreEditorState(nextEntry);
  }

  function updateBodyMarkdown(value: string) {
    if (value === bodyMarkdown) {
      return;
    }

    rememberEditorState();
    setBodyMarkdown(value);
    setErrorMessage(null);
  }

  function insertMarkdown(before: string, after = '', placeholder = '') {
    const selectedText = bodyMarkdown.slice(selection.start, selection.end);
    const replacement = `${before}${selectedText || placeholder}${after}`;
    const nextBody =
      bodyMarkdown.slice(0, selection.start) + replacement + bodyMarkdown.slice(selection.end);
    const nextCursor = selection.start + replacement.length;

    rememberEditorState();
    setBodyMarkdown(nextBody);
    setSelection({ start: nextCursor, end: nextCursor });
  }

  function insertLine(prefix: string) {
    const insertion = bodyMarkdown && !bodyMarkdown.endsWith('\n') ? `\n${prefix}` : prefix;
    const nextBody =
      bodyMarkdown.slice(0, selection.start) + insertion + bodyMarkdown.slice(selection.end);
    const nextCursor = selection.start + insertion.length;

    rememberEditorState();
    setBodyMarkdown(nextBody);
    setSelection({ start: nextCursor, end: nextCursor });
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

  function startEditorSession() {
    setIsEditorSessionActive(true);
    scrollInputIntoView();
  }

  function dismissEditorKeyboard() {
    Keyboard.dismiss();
    setIsEditorSessionActive(false);
  }

  async function saveArticle() {
    setIsSaving(true);
    setErrorMessage(null);

    const { errorMessage: saveError } = await saveBookArticle({
      articleId: article?.id,
      authorId: userId,
      bookId: book.id,
      bodyMarkdown,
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
        <MarkdownContent markdown={bodyMarkdown} />
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={headerHeight}
      style={styles.shellBody}>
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

        <View onLayout={(event) => {
          inputLayoutYRef.current = event.nativeEvent.layout.y;
        }}>
          <TextInput
            multiline
            onChangeText={updateBodyMarkdown}
            onFocus={startEditorSession}
            onSelectionChange={(event) => setSelection(event.nativeEvent.selection)}
            placeholder="Write your article..."
            placeholderTextColor={palette.mutedInk}
            scrollEnabled
            selection={selection}
            style={[styles.input, styles.articleEditorInput, { maxHeight: editorMaxHeight }]}
            textAlignVertical="top"
            value={bodyMarkdown}
          />
        </View>

        <MarkdownContent markdown={bodyMarkdown || 'Preview will appear here.'} />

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
      <View style={styles.articleToolbar}>
        <ScrollView
          contentContainerStyle={styles.articleToolbarEditControls}
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          style={styles.articleToolbarEditScroll}>
          <Pressable
            accessibilityLabel="Undo article edit"
            disabled={!isEditorSessionActive || !canUndo}
            onPress={undoEditorChange}
            style={[
              styles.articleToolbarButton,
              (!isEditorSessionActive || !canUndo) && styles.disabled,
            ]}>
            <Ionicons color={palette.accentDark} name="arrow-undo" size={18} />
          </Pressable>
          <Pressable
            accessibilityLabel="Redo article edit"
            disabled={!isEditorSessionActive || !canRedo}
            onPress={redoEditorChange}
            style={[
              styles.articleToolbarButton,
              (!isEditorSessionActive || !canRedo) && styles.disabled,
            ]}>
            <Ionicons color={palette.accentDark} name="arrow-redo" size={18} />
          </Pressable>
          <Pressable
            disabled={!isEditorSessionActive}
            onPress={() => insertLine('# ')}
            style={[styles.articleToolbarButton, !isEditorSessionActive && styles.disabled]}>
            <Text style={styles.articleToolbarButtonText}>H1</Text>
          </Pressable>
          <Pressable
            disabled={!isEditorSessionActive}
            onPress={() => insertLine('## ')}
            style={[styles.articleToolbarButton, !isEditorSessionActive && styles.disabled]}>
            <Text style={styles.articleToolbarButtonText}>H2</Text>
          </Pressable>
          <Pressable
            disabled={!isEditorSessionActive}
            onPress={() => insertMarkdown('**', '**', 'bold text')}
            style={[styles.articleToolbarButton, !isEditorSessionActive && styles.disabled]}>
            <Text style={styles.articleToolbarButtonText}>B</Text>
          </Pressable>
          <Pressable
            disabled={!isEditorSessionActive}
            onPress={() => insertMarkdown('*', '*', 'italic text')}
            style={[styles.articleToolbarButton, !isEditorSessionActive && styles.disabled]}>
            <Text style={styles.articleToolbarButtonText}>I</Text>
          </Pressable>
          <Pressable
            disabled={!isEditorSessionActive}
            onPress={() => insertLine('- ')}
            style={[styles.articleToolbarButton, !isEditorSessionActive && styles.disabled]}>
            <Text style={styles.articleToolbarButtonText}>•</Text>
          </Pressable>
          <Pressable
            disabled={!isEditorSessionActive}
            onPress={() => insertLine('> ')}
            style={[styles.articleToolbarButton, !isEditorSessionActive && styles.disabled]}>
            <Text style={styles.articleToolbarButtonText}>“”</Text>
          </Pressable>
        </ScrollView>
        <View style={styles.articleToolbarTrailingActions}>
          <Pressable
            accessibilityLabel="Save article"
            disabled={isSaving || isDeleting}
            onPress={saveArticle}
            style={[
              styles.articleToolbarButton,
              styles.articleToolbarSaveButton,
              (isSaving || isDeleting) && styles.disabled,
            ]}>
            <View style={styles.articleToolbarSaveContent}>
              {isSaving ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Ionicons color="#ffffff" name="save-outline" size={16} />
              )}
              <Text style={styles.articleToolbarSaveButtonText}>Save</Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityLabel="Dismiss keyboard"
            disabled={!isEditorSessionActive}
            onPress={dismissEditorKeyboard}
            style={[styles.articleToolbarButton, !isEditorSessionActive && styles.disabled]}>
            <Ionicons color={palette.accentDark} name="chevron-down" size={18} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
