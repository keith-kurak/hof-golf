import { Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Platform, Pressable, StyleSheet } from "react-native";

import { Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";

/** Info button at the right of the header. It opens the About sheet. */
export function AboutButton() {
  const router = useRouter();
  const theme = useTheme();
  const openAbout = () => router.push("/about");

  if (Platform.OS === "ios") {
    return (
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon="info.circle"
          accessibilityLabel="About"
          onPress={openAbout}
        />
      </Stack.Toolbar>
    );
  }

  return (
    <Stack.Screen
      options={{
        headerRight: () => (
          <Pressable
            testID="about"
            accessibilityRole="button"
            accessibilityLabel="About"
            hitSlop={Spacing.two}
            onPress={openAbout}
            style={styles.button}
          >
            <SymbolView
              name={{ ios: "info.circle", android: "info", web: "info" }}
              size={24}
              tintColor={theme.tint}
              fallback={null}
            />
          </Pressable>
        ),
      }}
    />
  );
}

const styles = StyleSheet.create({
  button: {
    padding: Spacing.two,
  },
});
