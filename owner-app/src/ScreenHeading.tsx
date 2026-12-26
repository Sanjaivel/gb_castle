import { StyleSheet, View } from 'react-native';
import { Text } from './Typography';
import { colors, space } from './theme';

export function ScreenHeading({ title, detail }: { title: string; detail: string }) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.detail}>{detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: space.lg },
  title: { color: colors.ink, fontSize: 34, lineHeight: 43, fontWeight: '500', letterSpacing: -1.35 },
  detail: { marginTop: 4, color: colors.muted, fontSize: 15, lineHeight: 21 }
});

