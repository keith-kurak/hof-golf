import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
} from "expo-router/react-navigation";
import { Stack } from "expo-router";
import { Observe, ObserveRoot } from "expo-observe";
import React from "react";
import {
  Platform,
  PlatformColor,
  StyleSheet,
  useColorScheme,
  View,
} from "react-native";

import { LahmanDatabaseProvider } from "@/components/lahman-database-provider";
import { Colors, MaxContentWidth, Spacing } from "@/constants/theme";

export const unstable_settings = {
  anchor: "(tabs)",
};

const isWeb = Platform.OS === "web";

const navigationThemes = {
  light: {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      primary: Colors.light.tint,
      background: Colors.light.background,
      card: Colors.light.backgroundElement,
      border: Colors.light.separator,
    },
  },
  dark: {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      primary: Colors.dark.tint,
      background: Colors.dark.background,
      card: Colors.dark.backgroundElement,
      border: Colors.dark.separator,
    },
  },
};

// Per-route render and interactive timings from Expo Router
Observe.configure({ integrations: { "expo-router": true } });

function RootLayout() {
  const colorScheme = useColorScheme();
  const titleColor =
    Platform.OS === "ios"
      ? PlatformColor("label")
      : Colors[colorScheme === "dark" ? "dark" : "light"].text;

  const content = (
    <LahmanDatabaseProvider>
      <ThemeProvider value={navigationThemes[colorScheme === "dark" ? "dark" : "light"]}>
        <Stack
          screenOptions={{
            headerBackButtonDisplayMode: "minimal",
            // iOS: a dynamic system color, so the title of an open screen
            // follows a light/dark switch
            headerTitleStyle: { color: titleColor },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="about"
            options={{ presentation: "modal", title: "About" }}
          />
          <Stack.Screen name="team/[teamID]" options={{ title: "Roster" }} />
          <Stack.Screen
            name="player/[playerID]"
            options={{ title: "Player" }}
          />
          <Stack.Screen
            name="game/[modeId]"
            options={{ title: "Mode Details" }}
          />
          <Stack.Screen
            name="game/pick-team"
            options={{
              presentation: "modal",
              title: "Choose Starting Team",
            }}
          />
          <Stack.Screen
            name="game/summary"
            options={{
              presentation: "modal",
              title: "Game Summary",
            }}
          />
          <Stack.Screen
            name="game/share"
            options={{
              presentation: "modal",
              title: "Share Score",
            }}
          />
          <Stack.Screen
            name="game/history-detail"
            options={{ title: "Game Details" }}
          />
          <Stack.Screen
            name="game/complete"
            options={{ title: "Game Complete", headerBackVisible: false }}
          />
        </Stack>
      </ThemeProvider>
    </LahmanDatabaseProvider>
  );

  if (!isWeb) return content;

  return (
    <View style={[webStyles.outer, { backgroundColor: colorScheme === "dark" ? "#111113" : "#E8E8EB" }]}>
      <View style={webStyles.inner}>{content}</View>
    </View>
  );
}

export default ObserveRoot.wrap(RootLayout);

const webStyles = StyleSheet.create({
  outer: {
    flex: 1,
    alignItems: "center",
    paddingVertical: Spacing.three,
  },
  inner: {
    flex: 1,
    width: "100%",
    maxWidth: MaxContentWidth,
  },
});
