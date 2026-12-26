import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, Text as NativeText, TextInput as NativeInput, type TextProps, type TextInputProps } from 'react-native';
import { useFonts } from 'expo-font';
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { colors } from './theme';

const fonts = { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold };
const FontsReady = createContext(false);

// Use system text while assets load so staff can sign in even if a font fails.
export function TypographyProvider({ children }: { children: ReactNode }) {
  const [loaded] = useFonts(fonts);
  return <FontsReady.Provider value={loaded}>{children}</FontsReady.Provider>;
}

function useManrope(style: TextProps['style']) {
  const loaded = useContext(FontsReady);
  if (!loaded) return style;
  const { fontWeight, ...rest } = StyleSheet.flatten(style) ?? {};
  const weight = fontWeight === 'bold' ? 700 : Number(fontWeight);
  const fontFamily = weight >= 700 ? 'Manrope_700Bold'
    : weight >= 600 ? 'Manrope_600SemiBold'
    : weight >= 500 ? 'Manrope_500Medium' : 'Manrope_400Regular';
  return { ...rest, fontFamily };
}

export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={useManrope(style)} />;
}

export function TextInput({ style, ...props }: TextInputProps) {
  return <NativeInput selectionColor={colors.forest} {...props} style={useManrope(style)} />;
}
