import { useRouter } from "expo-router";
import { useRef } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

import { useTheme } from "@/hooks/use-theme";

const TAPS_TO_OPEN = 8;
const TAP_RESET_MS = 2000;

/** Header title that opens the developer screen after 8 quick taps. */
export function SecretTitle({ title }: { title: string }) {
  const router = useRouter();
  const theme = useTheme();
  const taps = useRef(0);
  const resetTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const onPress = () => {
    clearTimeout(resetTimer.current);
    taps.current += 1;
    if (taps.current >= TAPS_TO_OPEN) {
      taps.current = 0;
      router.push("/dev");
      return;
    }
    resetTimer.current = setTimeout(() => {
      taps.current = 0;
    }, TAP_RESET_MS);
  };

  return (
    <Pressable testID="secret-title" accessibilityRole="header" onPress={onPress}>
      <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 17,
    fontWeight: "700",
  },
});
