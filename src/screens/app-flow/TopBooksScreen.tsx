import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { BookCover } from '@/src/components/BookCover';
import { TopBooksCard } from '@/src/components/TopBooksCard';
import { seedBooks } from '@/src/data/seedBooks';
import { addTopBook, loadTopBooks, removeTopBook } from '@/src/lib/topBooks';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { SeedBook, TopBook } from '@/src/types/domain';

type TopBooksManagerProps = {
  userId: string;
};

function TopBooksManager({ userId }: TopBooksManagerProps) {
  const [topBooks, setTopBooks] = useState<TopBook[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [pendingExternalId, setPendingExternalId] = useState<string | null>(null);
  const [pendingBookId, setPendingBookId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const selectedExternalIds = useMemo(
    () => new Set(topBooks.map((topBook) => topBook.books?.external_id).filter(Boolean)),
    [topBooks],
  );
  const visibleBooks =
    normalizedSearchQuery.length >= 1
      ? seedBooks.filter(
          (book) =>
            !selectedExternalIds.has(book.external_id) &&
            [book.title, book.author].some((value) =>
              value?.toLowerCase().includes(normalizedSearchQuery),
            ),
        )
      : [];

  useEffect(() => {
    let isMounted = true;

    async function loadBooks() {
      setIsLoading(true);
      setErrorMessage(null);

      const { topBooks: nextTopBooks, errorMessage: loadError } = await loadTopBooks(userId);

      if (!isMounted) {
        return;
      }

      if (loadError) {
        setErrorMessage(loadError);
      } else {
        setTopBooks(nextTopBooks);
      }

      setIsLoading(false);
    }

    loadBooks();

    return () => {
      isMounted = false;
    };
  }, [userId]);

  async function selectTopBook(seedBook: SeedBook) {
    setPendingExternalId(seedBook.external_id);
    setErrorMessage(null);

    const { topBook, errorMessage: addError } = await addTopBook({
      currentTopBooks: topBooks,
      seedBook,
      userId,
    });

    setPendingExternalId(null);

    if (addError) {
      setErrorMessage(addError);
      return;
    }

    if (topBook) {
      setTopBooks((currentTopBooks) => [...currentTopBooks, topBook]);
      setSearchQuery('');
    }
  }

  async function deleteTopBook(bookId: string) {
    setPendingBookId(bookId);
    setErrorMessage(null);

    const { topBooks: nextTopBooks, errorMessage: removeError } = await removeTopBook({
      bookId,
      currentTopBooks: topBooks,
      userId,
    });

    setPendingBookId(null);

    if (removeError) {
      setErrorMessage(removeError);
      return;
    }

    setTopBooks(nextTopBooks);
  }

  return (
    <View style={styles.content}>
      {isLoading ? (
        <View style={styles.centeredPanel}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Loading top books</Text>
        </View>
      ) : (
        <TopBooksCard showEmptySlotsWhenEmpty topBooks={topBooks} />
      )}

      <View style={styles.form}>
        <TextInput
          autoCapitalize="words"
          editable={topBooks.length < 5}
          onChangeText={(value) => {
            setSearchQuery(value);
            setErrorMessage(null);
          }}
          placeholder={topBooks.length >= 5 ? 'Top books are full' : 'Search'}
          placeholderTextColor={palette.mutedInk}
          returnKeyType="search"
          style={styles.input}
          value={searchQuery}
        />
      </View>

      {searchQuery.trim() && topBooks.length < 5 ? (
        <View style={styles.dropdown}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            style={styles.bookSearchResults}>
            {visibleBooks.map((book, index) => {
              const isSelecting = pendingExternalId === book.external_id;

              return (
                <Pressable
                  disabled={pendingExternalId !== null || pendingBookId !== null}
                  key={book.external_id}
                  onPress={() => selectTopBook(book)}
                  style={[
                    styles.dropdownOption,
                    index < visibleBooks.length - 1 && styles.dropdownOptionBorder,
                    (pendingExternalId !== null || pendingBookId !== null) && styles.disabled,
                  ]}>
                  <View style={styles.bookOptionText}>
                    <Text style={styles.bookTitle}>{book.title}</Text>
                    <Text style={styles.bookAuthor}>{book.author}</Text>
                  </View>
                  {isSelecting ? <ActivityIndicator color={palette.accent} size="small" /> : null}
                </Pressable>
              );
            })}
            {visibleBooks.length === 0 ? (
              <View style={styles.emptyDropdown}>
                <Text style={styles.emptyStateText}>No placeholder books match that search yet.</Text>
              </View>
            ) : null}
          </ScrollView>
        </View>
      ) : null}

      {topBooks.length > 0 ? (
        <View style={styles.selectedTopBooksList}>
          {topBooks.map((topBook) => (
            <View key={topBook.book_id} style={styles.selectedTopBookRow}>
              <BookCover
                coverUrl={topBook.books?.cover_url}
                fallback={topBook.position}
                title={topBook.books?.title}
                variant="topList"
              />
              <View style={styles.bookOptionText}>
                <Text style={styles.bookTitle}>{topBook.books?.title}</Text>
                <Text style={styles.bookAuthor}>{topBook.books?.author ?? 'Unknown author'}</Text>
              </View>
              <Pressable
                disabled={pendingBookId !== null || pendingExternalId !== null}
                onPress={() => deleteTopBook(topBook.book_id)}
                style={styles.activeBookChangeButton}>
                {pendingBookId === topBook.book_id ? (
                  <ActivityIndicator color={palette.accent} size="small" />
                ) : (
                  <Text style={styles.activeBookChangeButtonText}>Remove</Text>
                )}
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
    </View>
  );
}

type TopBooksEditScreenProps = {
  userId: string;
};

export function TopBooksEditScreen({ userId }: TopBooksEditScreenProps) {
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.shellBody}>
      <ScrollView
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentContainerStyle={styles.insetScrollContentWithTopSpacing}
        keyboardShouldPersistTaps="handled"
        style={styles.shellBody}>
        <TopBooksManager userId={userId} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type TopBooksSetupScreenProps = {
  userId: string;
  onDone: () => void;
  onSignOut: () => void;
};

export function TopBooksSetupScreen({ userId, onDone, onSignOut }: TopBooksSetupScreenProps) {
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.shellBody}>
      <ScrollView
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentContainerStyle={styles.insetScrollContentWithTopSpacing}
        keyboardShouldPersistTaps="handled"
        style={styles.shellBody}>
        <Text style={styles.kicker}>Top books</Text>
        <Text style={styles.title}>Pick up to five favorites.</Text>
        <Text style={styles.body}>These help other readers get a quick sense of your taste.</Text>

        <TopBooksManager userId={userId} />

        <View style={styles.actions}>
          <Pressable onPress={onDone} style={styles.button}>
            <Text style={styles.buttonText}>Continue</Text>
          </Pressable>
          <Pressable onPress={onDone} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Skip for now</Text>
          </Pressable>
          <Pressable onPress={onSignOut} style={styles.linkButton}>
            <Text style={styles.linkButtonText}>Sign out</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
