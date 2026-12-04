// SPDX-FileCopyrightText: 2025-2026 The WhereWild Contributors (see CONTRIBUTORS)
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Button } from '@/components';
import { ThemedText } from '@/components/text/ThemedText';
import { Colors, Size, Typography } from '@/constants/theme';
import { BACKEND_BASE } from '@/data/apiShared';
import { useColorScheme } from '@/hooks/useColorScheme';
import React from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

// Optional free-text questions after the last trial. Each non-empty answer is
// posted as its own response ({mode: 'feedback', questionId, text}).
const QUESTIONS = [
  { id: 'purpose', text: 'What do you think this was trying to test?' },
  {
    id: 'compare-strategy',
    text: 'When you were being asked to compare two species side by side, did you have a strategy for choosing?',
  },
  {
    id: 'geography-influence',
    text: 'Did you find your choices influenced by the geographical region you could see each species inhabit? In which situations, and to what effect?',
  },
];
// Keeps a post well under the backend's per-response size limit.
const MAX_ANSWER_LENGTH = 4000;

type StudyFeedbackProps = {
  participantId: string;
  accessKey: string | undefined;
  designVersion: string;
  units: string | undefined;
  variable: string | null;
};

export function StudyFeedback({
  participantId,
  accessKey,
  designVersion,
  units,
  variable,
}: StudyFeedbackProps) {
  const mode = useColorScheme() === 'dark' ? 'dark' : 'light';
  const palette = Colors[mode];
  // null = not started; QUESTIONS.length = finished.
  const [index, setIndex] = React.useState<number | null>(null);
  const [text, setText] = React.useState('');

  const next = () => {
    if (index == null) return;
    const answer = text.trim();
    if (answer) {
      // A failed post never blocks the participant.
      fetch(`${BACKEND_BASE}/study/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({
          participantId,
          accessKey,
          designVersion,
          mode: 'feedback',
          units,
          variable,
          questionId: QUESTIONS[index].id,
          question: QUESTIONS[index].text,
          text: answer,
        }),
      }).catch(() => undefined);
    }
    setText('');
    setIndex(index + 1);
  };

  if (index == null) {
    return (
      <View style={styles.wrap}>
        <ThemedText style={styles.center}>
          If you would like, you can answer a few optional questions about the
          study.
        </ThemedText>
        <Button
          variant='primary'
          label='Answer optional questions'
          onPress={() => setIndex(0)}
        />
      </View>
    );
  }
  if (index >= QUESTIONS.length) {
    return (
      <ThemedText style={styles.center}>Thank you for your answers.</ThemedText>
    );
  }
  return (
    <View style={styles.wrap}>
      <ThemedText style={styles.center}>
        {`Question ${index + 1} of ${QUESTIONS.length} (optional)`}
      </ThemedText>
      <ThemedText style={styles.center}>{QUESTIONS[index].text}</ThemedText>
      <TextInput
        multiline
        value={text}
        onChangeText={setText}
        maxLength={MAX_ANSWER_LENGTH}
        accessibilityLabel={QUESTIONS[index].text}
        placeholderTextColor={palette.text.disabled.default}
        placeholder='Your answer'
        selectionColor={palette.text.default.default}
        style={[
          Typography[mode].body,
          styles.input,
          {
            borderColor: palette.border.default.default,
            backgroundColor: palette.background.default.default,
          },
        ]}
      />
      <Button
        variant='primary'
        label={index === QUESTIONS.length - 1 ? 'Finish' : 'Next'}
        onPress={next}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Size.space['300'], alignItems: 'center', width: '100%' },
  center: { textAlign: 'center' },
  input: {
    width: '100%',
    maxWidth: 640,
    minHeight: 140,
    borderWidth: 1,
    borderRadius: Size.radius['200'],
    padding: Size.space['300'],
    textAlignVertical: 'top',
  },
});
