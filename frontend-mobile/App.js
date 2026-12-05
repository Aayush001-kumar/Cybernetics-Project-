import React from 'react';
import { SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

export default function App() {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.card}>
        <Text style={styles.badge}>CareLink Mobile</Text>
        <Text style={styles.title}>Doctor Appointments &amp; Reports</Text>
        <Text style={styles.subtitle}>
          Offline-ready healthcare companion. Sign in with Email OTP to sync your schedule.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: '#ffffff', borderRadius: 16, padding: 24, elevation: 2 },
  badge: { color: '#0f766e', fontWeight: '700', fontSize: 12, marginBottom: 8 },
  title: { fontSize: 22, fontWeight: '700', color: '#0f172a', marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#475569', lineHeight: 20 },
});
