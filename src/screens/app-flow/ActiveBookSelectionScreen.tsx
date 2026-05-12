import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { Screen } from '@/src/components/Screen';
import { seedBooks } from '@/src/data/seedBooks';
import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { ActiveBookProfile, Book, SeedBook } from '@/src/types/domain';

type ActiveBookSelectionScreenProps = {
  displayName: string;
  userId: string;
  onActiveBookSelected: (activeBookProfile: ActiveBookProfile) => void;
  onSignOut: () => void;
};

export function ActiveBookSelectionScreen({
  displayName,
  userId,
  onActiveBookSelected,
  onSignOut,
}: ActiveBookSelectionScreenProps) {
  const [selectedExternalId, setSelectedExternalId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const visibleBooks =
    normalizedSearchQuery.length >= 1
      ? seedBooks.filter((book) =>
          [book.title, book.author].some((value) =>
            value?.toLowerCase().includes(normalizedSearchQuery),
          ),
        )
      : [];

  async function selectActiveBook(seedBook: SeedBook) {
    if (!supabase) {
      return;
    }

    setSelectedExternalId(seedBook.external_id);
    setErrorMessage(null);

    const { data: book, error: bookError } = await supabase
      .from('books')
      .upsert(seedBook, { onConflict: 'external_source,external_id' })
      .select('id, external_source, external_id, title, author, cover_url')
      .single();

    if (bookError) {
      setSelectedExternalId(null);
      setErrorMessage(bookError.message);
      return;
    }

    const { error: profileError } = await supabase.from('user_book_profiles').upsert(
      {
        user_id: userId,
        active_book_id: book.id,
        active_book_note: null,
        active_book_updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );

    setSelectedExternalId(null);

    if (profileError) {
      setErrorMessage(profileError.message);
      return;
    }

    onActiveBookSelected({
      active_book_id: book.id,
      active_book_note: null,
      books: book as Book,
    });
  }

  return (
    <Screen>
      <View style={styles.content}>
        <Text style={styles.kicker}>Currently reading</Text>
        <Text style={styles.title}>Pick your active book.</Text>
        <Text style={styles.body}>
          Hi {displayName}. This book controls who you can discover first.
        </Text>

        <View style={styles.searchBox}>
          <TextInput
            autoCapitalize="words"
            onChangeText={(value) => {
              setSearchQuery(value);
              setErrorMessage(null);
            }}
            placeholder="Search for a book"
            placeholderTextColor={palette.mutedInk}
            returnKeyType="search"
            style={styles.input}
            value={searchQuery}
          />
        </View>

        {searchQuery.trim() ? (
          <View style={styles.dropdown}>
            {visibleBooks.map((book, index) => {
              const isSelecting = selectedExternalId === book.external_id;

              return (
                <Pressable
                  disabled={selectedExternalId !== null}
                  key={book.external_id}
                  onPress={() => selectActiveBook(book)}
                  style={[
                    styles.dropdownOption,
                    index < visibleBooks.length - 1 && styles.dropdownOptionBorder,
                    selectedExternalId !== null && styles.disabled,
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
          </View>
        ) : null}

        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

        <Pressable disabled={selectedExternalId !== null} onPress={onSignOut} style={styles.linkButton}>
          <Text style={styles.linkButtonText}>Sign out</Text>
        </Pressable>
      </View>
    </Screen>
  );
}
