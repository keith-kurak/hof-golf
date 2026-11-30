import { StyleSheet, Text, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { Radius, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { isPenalty, type GameRound } from "@/store/game-store";
import { formatPoints } from "@/util/points";

type Props = {
  rounds: GameRound[];
  targetSet: string;
  totalRounds: number;
};

export function GameRoundsTimeline({ rounds, targetSet, totalRounds }: Props) {
  const theme = useTheme();
  const seenBefore = new Set<string>();

  return (
    <>
      {rounds.map((round, i) => {
        // Penalties count every time, so they are never "seen"
        const newTargets = round.targetsFound.filter(
          (t) => isPenalty(t) || !seenBefore.has(t.playerID),
        );
        const seenTargets = round.targetsFound.filter(
          (t) => !isPenalty(t) && seenBefore.has(t.playerID),
        );

        for (const t of round.targetsFound) {
          if (!round.timedOut && !isPenalty(t)) seenBefore.add(t.playerID);
        }
        const scored = !round.timedOut && round.pointsEarned !== 0;
        const lost = scored && round.pointsEarned < 0;

        const label = i >= totalRounds ? "Final Team" : `Round ${i + 1}`;

        return (
          <ThemedView
            key={i}
            type="backgroundElement"
            style={styles.roundCard}
          >
            <View style={styles.roundHeader}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                {label.toUpperCase()}
              </ThemedText>
              <View
                style={[
                  styles.pointsPill,
                  {
                    backgroundColor: lost
                      ? theme.dangerMuted
                      : scored
                        ? theme.successMuted
                        : theme.fill,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.pointsPillText,
                    {
                      color: lost
                        ? theme.danger
                        : scored
                          ? theme.success
                          : theme.textSecondary,
                    },
                  ]}
                >
                  {round.timedOut ? "0" : formatPoints(round.pointsEarned)} pts
                </Text>
              </View>
            </View>

            <View style={styles.teamRow}>
              <ThemedText style={styles.teamName}>
                {round.yearID} {round.teamName}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {round.teamW}-{round.teamL}
              </ThemedText>
            </View>

            {round.pickedPlayerName ? (
              <ThemedText type="small" themeColor="textSecondary">
                Picked: {round.pickedPlayerName}
              </ThemedText>
            ) : i < rounds.length - 1 ? (
              <ThemedText type="small" themeColor="textSecondary">
                No player picked
              </ThemedText>
            ) : null}

            {round.timedOut && (
              <ThemedText type="small" style={[styles.timedOut, { color: theme.danger }]}>
                Timed out — 0 pts
              </ThemedText>
            )}

            {newTargets.length > 0 && (
              <View style={styles.targetList}>
                {newTargets.map((t) => (
                  <View key={t.playerID} style={styles.targetRow}>
                    <View
                      style={[
                        styles.dot,
                        {
                          backgroundColor: isPenalty(t)
                            ? theme.danger
                            : theme.success,
                        },
                      ]}
                    />
                    <ThemedText type="small" style={styles.targetName}>
                      {t.name}
                    </ThemedText>
                    <ThemedText
                      type="smallBold"
                      style={{
                        color: isPenalty(t) ? theme.danger : theme.success,
                      }}
                    >
                      {formatPoints(t.points)}
                    </ThemedText>
                  </View>
                ))}
              </View>
            )}

            {seenTargets.length > 0 && (
              <View style={styles.targetList}>
                {seenTargets.map((t) => (
                  <View key={t.playerID} style={styles.targetRow}>
                    <View style={[styles.dot, { backgroundColor: theme.warning }]} />
                    <ThemedText
                      type="small"
                      themeColor="textSecondary"
                      style={styles.targetName}
                    >
                      {t.name}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      +0
                    </ThemedText>
                  </View>
                ))}
              </View>
            )}

            {round.targetsFound.length === 0 && !round.timedOut && (
              <ThemedText type="small" themeColor="textSecondary">
                No {targetSet}
              </ThemedText>
            )}
          </ThemedView>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  roundCard: {
    borderRadius: Radius.card,
    borderCurve: "continuous",
    padding: Spacing.three,
    gap: Spacing.two,
  },
  roundHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  teamRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  timedOut: {
    fontWeight: "600",
  },
  teamName: {
    flex: 1,
    fontSize: 17,
    fontWeight: "600",
  },
  pointsPill: {
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
  },
  pointsPillText: {
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  targetList: {
    gap: Spacing.one,
  },
  targetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  targetName: {
    flex: 1,
  },
});
