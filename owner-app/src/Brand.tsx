import { StyleSheet } from 'react-native';
import { Text } from './Typography';
import { colors } from './theme';

export function Brand() {
  return (
    <Text numberOfLines={1} adjustsFontSizeToFit style={styles.name}>GB Castle</Text>
  );
}

const styles = StyleSheet.create({
  name: { flexShrink: 1, fontSize: 24, fontWeight: '700', letterSpacing: -0.96, color: colors.ink }
});
