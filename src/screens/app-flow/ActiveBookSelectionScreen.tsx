import { ReactNode, useState } from 'react';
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

import { Screen } from '@/src/components/Screen';
import { seedBooks } from '@/src/data/seedBooks';
import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { ActiveBookProfile, Book, SeedBook } from '@/src/types/domain';

type ActiveBookPickerProps = {
  bodyText: string;
  userId: string;
  onActiveBookSelected: (activeBookProfile: ActiveBookProfile) => void;
  footer?: ReactNode;
};

function ActiveBookPicker({
  bodyText,
  userId,
  onActiveBookSelected,
  footer,
}: ActiveBookPickerProps) {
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
    <View style={styles.content}>
      <Text style={styles.body}>{bodyText}</Text>

      <View style={styles.searchBox}>
        <TextInput
          autoCapitalize="words"
          onChangeText={(value) => {
            setSearchQuery(value);
            setErrorMessage(null);
          }}
          placeholder="Search"
          placeholderTextColor={palette.mutedInk}
          returnKeyType="search"
          style={styles.input}
          value={searchQuery}
        />
      </View>

      {searchQuery.trim() ? (
        <View style={styles.dropdown}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            style={styles.bookSearchResults}>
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
          </ScrollView>
        </View>
      ) : null}

      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

      {footer}
    </View>
  );
}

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
  return (
    <Screen style={styles.onboardingFlowContainer}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.shellBody}>
        <ScrollView
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          contentContainerStyle={styles.insetScrollContentWithTopSpacing}
          keyboardShouldPersistTaps="handled"
          style={styles.shellBody}>
          <ActiveBookPicker
            bodyText={`Hi ${displayName}. This book controls who you can discover first.`}
            userId={userId}
            onActiveBookSelected={onActiveBookSelected}
            footer={
              <Pressable onPress={onSignOut} style={styles.linkButton}>
                <Text style={styles.linkButtonText}>Sign out</Text>
              </Pressable>
            }
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

type ActiveBookChangeScreenProps = {
  userId: string;
  onActiveBookSelected: (activeBookProfile: ActiveBookProfile) => void;
};

export function ActiveBookChangeScreen({
  userId,
  onActiveBookSelected,
}: ActiveBookChangeScreenProps) {
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.shellBody}>
      <ScrollView
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentContainerStyle={styles.insetScrollContentWithTopSpacing}
        keyboardShouldPersistTaps="handled"
        style={styles.shellBody}>
        <ActiveBookPicker
          bodyText="This book will be used to find other readers in Discovery"
          userId={userId}
          onActiveBookSelected={onActiveBookSelected}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
