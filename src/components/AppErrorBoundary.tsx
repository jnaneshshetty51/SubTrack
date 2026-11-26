import { AlertTriangle, RotateCcw } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../constants';
import { AppButton } from './AppButton';
import { AppCard } from './AppCard';
import { AppText } from './AppText';
import { ScreenContainer } from './ScreenContainer';

export interface AppErrorBoundaryProps {
  children: React.ReactNode;
  onReset?: () => void;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

/**
 * Top-level error boundary that catches unexpected rendering failures and provides
 * a user-friendly recovery path without exposing raw stack traces.
 */
export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  public state: AppErrorBoundaryState = {
    hasError: false,
  };

  public static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.error('[SubTicker] Uncaught render error:', error, errorInfo);
    }
  }

  private handleReset = (): void => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  public render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <ScreenContainer scrollable={false}>
          <View style={styles.container} accessibilityRole="alert">
            <AppCard variant="outlined" style={styles.card}>
              <View style={styles.iconCircle}>
                <AlertTriangle size={28} color={COLORS.danger} />
              </View>
              <AppText
                variant="title"
                weight="bold"
                align="center"
                style={styles.title}
              >
                Something went wrong
              </AppText>
              <AppText
                variant="bodySmall"
                color={COLORS.textSecondary}
                align="center"
                style={styles.description}
              >
                SubTicker encountered an unexpected display error. Your saved
                subscriptions and reminders remain safely stored on this device.
              </AppText>
              <AppButton
                title="Try again"
                onPress={this.handleReset}
                variant="primary"
                size="md"
                fullWidth
                leftIcon={<RotateCcw size={16} color={COLORS.white} />}
                accessibilityLabel="Try again and reload screen"
              />
            </AppCard>
          </View>
        </ScreenContainer>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 380,
    padding: SPACING.xl,
    alignItems: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  title: {
    marginBottom: SPACING.xs,
  },
  description: {
    marginBottom: SPACING.lg,
  },
});
