import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useHealth } from '@/features/health/health';
import { env } from '@/lib/env';
import { strings } from '@/strings';

function formatIst(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

export default function HomeScreen() {
  const { data, error, isPending, isFetching, refetch } = useHealth();

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.title}>{strings.appName}</Text>
        <Text style={styles.subtitle}>{strings.healthTitle}</Text>

        {isPending && <ActivityIndicator accessibilityLabel={strings.loading} />}

        {error && (
          <View>
            <Text style={styles.error}>{strings.error}</Text>
            <Text style={styles.label}>{error.message}</Text>
          </View>
        )}

        {data && (
          <View>
            <Row label={strings.status} value={data.status} />
            <Row label={strings.version} value={data.version} />
            <Row label={strings.serverTime} value={formatIst(data.time)} />
          </View>
        )}

        <Row label={strings.environment} value={env.appEnv} />
        <Row label={strings.apiUrl} value={env.apiUrl} />

        <Pressable
          accessibilityRole="button"
          disabled={isFetching}
          onPress={() => void refetch()}
          style={({ pressed }) => [styles.button, (pressed || isFetching) && styles.buttonDim]}
        >
          <Text style={styles.buttonText}>{strings.retry}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#f5f5f5' },
  card: { gap: 12, padding: 20, borderRadius: 12, backgroundColor: '#ffffff' },
  title: { fontSize: 22, fontWeight: '600' },
  subtitle: { fontSize: 14, color: '#666666' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 4 },
  label: { color: '#666666' },
  value: { flexShrink: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
  error: { color: '#b91c1c', fontWeight: '600' },
  button: {
    marginTop: 8,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d4d4d4',
  },
  buttonDim: { opacity: 0.5 },
  buttonText: { fontWeight: '600' },
});
