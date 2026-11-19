import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { AppText } from './AppText';

export type ToastType = 'success' | 'info' | 'error';

export interface ToastOptions {
  message: string;
  type?: ToastType;
  durationMs?: number;
}

export interface ToastContextValue {
  showToast: (options: ToastOptions | string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function ToastProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{
    message: string;
    type: ToastType;
  } | null>(null);

  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(20)).current;
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 16,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setToast(null);
    });
  }, [opacity, translateY]);

  const showToast = useCallback(
    (input: ToastOptions | string) => {
      const normalized: ToastOptions =
        typeof input === 'string' ? { message: input } : input;
      const type: ToastType = normalized.type ?? 'success';
      const durationMs = normalized.durationMs ?? 2600;

      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
      }

      setToast({ message: normalized.message, type });
      opacity.setValue(0);
      translateY.setValue(20);

      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          useNativeDriver: true,
          damping: 18,
          stiffness: 220,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 160,
          useNativeDriver: true,
        }),
      ]).start();

      hideTimerRef.current = setTimeout(() => {
        dismiss();
      }, durationMs);
    },
    [dismiss, opacity, translateY]
  );

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
      }
    };
  }, []);

  const accentColor =
    toast?.type === 'error'
      ? colors.danger
      : toast?.type === 'info'
      ? colors.primary
      : colors.success;

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast ? (
        <View
          pointerEvents="none"
          style={[styles.host, { bottom: Math.max(insets.bottom + 76, 88) }]}
        >
          <Animated.View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[
              styles.pill,
              shadows.lg,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
                opacity,
                transform: [{ translateY }],
              },
            ]}
          >
            {toast.type === 'error' ? (
              <AlertCircle size={18} color={accentColor} />
            ) : toast.type === 'info' ? (
              <Info size={18} color={accentColor} />
            ) : (
              <CheckCircle2 size={18} color={accentColor} />
            )}
            <AppText
              variant="bodySmall"
              weight="medium"
              color={colors.textPrimary}
              style={styles.message}
              numberOfLines={2}
            >
              {toast.message}
            </AppText>
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: SPACING.lg,
    right: SPACING.lg,
    alignItems: 'center',
    zIndex: 999,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    maxWidth: 420,
    gap: SPACING.xs,
  },
  message: {
    flexShrink: 1,
  },
});
