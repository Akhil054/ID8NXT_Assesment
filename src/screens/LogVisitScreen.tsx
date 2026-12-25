import { randomUUID } from 'expo-crypto';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { addVisit } from '@/db/visits';
import { syncNow } from '@/sync/startSync';
import { OUTCOME_LABELS, type Outcome } from '@/visits/types';

const OUTCOMES = Object.keys(OUTCOME_LABELS) as Outcome[];

export function LogVisitScreen({ onClose }: { onClose: () => void }) {
  const [id] = useState(() => randomUUID()); // one ID per form, however often Save is tapped
  const [shopName, setShopName] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const noteRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!saving) onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose, saving]);

  // Keeps the note and Save button above the keyboard, which makes the scroll area shorter.
  function showNote() {
    if (noteRef.current?.isFocused()) scrollRef.current?.scrollToEnd();
  }

  async function save() {
    if (shopName.trim() === '') return setError('Enter the shop name.');
    if (outcome === null) return setError('Choose an outcome.');

    setError(null);
    setSaving(true);
    try {
      await addVisit({ id, shopName: shopName.trim(), outcome, note: note.trim() });
    } catch (cause) {
      console.error('Could not save visit', cause);
      setError('The visit was not saved. Please try again.');
      setSaving(false);
      return;
    }
    syncNow();
    onClose();
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <SafeAreaView style={styles.fill}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            Log a visit
          </Text>
          <Pressable accessibilityRole="button" hitSlop={12} disabled={saving} onPress={onClose}>
            <Text style={styles.cancel}>Cancel</Text>
          </Pressable>
        </View>

        {/* No `value` on the inputs: sending it back on each keystroke drops letters in fast typing. */}
        <ScrollView
          ref={scrollRef}
          onLayout={showNote}
          style={styles.fill}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.label}>Shop name</Text>
          <TextInput
            accessibilityLabel="Shop name, required"
            style={styles.input}
            onChangeText={(text) => {
              setShopName(text);
              setError(null);
            }}
            autoFocus
          />

          <Text style={styles.label}>Outcome</Text>
          <View accessibilityRole="radiogroup" style={styles.chips}>
            {OUTCOMES.map((option) => {
              const selected = option === outcome;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => {
                    setOutcome(option);
                    setError(null);
                  }}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {OUTCOME_LABELS[option]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Note (optional)</Text>
          <TextInput
            accessibilityLabel="Note, optional"
            style={[styles.input, styles.noteInput]}
            ref={noteRef}
            onFocus={showNote}
            onChangeText={setNote}
            multiline
          />

          {error && (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: saving }}
            disabled={saving}
            style={[styles.saveButton, saving && styles.saveButtonDisabled]}
            onPress={save}
          >
            <Text style={styles.saveButtonText}>{saving ? 'Saving…' : 'Save visit'}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f4f5f7' },
  fill: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  title: { fontSize: 26, fontWeight: '700', color: '#16181d' },
  cancel: { fontSize: 17, color: '#1d4ed8' },
  content: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  label: { marginTop: 8, fontSize: 15, fontWeight: '600', color: '#16181d' },
  input: {
    padding: 14,
    borderWidth: 1,
    borderColor: '#8b92a0',
    borderRadius: 10,
    backgroundColor: '#fff',
    color: '#16181d',
    fontSize: 16,
  },
  noteInput: { minHeight: 88, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#8b92a0',
    borderRadius: 22,
    backgroundColor: '#fff',
  },
  chipSelected: { borderColor: '#1d4ed8', backgroundColor: '#1d4ed8' },
  chipText: { fontSize: 15, color: '#16181d' },
  chipTextSelected: { color: '#fff' },
  error: { fontSize: 15, color: '#a11616' },
  saveButton: { marginTop: 8, padding: 16, borderRadius: 10, backgroundColor: '#1d4ed8' },
  saveButtonDisabled: { opacity: 0.4 },
  saveButtonText: { color: '#fff', fontSize: 17, fontWeight: '600', textAlign: 'center' },
});
