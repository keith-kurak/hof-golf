import { SecretTitle } from "@/components/secret-title";
import { TabStack } from "@/components/tab-stack";

export default function Layout() {
  return (
    <TabStack
      title="HOF Golf"
      headerTitle={() => <SecretTitle title="HOF Golf" />}
    />
  );
}
