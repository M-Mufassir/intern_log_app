import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { createNavigationContainerRef, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Notifications from 'expo-notifications';
import * as SystemUI from 'expo-system-ui';
import { StatusBar } from 'expo-status-bar';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/AppContext';
import DashboardScreen from './src/screens/DashboardScreen';
import LogEntryScreen from './src/screens/LogEntryScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import WeekDetailScreen from './src/screens/WeekDetailScreen';
import { colors } from './src/theme';
import { todayISO } from './src/utils/dates';

const Stack = createNativeStackNavigator();
const navRef = createNavigationContainerRef<any>();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.bg,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    primary: colors.primary,
  },
};

function Root() {
  const { ready, profile } = useApp();

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.bg).catch(() => {});
  }, []);

  // Tapping a 5 pm daily reminder notification jumps straight into that day's LogEntry screen
  useEffect(() => {
    if (!ready || !profile) return;
    const handleResponse = (resp: Notifications.NotificationResponse | null) => {
      if (!resp) return;
      const data = resp.notification.request.content.data as any;
      if (data?.kind === 'daily-reminder' && navRef.isReady()) {
        const targetDate = typeof data.date === 'string' ? data.date : todayISO();
        navRef.navigate('LogEntry', { date: targetDate });
      }
    };
    Notifications.getLastNotificationResponseAsync()
      .then(handleResponse)
      .catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(handleResponse);
    return () => sub.remove();
  }, [ready, profile]);

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  return (
    <NavigationContainer ref={navRef} theme={navTheme}>
      <Stack.Navigator
        key={profile ? 'app-stack' : 'setup-stack'}
        initialRouteName={profile ? 'Dashboard' : 'Onboarding'}
        screenOptions={{
          statusBarStyle: 'dark',
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '700', color: colors.text },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        {!profile ? (
          <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ headerShown: false }} />
        ) : (
          <>
            <Stack.Screen name="Dashboard" component={DashboardScreen} options={{ headerShown: false }} />
            <Stack.Screen name="LogEntry" component={LogEntryScreen} options={{ title: 'Daily log' }} />
            <Stack.Screen name="WeekDetail" component={WeekDetailScreen} options={{ title: 'Weekly form' }} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
            <Stack.Screen name="EditProfile" component={OnboardingScreen} options={{ title: 'Edit profile' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <AppProvider>
        <StatusBar style="dark" />
        <Root />
      </AppProvider>
    </SafeAreaProvider>
  );
}
