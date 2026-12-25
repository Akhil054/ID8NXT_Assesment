import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LogVisitScreen } from '@/screens/LogVisitScreen';
import { TodayScreen } from '@/screens/TodayScreen';
import { startSync } from '@/sync/startSync';

export default function App() {
  const [screen, setScreen] = useState<'today' | 'logVisit'>('today');

  useEffect(() => startSync(), []);

  return (
    <SafeAreaProvider>
      {screen === 'today' ? (
        <TodayScreen onLogVisit={() => setScreen('logVisit')} />
      ) : (
        <LogVisitScreen onClose={() => setScreen('today')} />
      )}
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}
