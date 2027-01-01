import { Stack } from "expo-router";
import { ScrollView, StyleSheet } from "react-native";

import { ExternalLink } from "@/components/external-link";
import { SheetCloseButton } from "@/components/sheet-close-button";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Section } from "@/components/ui/section";
import { Spacing } from "@/constants/theme";
import { useHeaderInset } from "@/hooks/use-header-inset";
import { useTheme } from "@/hooks/use-theme";

export default function AboutScreen() {
  const headerInset = useHeaderInset();
  const theme = useTheme();

  return (
    <ThemedView style={[styles.container, { paddingTop: headerInset }]}>
      <Stack.Screen options={{ title: "About" }} />
      <SheetCloseButton />
      <ScrollView contentContainerStyle={styles.content}>
        <Section title="2026 season data" contentStyle={styles.card}>
          {/* Retrosheet requires this statement, word for word */}
          <ThemedText testID="retrosheet-statement" style={styles.text}>
            The information used here was obtained free of charge from and is
            copyrighted by Retrosheet. Interested parties may contact
            Retrosheet at &quot;
            <ExternalLink
              href="https://www.retrosheet.org"
              style={{ color: theme.tint }}
            >
              www.retrosheet.org
            </ExternalLink>
            &quot;.
          </ThemedText>
        </Section>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: Spacing.three,
    paddingBottom: Spacing.six,
  },
  card: {
    padding: Spacing.three,
  },
  text: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "400",
  },
});
