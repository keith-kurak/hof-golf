import { StyleSheet } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Button } from "@/components/ui/button";
import { Spacing } from "@/constants/theme";

export default function DevScreen() {
  return (
    <ThemedView style={styles.container}>
      <ThemedText type="small" themeColor="textSecondary">
        Developer tools. Use the button to test error reporting.
      </ThemedText>
      <Button
        testID="dev-crash"
        title="Trigger JS crash"
        onPress={() => {
          throw new Error("Test crash from the developer screen");
        }}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: Spacing.three,
    gap: Spacing.three,
  },
});
