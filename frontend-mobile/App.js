import React, { useEffect, useState } from 'react';
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { StatusBar } from 'expo-status-bar';
import { loadSession, logout } from './src/services/authService';
import { apiRequest } from './src/services/apiClient';
import { flushSyncQueue } from './src/offline/syncQueue';
import { LoginScreen } from './src/screens/LoginScreen';
import { DoctorsScreen } from './src/screens/DoctorsScreen';
import { AppointmentsScreen } from './src/screens/AppointmentsScreen';
import { PrescriptionsScreen } from './src/screens/PrescriptionsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';

const TABS = ['Doctors', 'Appointments', 'Prescriptions', 'Profile'];

export default function App() {
  const [session, setSession] = useState(null);
  const [isOnline, setIsOnline] = useState(true);
  const [tab, setTab] = useState('Doctors');
  const [syncTick, setSyncTick] = useState(0);
  const [syncNotice, setSyncNotice] = useState('');

  useEffect(() => {
    loadSession().then(setSession);
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setIsOnline(online);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (isOnline && session?.idToken) {
      flushSyncQueue({ apiRequest, token: session.idToken }).then((res) => {
        if (res.synced > 0) {
          setSyncNotice(`Synced ${res.synced} offline action(s).`);
          setSyncTick((t) => t + 1);
        } else if (res.conflicts.length > 0) {
          setSyncNotice(`Sync conflict: ${res.conflicts[0].message}`);
          setSyncTick((t) => t + 1);
        }
      });
    }
  }, [isOnline, session?.idToken]);

  async function handleLogout() {
    await logout();
    setSession(null);
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Text style={styles.brand}>CareLink</Text>
        <Text style={[styles.netPill, isOnline ? styles.online : styles.offline]}>
          {isOnline ? 'Online' : 'Offline Mode'}
        </Text>
      </View>

      {syncNotice ? <Text style={styles.syncBanner}>{syncNotice}</Text> : null}

      {!session?.idToken ? (
        <LoginScreen isOnline={isOnline} onLoggedIn={setSession} />
      ) : (
        <>
          <View style={styles.body}>
            {tab === 'Doctors' && (
              <DoctorsScreen
                token={session.idToken}
                isOnline={isOnline}
                onQueued={() => setSyncTick((t) => t + 1)}
              />
            )}
            {tab === 'Appointments' && (
              <AppointmentsScreen
                token={session.idToken}
                isOnline={isOnline}
                syncTick={syncTick}
              />
            )}
            {tab === 'Prescriptions' && (
              <PrescriptionsScreen token={session.idToken} isOnline={isOnline} />
            )}
            {tab === 'Profile' && (
              <ProfileScreen
                user={session.user}
                token={session.idToken}
                isOnline={isOnline}
                onLogout={handleLogout}
                onQueued={() => setSyncTick((t) => t + 1)}
              />
            )}
          </View>

          <View style={styles.tabBar}>
            {TABS.map((t) => (
              <TouchableOpacity
                key={t}
                style={[styles.tabBtn, tab === t && styles.tabActive]}
                onPress={() => setTab(t)}
              >
                <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>{t}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  brand: { fontSize: 18, fontWeight: '800', color: '#0f766e' },
  netPill: { fontSize: 11, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  online: { backgroundColor: '#d1fae5', color: '#065f46' },
  offline: { backgroundColor: '#fef3c7', color: '#92400e' },
  syncBanner: { backgroundColor: '#ccfbf1', color: '#115e59', padding: 8, textAlign: 'center', fontSize: 12 },
  body: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  tabBtn: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabActive: { borderTopWidth: 2, borderTopColor: '#0d9488' },
  tabText: { fontSize: 12, color: '#64748b', fontWeight: '600' },
  tabTextActive: { color: '#0d9488', fontWeight: '700' },
});
